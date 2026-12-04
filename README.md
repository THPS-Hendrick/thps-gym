# Strength Journal & Tempo Coach (v6 — Modular Edition)

## File Structure (6 Core Files at Repo Root)
- `index.html` — Front Menu, Periodized Strength Plan, Fun Workouts, and all modals.
- `styles.css` — Shared dark-mode mobile UI + Front Menu & Sydney styles.
- `audio.js` — Shared Web Audio Metronome & Web Speech Voice engine.
- `sydney.js` — Self-contained **Sydney Workout** (Pull-ups → Push-ups → Squats infinite rounds) with custom rep steppers, 6s switch buffer, voice/metronome counting, and personal best history.
- `app.js` — Main router, Periodized Golf Strength Plan, RPE Progression Engine, Progress Graphs, Fail Wizard, and Firebase sync.
- `firebase-config.js` — Your `thps-gym` Firebase credentials (unchanged).

## Files to Upload to GitHub (`thps-hendrick-thps-gym`)
Upload these **5 files** to the root of your repo:
1. `index.html` (replaces v5)
2. `styles.css` (replaces v5)
3. `app.js` (replaces v5)
4. `audio.js` (**new file**)
5. `sydney.js` (**new file**)

*(You do not need to touch `firebase-config.js`.)*
