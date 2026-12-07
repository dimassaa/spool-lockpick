# SPOOL

**A tactile pin-tumbler lockpicking game in one page.** No libraries, no image
assets, no build step. You get a pick, a tension wrench, and a lock whose binding
order you have to discover by feel. Listen for the click, and let go before you
push it too far.

![SPOOL mid-pick: two pins set, the third binding](screenshot.png)

## Run it

Open `index.html` in a modern desktop browser. That is the whole install.

The only companion file is `engine.js` (a plain script, not a module), so this
also works straight from `file://`. If you prefer a server:

```sh
python3 -m http.server 8000
# then open http://127.0.0.1:8000/
```

## Controls

| Input | Action |
| --- | --- |
| **Space** (hold) | Apply turning tension. Nothing moves without it. |
| **Mouse move** | Aim the pick under a pin. |
| **Left button** (hold) | Lift. Release to let the pin spring back. |
| **R** | Drop all pins and deal the same lock again. |
| **M** | Mute / unmute. |
| **Enter** | Start; advance to the next lock from the win screen. |

## How the lock works

A real pin tumbler has driver pins above the shear line and key pins below it.
A key would lift every break to the shear line at once. You do not have the key,
so you pick one pin at a time:

1. **Tension first.** Hold Space. The plug twists a fraction of a degree and one
   pin — the **binding pin** — starts carrying the load.
2. **Find the stiff one.** The binding pin moves slowly and scrapes. Loose pins
   rise quickly, click dead at the top, and spring back. Only the binding pin
   will stay.
3. **Set it.** Lift the binding pin until its break reaches the shear line. It
   clicks home, the plug rotates a little more, and the next pin binds.
4. **Let go.** Holding the pick against a freshly set pin for ~0.55 s pushes the
   driver pin into the housing and **oversets** the lock. The click is the cue.
   A red ring is the last warning. Release Space to drop everything and retry.
5. **Spool pins.** From lock 3 onward some drivers are spools. They **false-set**
   partway up, stop hard, and rotate the plug a little. Release the pick once,
   then lift again to finish the pin. If in doubt, the game tells you the first
   time.

The binding order is shuffled per lock, so the correct sequence is different
every time. Releasing tension drops every pin: one lock is one continuous
attempt.

## Locks and progression

| Lock | Pins | Spools |
| --- | --- | --- |
| 1 | 3 | 0 |
| 2 | 4 | 0 |
| 3 | 4 | 1 |
| 4 | 5 | 1 |
| 5 | 5 | 2 |
| 6 | 6 | 2 |
| 7 | 6 | 2 |
| 8+ | 7 | 2–3 |

The HUD shows the lock number, pins set, elapsed time on this lock, and how many
locks you have opened this session. There is no save data and no network traffic.

### Reproducible locks

The seed is printed at the bottom right. Add it to the URL to replay a session:

```
index.html?seed=4242            # locks derived from this seed
index.html?seed=4242&lock=3     # jump straight to lock 3
index.html?play=1&shot=1        # dev/photo hooks: autostart, no overlay fades
```

The same seed produces the same binding orders and pin types. `lock=N` also
makes screenshots and regression runs deterministic. A small `window.__spool`
object (`lock`, `phase`, `columns`, `time`, `pointer`) exists for the browser
playtest; it is read-only apart from the `begin`/`next` helpers.

## What works

- Full pick → tension → set → open loop with real mouse and keyboard events.
- Hidden binding order, friction difference, dead clicks on loose pins.
- Overset grace period with escalating red warning, jam state, release-to-reset.
- Spool false sets with a one-release recovery step.
- Procedural locks, difficulty curve, session stats, win screen, next lock.
- Synthesised WebAudio: metal clicks, spring/drop rattle, scrape, open chord.
  No samples, no external files.
- Responsive layout, DPR-aware canvas, mute, keyboard start/next.
- Reproducible seeds via the URL.

## Known limits

- **Desktop only.** It needs Space + left button + mouse movement at the same
  time; there is no touch control scheme.
- **Session only.** No persistence, no best-score table, no settings.
- The cross-section is stylised rather than a simulation of a particular real
  lock. Pin lengths are decorative; the physics lives in normalised lift values.
- Audio is generated; it is intentionally quiet and dry. Headphones help.
- The win panel is centred and covers part of the open lock. The opening
  animation is visible for ~1.3 s before it appears.
- Browser coverage was exercised in Firefox (headless, via Marionette). The code
  uses standard Canvas 2D, Pointer Events and WebAudio and should run in current
  Chromium-based browsers, but that was not separately test-verified here.

## Tests

The lock model is deliberately DOM-free so the rules can be tested in Node:

```sh
node tests/engine.test.js
```

No dependencies needed. It checks binding order, set/open, overset and jam,
loose-pin spring-back, spool false-set recovery, generation invariants, and
tension-release resets.

An optional browser playtest is in `tools/playtest.py`. It drives a real Firefox
through Marionette, dispatches real pointer/keyboard events, plays an entire
lock (including a spool), asserts the win overlay, and saves a screenshot. Its
header lists the two commands needed to launch Firefox and the local server.
It uses only the Python standard library.

## Files

```
index.html            game, rendering, HUD, audio, input
engine.js             pure lock simulation (browser global + Node require)
tests/engine.test.js  mechanics tests
tools/playtest.py     optional real-browser playtest (Firefox Marionette)
screenshot.png        actual render, mid-pick
JOURNAL.md            build log, decisions, timestamps
```

## Sources, licences, and privacy

Everything here — the simulation, the canvas artwork, the WebAudio recipes, the
tests — was written for this project. There are **no third-party libraries,
fonts, images, samples, or datasets**, and the page makes **no network requests**
at runtime. All randomness is local (seeded `mulberry32`). No cookies, no
storage, no analytics.

The lock behaviour is informed by general, publicly known pin-tumbler and
locksport concepts (binding order, shear line, spool pins, overset). No code or
text was copied from another project.
