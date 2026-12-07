/*
 * SPOOL — lock engine
 * A pure simulation of a pin-tumbler lock, with no DOM dependencies.
 * Loaded in the browser as window.LockEngine and required directly in Node tests.
 *
 * Model notes:
 * - lift is normalised per pin: 0 = resting, 1 = the key/driver break sits
 *   exactly on the shear line. Only the active (binding) pin can be set.
 * - Binding order is a hidden permutation. The binding pin moves with friction,
 *   other pins move freely and spring back. That difference is the only signal
 *   the player gets, which is the point of the game.
 * - Setting a pin instantly clicks it home, but holding the pick against it for
 *   GRACE seconds oversets it and jams the plug. Releasing tension resets.
 * - Spool drivers false-set at FALSE_AT: they stop hard, rotate the plug a
 *   little, and need the pick released once before they can be lifted home.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LockEngine = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BIND_SPEED = 0.52;   // normalised lift per second, active pin (stiff)
  var FREE_SPEED = 1.65;   // normalised lift per second, loose pins
  var SPRING_SPEED = 2.7;  // return speed, normalised per second
  var GRACE = 0.55;        // seconds of held pressure after a set before overset
  var FALSE_AT = 0.58;     // spool false-set height
  var SET_AT = 1.0;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffled(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function Lock(opts) {
    opts = opts || {};
    this.seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 2147483647);
    var rng = mulberry32(this.seed);
    this.pinCount = clamp(opts.pins != null ? opts.pins : 5, 1, 9);
    var spools = clamp(opts.spools != null ? opts.spools : 0, 0, this.pinCount);

    var order = shuffled(Array.from({ length: this.pinCount }, function (_, i) { return i; }), rng);
    var spoolIdx = {};
    shuffled(Array.from({ length: this.pinCount }, function (_, i) { return i; }), rng)
      .slice(0, spools)
      .forEach(function (i) { spoolIdx[i] = true; });

    this.pins = [];
    for (var i = 0; i < this.pinCount; i++) {
      this.pins.push({
        index: i,
        type: spoolIdx[i] ? 'spool' : 'standard',
        order: order[i],
        gapPx: 62 + rng() * 42,       // drawing-only: distance from break to shear
        driverLen: 52 + rng() * 12,   // drawing-only
        lift: 0,
        state: 'idle',                // idle | set | false | ready | overset
        oversetTimer: 0,
        stressWarned: false,
        deadClicked: false
      });
    }

    this.seedLabel = ('00000000' + (this.seed >>> 0).toString(16).toUpperCase()).slice(-8).slice(0, 6);
    this.reset();
  }

  Lock.prototype.reset = function () {
    this.pins.forEach(function (p) {
      p.lift = 0;
      p.state = 'idle';
      p.oversetTimer = 0;
      p.stressWarned = false;
      p.deadClicked = false;
    });
    this.tensionHeld = false;
    this.jammed = false;
    this.open = false;
    this.rotation = 0;
    this.scrape = 0;
    this.events = [];
  };

  Lock.prototype.setCount = function () {
    var n = 0;
    for (var i = 0; i < this.pins.length; i++) if (this.pins[i].state === 'set') n++;
    return n;
  };

  Lock.prototype.activeIndex = function () {
    var best = -1, bestOrder = Infinity;
    for (var i = 0; i < this.pins.length; i++) {
      var p = this.pins[i];
      if (p.state === 'set' || p.state === 'overset') continue;
      if (p.order < bestOrder) { bestOrder = p.order; best = i; }
    }
    return best;
  };

  Lock.prototype.dropAll = function () {
    var hadSet = false;
    this.pins.forEach(function (p) {
      if (p.state === 'set' || p.state === 'overset') hadSet = true;
      p.state = 'idle';
      p.oversetTimer = 0;
      p.stressWarned = false;
      p.deadClicked = false;
    });
    this.jammed = false;
    if (hadSet) this.events.push({ type: 'drop' });
  };

  /*
   * input: { tension: boolean, lift: boolean, pick: number (pin index) }
   * Returns the queue of events produced this step; the engine also keeps
   * them in this.events until the caller drains it.
   */
  Lock.prototype.update = function (dt, input) {
    dt = clamp(dt || 0, 0, 0.05);
    input = input || {};
    var tension = !!input.tension;
    var lift = !!input.lift;
    var pick = clamp(Math.round(input.pick || 0), 0, this.pinCount - 1);
    var i, p, picked;

    if (this.open) {
      for (i = 0; i < this.pins.length; i++) this.pins[i].lift += (1 - this.pins[i].lift) * Math.min(1, dt * 12);
      this.rotation += (0.62 - this.rotation) * Math.min(1, dt * 5);
      this.scrape = 0;
      return this.events;
    }

    // Letting go of tension drops everything, including a jam.
    if (!tension && this.tensionHeld) {
      var wasJammed = this.jammed;
      this.dropAll();
      if (wasJammed) this.events.push({ type: 'unstuck' });
    }
    this.tensionHeld = tension;

    if (!tension) {
      for (i = 0; i < this.pins.length; i++) {
        p = this.pins[i];
        p.lift = Math.max(0, p.lift - SPRING_SPEED * dt);
        p.oversetTimer = 0;
      }
      this.scrape = 0;
    } else if (this.jammed) {
      for (i = 0; i < this.pins.length; i++) {
        p = this.pins[i];
        if (p.state !== 'overset') p.lift = Math.max(0, p.lift - SPRING_SPEED * dt);
      }
      this.scrape = 0;
    } else {
      this.scrape = 0;
      var active = this.activeIndex();

      for (i = 0; i < this.pins.length; i++) {
        p = this.pins[i];
        picked = lift && i === pick;

        if (p.state === 'set') {
          // The plug has not finished rotating over the pin yet: continued
          // pressure pushes the driver pin into the housing and jams the lock.
          if (picked) {
            p.oversetTimer += dt;
            if (p.oversetTimer >= 0.3 && !p.stressWarned) {
              p.stressWarned = true;
              this.events.push({ type: 'stress', pin: i });
            }
            if (p.oversetTimer >= GRACE) {
              p.state = 'overset';
              p.lift = 1.12;
              this.jammed = true;
              this.events.push({ type: 'overset', pin: i });
              this.events.push({ type: 'jam', pin: i });
            }
          } else {
            p.oversetTimer = 0;
            p.stressWarned = false;
          }
          continue;
        }

        if (p.state === 'overset') continue;

        if (i === active) {
          if (p.type === 'spool' && p.state === 'false') {
            p.lift = FALSE_AT;
            if (!lift) {
              p.state = 'ready';
              p.lift = FALSE_AT - 0.1;
              this.events.push({ type: 'ready', pin: i });
            }
            continue;
          }

          if (picked) {
            p.lift = Math.min(SET_AT, p.lift + BIND_SPEED * dt);
            this.scrape = Math.max(this.scrape, 0.85);

            if (p.type === 'spool' && p.state === 'idle' && p.lift >= FALSE_AT) {
              p.lift = FALSE_AT;
              p.state = 'false';
              this.events.push({ type: 'false', pin: i });
            } else if (p.lift >= SET_AT) {
              p.lift = SET_AT;
              p.state = 'set';
              p.oversetTimer = 0;
              this.events.push({ type: 'set', pin: i });
              if (this.setCount() === this.pinCount) {
                this.open = true;
                this.events.push({ type: 'open' });
              }
            }
          } else {
            p.lift = Math.max(0, p.lift - SPRING_SPEED * 0.85 * dt);
          }
        } else {
          // Loose pins can be raised, but they never set: they just spring back.
          if (picked) {
            var before = p.lift;
            p.lift = Math.min(SET_AT, p.lift + FREE_SPEED * dt);
            this.scrape = Math.max(this.scrape, 0.22);
            if (before < SET_AT && p.lift >= SET_AT && !p.deadClicked) {
              p.deadClicked = true;
              this.events.push({ type: 'dead', pin: i });
            }
          } else {
            p.lift = Math.max(0, p.lift - SPRING_SPEED * dt);
            if (p.lift === 0) p.deadClicked = false;
          }
        }
      }
    }

    var target;
    if (this.jammed) target = 0.0;
    else {
      target = 0.012 + 0.18 * (this.setCount() / this.pinCount);
      var anyFalse = this.pins.some(function (q) { return q.state === 'false'; });
      if (anyFalse) target += 0.05;
    }
    var rate = this.open ? 5 : 11;
    this.rotation += (target - this.rotation) * Math.min(1, dt * rate);

    return this.events;
  };

  Lock.prototype.drainEvents = function () {
    var out = this.events;
    this.events = [];
    return out;
  };

  return {
    Lock: Lock,
    constants: {
      BIND_SPEED: BIND_SPEED,
      FREE_SPEED: FREE_SPEED,
      SPRING_SPEED: SPRING_SPEED,
      GRACE: GRACE,
      FALSE_AT: FALSE_AT,
      SET_AT: SET_AT
    }
  };
}));
