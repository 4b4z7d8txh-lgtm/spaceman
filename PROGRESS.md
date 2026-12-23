# Spaceman: progress

Status key: `[x]` done, `[ ]` pending.

## Milestone 0: architecture, file tree and assumptions
- [x] Tooling: Vite + Three.js r188, no other runtime dependencies
- [x] Architecture and file tree (see `docs/ARCHITECTURE.md`)
- [x] Assumptions recorded (README, "Design decisions")
- [x] Asset pipeline for NASA/USGS maps (`tools/assets`)

## Milestone 1: launch sequence
- [x] HDR render pipeline (bloom, filmic tone curve, Sun flare, grain)
- [x] Launch complex at dusk, rocket, service tower
- [x] Countdown 10 to 0, ignition, smoke, flame, camera shake
- [x] Ascent: sky fades from blue to black, stage separation, orbit insertion
- [x] Earth from space

## Milestone 2: solar system navigation and map
- [x] Planet renderer (atmospheres, clouds, night side, rings with shadows)
- [x] Sun, Milky Way and real star catalogue
- [x] Navigation map, transit flight, autopilot and free flight
- [x] Orbit view with scan points
- [x] Scaling note

## Milestone 3: Moon and Mars
- [x] Terrain engine (worker, clipmap, baked shadows, detail materials)
- [x] Real terrain: Taurus-Littrow (Apollo 17), Tranquility Base (Apollo 11) and Jezero crater (Mars 2020)
- [x] Astronaut (first and third person), gravity-aware movement
- [x] Landing sequences
- [x] Discovery points and knowledge cards

## Milestone 4: every other world
- [x] Mercury, Venus, Earth
- [x] Phobos, Deimos
- [x] Jupiter cloud flight, Io, Europa, Ganymede, Callisto
- [x] Saturn cloud flight, Titan, Enceladus
- [x] Uranus cloud flight, Titania, Miranda
- [x] Neptune cloud flight, Triton
- [x] Pluto, Charon
- [x] Sun observation orbit

## Milestone 5: album, quizzes, audio, accessibility, settings, polish
- [x] Collection album (filters, search, rarity, progress, flip)
- [x] Two-tier quizzes with bonus cards
- [x] Procedural soundtrack and sound effects
- [x] Read-aloud, text size, dyslexia-friendly font, reduce motion
- [x] Tutorial, pause menu, settings, telemetry panel, Mission Control log
- [x] Touch controls

## Milestone 6: final review
- [x] Full-project review and bug fixes: all 23 worlds, 20 landing sites and 4 cloud flights played from start to finish
- [x] Performance pass: draw calls, triangles, processor time and memory are listed in `docs/TEST_CHECKLIST.md`
- [x] README, credits and licences
- [x] Test checklist: `docs/TEST_CHECKLIST.md`. Its open items need a real device or a person: speed on a real graphics
      chip, sound by ear, phones and tablets, Safari, a gamepad, a screen reader, children and a teacher
