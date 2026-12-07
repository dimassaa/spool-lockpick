# JOURNAL

## 2026-12-07 13:06:29 +03 — Start

Empty directory. 60-minute autonomous session.

### Project choice: SPOOL — a browser lockpicking game

**What:** A single-file browser game about picking a pin-tumbler lock. Side-view
cross-section, mouse to position the pick, hold to lift, hold Space for tension.
Procedural locks, binding order must be discovered by feel, overset = jam,
spool pins add false sets, audio gives tactile feedback.

**Why:** The forbidden list kills most of the obvious visual toys (reaction-
diffusion, Physarum, anamorphosis, cellular automata, turtle languages). A
tactile lockpicking simulation is a mechanic rather than a visualization: it is
about *feeling* hidden state, which is a different kind of interaction, and it
fits in an hour with zero dependencies.

**Definition of done (MVP):**
- [x] Playable lock with 5 pins, tension + pick controls
- [x] Binding order randomized per lock; setting and overset work
- [x] Win animation, next lock, reset
- [x] WebAudio clicks and scrapes
- [x] README + journal

**Stretch:** spool pins with false sets, tricky pins, timer/streak, tutorial.

**Assumptions:**
- One HTML file + vanilla JS/canvas, served by `python3 -m http.server`.
- No system installs needed; no git repo.

**Time budget:** build 13:10–13:40, polish 13:40–13:50, docs/wrap 13:50–14:00.

---

## 2026-12-07 13:12 — Engine built, mechanics tests green

Wrote `engine.js` as a pure model (UMD: browser global + Node require). Rules:
binding permutation, friction on the active pin, instant set with a 0.55 s overset
grace, release-tension resets everything, spool false-set at 0.58 needs one pick
release. `tests/engine.test.js` covers binding order, overset/jam, loose pins,
spool sequence, generation invariants and tension release. All pass.

Assumption recorded: releasing tension drops *all* set pins (single-pin picking
is one continuous attempt). Resetting is the price of a mistake.

## 2026-12-07 13:25 — Renderer + real browser playthrough

Firefox is installed, so I used headless Firefox + the Marionette protocol as a
real test harness (not a subagent): navigate, dispatch real Pointer/Keyboard
events, poll state, screenshot. Script lives outside the deliverable for now.

Found and fixed a rendering bug: `KEYWAY_BOTTOM` was undefined, which threw
inside `drawPlug` every frame and silently cut the render off before pins and
pick. Diagnostics overlay made it obvious.

Automated playthrough of lock 1 (3 pins): real Space keydown, real pointermove /
pointerdown / pointerup, pin set times 1.95 s each, lock opens, win overlay
appears, 0 JS errors. No overset during the bot run.

## 2026-12-07 13:34 — Final pass: feedback, screenshot, docs

Added a stress tick and a red ring during the 0.55 s overset grace so the click
is a fair cue, not a trap. Fixed the win-panel fine print (R is inactive while
the lock is open). Removed the temporary on-screen error reporter and dead code
(openElapsed, unused crosshair). Regenerated the README hero shot from the live
game via a cropped WebDriver screenshot.

Verification at close:
- `node tests/engine.test.js` -> all 6 groups pass.
- Real Firefox playthrough lock 1 (3 pins): 1.94–1.97 s per pin, open, win
  overlay, 0 JS errors.
- Lock 3 (4 pins, 1 spool): standard pin, spool false-set -> release -> set,
  two more standard pins, open, win overlay.
- Jam path: set a pin, keep holding -> overset event, jam, release Space ->
  full drop. No errors.
- `file://` load works; `python3 -m http.server` path works.

## Result

**SPOOL** is playable and self-contained in this directory. Open `index.html`;
no build, no dependencies, no external assets. `engine.js` is a pure model with
Node tests. `tools/playtest.py` can replay a whole lock in headless Firefox.

### Decisions kept
- Releasing tension drops every set pin: one lock = one continuous attempt.
  This is harsh but makes the tension wrench meaningful.
- Overset grace 0.55 s, stress tick at 0.30 s, visible red ring from 0.16 s.
- Spool false set at 0.58, recovered by releasing the pick once (not tension).
- Binding order is shuffled, never shown. Stiffness, scrape and the click are
  the only signals.
- Desktop-only controls (Space + mouse). No touch fallback.

### Honestly unfinished / not covered
- No touch or gamepad support.
- No persistence, best score, settings, or pause menu.
- The win panel covers part of the open lock; the ~1.3 s animation is the payoff
  window.
- Browser verification was Firefox 159 headless only. Chromium should work
  (standard Canvas/PointerEvents/WebAudio) but was not tested here.
- Audio was code-reviewed and exercised without errors, but not listened to in
  this headless environment; mix is a judgement call made blind.
- The cross-section is stylised: pin lengths are decorative, physics is a
  normalised model.

### Time
Start 13:06, stop 13:34 (+03). About 30 minutes of build/test time; the rest of
the hour was not needed, so I stopped rather than add risky features.

## 2026-12-07 13:46 — Repository packaging (post-session request)

Initialised git on `main` at the owner's request. No local identity override:
commits use the already-configured global identity. Split the history into the
built game, the public README + MIT licence, and the CI/test scaffolding so each
step is reviewable on its own.

README was rewritten for a visitor arriving cold: play first, a one-minute
mechanics explanation, reproducible seeds, implementation notes, browser
support, honest limits, and a short roadmap. MIT licence added under the name
`dimassaa`. Journal remains tracked; it is part of the project's record.

Repository name, description, topics and the GitHub Pages setting are account
metadata, not files, so they are proposed in the delivery message rather than
encoded here.
