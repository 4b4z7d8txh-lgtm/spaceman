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
- [x] Real terrain: Taurus-Littrow (Apollo 17) and Jezero crater (Mars 2020)
- [x] Astronaut (first and third person), gravity-aware movement
- [x] Landing sequences
- [x] Discovery points and knowledge cards

## Milestone 4: every other world
- [ ] Mercury, Venus, Earth
- [ ] Phobos, Deimos
- [ ] Jupiter cloud flight, Io, Europa, Ganymede, Callisto
- [ ] Saturn cloud flight, Titan, Enceladus
- [ ] Uranus cloud flight, Titania, Miranda
- [ ] Neptune cloud flight, Triton
- [ ] Pluto, Charon
- [ ] Sun observation orbit

## Milestone 5: album, quizzes, audio, accessibility, settings, polish
- [ ] Collection album (filters, search, rarity, progress, flip)
- [ ] Two-tier quizzes with bonus cards
- [ ] Procedural soundtrack and sound effects
- [ ] Read-aloud, text size, dyslexia-friendly font, reduce motion
- [ ] Tutorial, pause menu, settings, telemetry panel, Mission Control log
- [ ] Touch controls

## Milestone 6: final review
- [ ] Full-project review and bug fixes
- [ ] Performance pass
- [ ] README, credits and licences
- [ ] Test checklist
