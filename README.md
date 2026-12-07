# SPOOL

### A lockpicking study in brass and patience.

A tactile pin-tumbler lockpicking game that fits in one page. Find the binding
pin by feel, listen for the click, and let go before you overset. No frameworks,
no image assets, no samples, no build step.

![SPOOL mid-pick: two pins set, the third binding](screenshot.png)

<p align="center">
  <b><a href="#play">Play</a></b> ·
  <a href="#how-the-lock-works">How it works</a> ·
  <a href="#tests">Tests</a> ·
  <a href="#license">MIT licensed</a>
</p>

---

## Play

Open [`index.html`](index.html) in a desktop browser. That is the whole install.

Prefer a server? Any static server works:

```sh
python3 -m http.server 8000
# open http://127.0.0.1:8000/
```

There is no build, no package install, and no network access at runtime. If
Node is around, `npm start` does the same thing as the command above.

For a public demo, point GitHub Pages at the repository root. `index.html` is
the entry point and needs no build step.

**Controls**

| Input | Action |
| --- | --- |
| **Space** (hold) | Apply turning tension. Nothing moves without it. |
| **Mouse move** | Aim the pick under a pin. |
| **Left button** (hold) | Lift; release to let the pin spring back. |
| **R** | Drop every pin and deal the same lock again. |
| **M** | Mute / unmute. |
| **Enter** | Start; next lock from the win screen. |

Headphones help: the click, the scrape, and the 0.3 s stress tick are real
feedback channels, not decoration.

## How the lock works

A pin tumbler has driver pins above a shear line and key pins below it. The
right key lifts every break to the shear line at once. You do not have the key,
so you pick one pin at a time:

1. **Tension first.** Hold Space. The plug twists a fraction of a degree and one
   pin — the **binding pin** — starts carrying the load.
2. **Find the stiff one.** The binding pin moves slowly and scrapes. Loose pins
   rise quickly, click dead at the top, and spring back. Only the binding pin
   will stay.
3. **Set it.** Lift the binding pin until its break reaches the shear line. It
   clicks home, the plug rotates a little more, and the next pin binds.
4. **Let go.** Holding the pick against a freshly set pin for ~0.55 s pushes the
   driver into the housing and **oversets** the lock. The click is the cue; a
   red ring is the last warning. Release Space to drop everything and retry.
5. **Spool pins.** From lock 3 onward, some drivers are spools. They
   **false-set** partway up, stop hard, and rotate the plug a little. Release the
   pick once, then lift again to finish. The game explains this the first time.

The binding order is shuffled per lock. Releasing tension drops every pin: one
lock is one continuous attempt, not five independent ones.

### Locks and progression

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

The HUD tracks the lock number, pins set, time on this lock, and locks opened
this session. The seed is printed bottom right.

### Reproducible locks

The URL can replay a session exactly:

```text
index.html?seed=4242          # derive every lock from this seed
index.html?seed=4242&lock=3   # jump straight to lock 3
index.html?play=1&shot=1      # dev hooks: autostart, skip overlay fades
```

The same seed produces the same binding orders and pin types. A small
`window.__spool` object (`lock`, `phase`, `columns`, `time`, `pointer`) exists
for the browser playtest; `begin` and `next` are the only helpers that change
state.

## Under the hood

- **`engine.js` — the lock, with no DOM.** Lift is normalised per pin, `0` at
  rest and `1` with the key/driver break on the shear line. The binding order is
  a hidden permutation. The active pin moves at `BIND_SPEED`; loose pins move at
  `FREE_SPEED` and spring back. A set clicks at `1.0`; continued pressure starts
  the overset grace. Spools false-set at `0.58`. All constants sit at the top of
  the file.
- **`index.html` — the presentation.** One canvas at a fixed 1000 × 780 logical
  size, DPR-aware, responsive via CSS. Brass, steel, springs, the keyway, the
  pick and the tension lever are drawn procedurally. The HUD is HTML/CSS; the
  whole page is one inline script plus `engine.js`.
- **Audio is synthesised.** WebAudio noise bursts and short tones produce the
  click, dead click, thunk, rattle, scrape and open chord. No samples, no files.
- **Determinism.** Mulberry32 seeds every lock. Tests use fixed seeds so a
  failure is reproducible.
- **No magic.** The state machine is readable; there is no hidden animation
  layer deciding whether a pin sets. What you hear and see is what the model
  says.

## Tests

The simulation is deliberately DOM-free, so it runs in Node with no
dependencies:

```sh
node tests/engine.test.js
# or, if Node is installed:
npm test
```

The suite covers binding order, set/open, overset and jam, loose-pin spring
back, spool false-set recovery, generation invariants, and tension-release
resets. CI runs it on every push and pull request.

An optional real-browser playtest lives in [`tools/playtest.py`](tools/playtest.py).
It drives Firefox through Marionette, dispatches the same pointer and keyboard
events the game listens for, plays a complete lock (including a spool), asserts
the win overlay, and saves a screenshot. Its header contains the two commands
needed to launch Firefox and a local server; it uses only the Python standard
library.

## Project layout

```text
index.html            game, rendering, HUD, audio, input
engine.js             pure lock simulation (browser global + Node require)
tests/engine.test.js  mechanics tests, fixed seeds
tools/playtest.py     optional Firefox/Marionette playtest
screenshot.png        a real render, mid-pick
JOURNAL.md            build log: decisions, timestamps, what was verified
```

## Browser support

Desktop only. The game needs Space, a mouse button and pointer movement at the
same time, so phones and tablets have no usable control scheme yet.

| Browser | Status |
| --- | --- |
| Firefox 110+ | Baseline; verified on 159 (headless, real events) |
| Chrome / Edge 105+ | Expected; standard APIs, not separately tested |
| Safari 16+ | Expected; standard APIs, not separately tested |

If the HUD looks wrong in an older browser, container query units are the most
likely cause. The game logic itself has no exotic dependencies.

## Known limits

- **No touch controls.** A touch scheme would need an on-screen tension control.
- **No persistence.** No best scores, settings, or saved runs; refresh resets
  the session.
- The win panel covers part of the open lock. The ~1.3 s opening animation is
  the payoff window before the panel arrives.
- The cross-section is stylised. Pin lengths are decorative; the physics is a
  normalised model of a pin tumbler, not a CAD replica of a particular lock.
- Audio mix is deliberately dry and quiet. It was exercised in a headless
  browser without an audible output device, so the final balance is a judgement
  call made blind.
- Browser verification was Firefox only. Chromium/Safari are expected to work
  but were not run here.

## Roadmap

- A touch layout with an explicit tension control.
- Persistent best runs and a shareable daily seed.
- More driver types: serrated and mushroom pins.
- A slow-motion replay of the last attempt, pin by pin.
- A proper pause and "how to play" panel inside the game.

Ideas and issues are welcome. Mechanics belong in `engine.js`; presentation and
input belong in `index.html`; keep the two separated and run the tests.

## License

[MIT](LICENSE) © 2026 dimassaa

Built as a small study in tactile UI: the interesting part is not the lock, it
is the feeling of discovering state you cannot see.
