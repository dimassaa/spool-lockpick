/*
 * Mechanics tests for engine.js.  Run: node tests/engine.test.js
 * These test the rules the player experiences, not the rendering.
 */
'use strict';
const assert = require('assert');
const { Lock, constants } = require('../engine.js');
const DT = 1 / 60;

function step(lock, input, seconds) {
  const events = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    lock.update(DT, input);
    events.push(...lock.drainEvents());
  }
  return events;
}

function pullUntil(lock, pick, predicate, maxSeconds = 8) {
  const events = [];
  const n = Math.round(maxSeconds / DT);
  for (let i = 0; i < n; i++) {
    lock.update(DT, { tension: true, lift: true, pick });
    events.push(...lock.drainEvents());
    if (predicate(events, lock)) return events;
  }
  throw new Error('condition not reached');
}

// 1. Setting every pin in binding order opens the lock without jams.
{
  const lock = new Lock({ pins: 6, spools: 0, seed: 12345 });
  assert.strictEqual(lock.setCount(), 0);
  const order = lock.pins.slice().sort((a, b) => a.order - b.order);
  for (const pin of order) {
    const before = lock.setCount();
    const ev = pullUntil(lock, pin.index, (evs) => evs.some((e) => e.type === 'set'));
    assert(ev.some((e) => e.type === 'set' && e.pin === pin.index), 'set event fired');
    assert.strictEqual(lock.setCount(), before + 1);
    // Release the pick at once; no overset may occur.
    step(lock, { tension: true, lift: false, pick: pin.index }, 0.2);
    assert.strictEqual(lock.jammed, false, 'quick release does not jam');
  }
  assert.strictEqual(lock.open, true, 'lock opens when all pins are set');
  assert.strictEqual(lock.setCount(), 6);
  console.log('ok 1: binding order, set, open');
}

// 2. Holding the pick after the click oversets and jams; releasing tension clears it.
{
  const lock = new Lock({ pins: 3, spools: 0, seed: 7 });
  const first = lock.pins.slice().sort((a, b) => a.order - b.order)[0];
  pullUntil(lock, first.index, (evs) => evs.some((e) => e.type === 'set'));
  const ev = step(lock, { tension: true, lift: true, pick: first.index }, constants.GRACE + 0.2);
  assert(ev.some((e) => e.type === 'jam'), 'jam event');
  assert.strictEqual(lock.jammed, true);
  assert.strictEqual(lock.setCount(), 0, 'an overset pin is no longer counted as set');
  step(lock, { tension: true, lift: false, pick: 0 }, 0.5);
  assert.strictEqual(lock.jammed, true, 'releasing the pick does not clear a jam');
  const un = step(lock, { tension: false, lift: false, pick: 0 }, 0.1);
  assert(un.some((e) => e.type === 'unstuck'), 'unstuck event');
  assert.strictEqual(lock.jammed, false);
  assert.strictEqual(lock.setCount(), 0, 'jam reset drops the pins');
  console.log('ok 2: overset, jam, release to reset');
}

// 3. Loose pins rise, click dead, and spring back; they never set.
{
  const lock = new Lock({ pins: 5, spools: 0, seed: 99 });
  const active = lock.activeIndex();
  const loose = lock.pins.findIndex((p, i) => i !== active);
  const ev = pullUntil(lock, loose, (evs) => evs.some((e) => e.type === 'dead'));
  assert(ev.some((e) => e.type === 'dead' && e.pin === loose));
  assert.strictEqual(lock.setCount(), 0, 'loose pin cannot set');
  step(lock, { tension: true, lift: false, pick: loose }, 1);
  assert(lock.pins[loose].lift < 0.01, 'loose pin springs back');
  console.log('ok 3: loose pin feedback and spring return');
}

// 4. Spool pins false-set, need one release, then set.
{
  // Find a seed whose first binding pin is a spool, to exercise the sequence.
  let lock = null, spool = null;
  for (let seed = 1; seed < 200; seed++) {
    const cand = new Lock({ pins: 4, spools: 1, seed });
    const s = cand.pins.find((p) => p.type === 'spool');
    if (s && cand.activeIndex() === s.index) { lock = cand; spool = s; break; }
  }
  assert(lock, 'found a layout where the spool binds first');

  const falseEvents = pullUntil(lock, spool.index, (evs) => evs.some((e) => e.type === 'false'));
  assert(falseEvents.some((e) => e.type === 'false'));
  assert.strictEqual(lock.pins[spool.index].lift, constants.FALSE_AT);
  assert.strictEqual(lock.setCount(), 0);

  // More pressure does nothing: hard stop, no overset.
  step(lock, { tension: true, lift: true, pick: spool.index }, 1);
  assert.strictEqual(lock.setCount(), 0);
  assert.strictEqual(lock.jammed, false);

  // Release the pick once -> ready; then lift home.
  const ready = step(lock, { tension: true, lift: false, pick: spool.index }, 0.3);
  assert(ready.some((e) => e.type === 'ready'), 'ready event');
  const setEv = pullUntil(lock, spool.index, (evs) => evs.some((e) => e.type === 'set'));
  assert(setEv.some((e) => e.type === 'set'));
  assert.strictEqual(lock.setCount(), 1);
  console.log('ok 4: spool false set and re-lift');
}

// 5. Diffusion of difficulty data is sane: pin counts are clamped and pin types
//    never exceed the requested spool count.
{
  for (let s = 0; s < 50; s++) {
    const lock = new Lock({ pins: 7, spools: 3, seed: s });
    assert.strictEqual(lock.pins.length, 7);
    assert.strictEqual(lock.pins.filter((p) => p.type === 'spool').length, 3);
    const orders = lock.pins.map((p) => p.order).sort((a, b) => a - b);
    assert.deepStrictEqual(orders, [0, 1, 2, 3, 4, 5, 6], 'binding order is a permutation');
  }
  const clamped = new Lock({ pins: 42, spools: 99, seed: 1 });
  assert.strictEqual(clamped.pins.length, 9);
  assert(clamped.pins.some((p) => p.type === 'spool'));
  console.log('ok 5: generation invariants');
}

// 6. Releasing tension mid-pick drops what was set (a true single-pin attempt).
{
  const lock = new Lock({ pins: 4, spools: 0, seed: 5 });
  const order = lock.pins.slice().sort((a, b) => a.order - b.order);
  pullUntil(lock, order[0].index, (evs) => evs.some((e) => e.type === 'set'));
  assert.strictEqual(lock.setCount(), 1);
  step(lock, { tension: false, lift: false, pick: 0 }, 0.1);
  assert.strictEqual(lock.setCount(), 0);
  assert.strictEqual(lock.open, false);
  console.log('ok 6: tension release resets progress');
}

console.log('\nall mechanics tests passed');
