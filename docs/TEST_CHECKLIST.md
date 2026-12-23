# Test checklist

`[x]` was tested and works. `[ ]` could not be tested where the game was built, and needs a person with a real device.

**How it was tested.** In December 2026, by scripts that pressed the real keys, clicked and tapped the real buttons, and
took pictures that were then looked at. Most runs used Chromium 159. That machine has no graphics chip, so everything was
drawn in software at a few frames a second. Looks and behaviour could be judged there. Speed, sound and feel could not.

## 1. Automatic checks

- [x] `npm test`: all 69 checks pass (content, units, orbits, saved progress, damaged saves, keys, read-aloud, automatic
      picture quality, keeping the screen on, playing offline, shaders, icons, files and packed data)
- [x] `npm run build` finishes, and the built game runs from a sub-folder of a plain file server
- [x] The built game asks no other server for anything
- [x] Accessibility audit (axe-core, WCAG 2.2 A and AA) of the title, orbit read-outs, every menu, a card and a quiz, at
      laptop, phone and sideways-phone size: no violations. It cannot judge text that stands over the 3D picture, so
      that contrast was checked by eye.
- [x] A simulated strict graphics chip, which answers "not a number" wherever the shader language leaves a result open, as
      Macs, iPhones and Windows PCs do: not one broken pixel in over 1,000 pictures of the launch, the 23 worlds, the
      20 landing sites and the 4 cloud flights
- [x] No material asks for more than every WebGL 2 chip offers. Simulated chips with little or no anti-aliasing draw the
      game, and one that cannot draw it at all gets a clear message.

## 2. Launch

- [x] The first screen offers Explorer, Scientist and Auto, and asks for no name or age
- [x] Countdown from 10 to 0, ignition, smoke, flame, camera shake, lift-off
- [x] Climb over the coast, sky from blue to black, stage separation, escape tower, sunrise in orbit
- [x] Skip the launch, and launch again from the title

## 3. The solar system

- [x] All 23 worlds in orbit, each looked at in a picture
- [x] Star map at eight screen sizes, with the note on scale
- [x] Trips between planets and to a moon, watched and skipped
- [x] Free flight, coming close to a world, going back to the autopilot
- [x] Scan points in orbit, survey, and looking through the clouds of Venus and the haze of Titan
- [x] Markers on rings and probes disappear behind the planet (checked all the way around Saturn, Uranus and Mercury)
- [x] The Sun can be watched, but not landed on
- [x] Pausing while the ship dives towards a landing site holds the landing

## 4. Landing sites

At each site: touch down, step outside, walk or hover, jump, survey for hidden places, examine a discovery and collect its
card, look through the visor, open telemetry, walk away and get back with the button, climb aboard, lift off, arrive in
orbit.

|     | World     | Site                | Variant tested         |
| --- | --------- | ------------------- | ---------------------- |
| [x] | Mercury   | Caloris Basin       | manual landing         |
| [x] | Venus     | Phoebe Regio        | touch                  |
| [x] | Earth     | Namib Sand Sea      | automatic landing      |
| [x] | Moon      | Taurus-Littrow      | automatic landing      |
| [x] | Moon      | Tranquility Base    | reduced motion         |
| [x] | Mars      | Jezero crater       | automatic landing      |
| [x] | Mars      | Olympus Mons        | automatic landing      |
| [x] | Phobos    | Stickney crater rim | automatic landing      |
| [x] | Deimos    | Swift crater        | landing skipped        |
| [x] | Io        | Loki Patera         | touch, landing skipped |
| [x] | Europa    | Conamara Chaos      | manual landing         |
| [x] | Ganymede  | Uruk Sulcus         | landing skipped        |
| [x] | Callisto  | Valhalla            | reduced motion         |
| [x] | Titan     | Ligeia Mare         | automatic landing      |
| [x] | Enceladus | Baghdad Sulcus      | touch, landing skipped |
| [x] | Titania   | Messina Chasma      | landing skipped        |
| [x] | Miranda   | Verona Rupes        | landing skipped        |
| [x] | Triton    | South polar cap     | landing skipped        |
| [x] | Pluto     | Sputnik Planitia    | manual landing         |
| [x] | Charon    | Serenity Chasma     | landing skipped        |

- [x] The sites marked "landing skipped" were also flown all the way down on their own: a soft touchdown on the marked
      spot each time

## 5. Cloud flights

At each planet: reach level flight, steer, boost, dive to the depth limit, collect a card on the way and the hidden one at
the bottom, read why there is no landing, climb back to orbit.

|     | Planet  | Variant tested |
| --- | ------- | -------------- |
| [x] | Jupiter | complete entry |
| [x] | Saturn  | entry skipped  |
| [x] | Uranus  | entry skipped  |
| [x] | Neptune | entry skipped  |

- [x] The entries marked "entry skipped" were also flown completely on their own, ending in level flight

## 6. Cards, album and quizzes

- [x] All 184 card pictures looked at one by one
- [x] Card: flip, Explorer and Scientist texts, read aloud, source, note on theories
- [x] Album: filters by world, topic, rarity and found, search, locked cards with a hint, progress bars
- [x] Quizzes at both levels, a second try, and the bonus card
- [x] Closing scene when all cards are found
- [x] At least 6 cards for each planet and 3 for each moon (automatic check)

## 7. Reading and accessibility

- [x] Every menu, quiz and card at text sizes from 0.9 to 1.45, on phone and laptop sizes: nothing is cut off
- [x] Read-outs, captions and lessons at the largest text on phones (upright and sideways), tablets and a laptop: they
      never cover a button. On the smallest phones a long line of radio hides some read-outs until it has been spoken.
- [x] The same with the dyslexia-friendly typeface
- [x] Read aloud at both levels with a stand-in voice: pauses, speed, switching level while it speaks, stopping, and
      the rule of Apple devices that the first line must begin with a tap
- [x] Captions for every spoken line
- [x] Whole visits with "Reduce motion"
- [x] Metric and imperial units in cards, read-outs and telemetry
- [x] Menus by keyboard alone: order of focus, Escape, focus returns to where it was
- [x] High contrast mode as in Windows, dark and light, and "Increase contrast" as on Apple devices, both simulated: what
      is chosen, switched on or in focus can be seen in the title, orbit, settings, album, star map, card and quiz
- [x] What the browser hands to a screen reader for the launch read-out and the volume sliders
- [ ] Real screen reader (VoiceOver, NVDA or TalkBack)

## 8. Controls

- [x] Keyboard and mouse, including mouse capture and its release
- [x] Keys work by their place on the keyboard, and the printed letters also work on a French one (simulated)
- [x] Where the browser refuses to capture the mouse, dragging turns the view, and the lesson and the help page say so
- [x] Touch: left pad, looking around, every button
- [x] Full screen from the title and the pause menu
- [x] The Back gesture of Android closes one menu at a time. In play the first one pauses the game and the next one leaves
      it (simulated).
- [x] The screen stays on for five minutes after the last touch, and a refusal is taken quietly (simulated)
- [ ] Back gesture, screen staying on and Home Screen icon on a real phone
- [x] Everything loads before the title: no request to the server afterwards while visiting the Moon, Mars, Jupiter and Saturn
- [x] The first load stops when files cannot be fetched, keeps what arrived and goes on with Try again
- [x] Playing offline: after one visit the page starts again without a connection
- [x] Graphics reset while Jupiter is being built: it is built again. If that keeps happening, a message offers a way out.
- [ ] Landing on Jupiter on a real iPhone (it switched its graphics off among the full clouds; phones now draw light ones)
- [ ] Installing the app, and playing it in flight mode, on a real phone, tablet and computer
- [x] Gamepad with a stand-in device: walk, turn, jump, pause
- [ ] Real gamepad

## 9. Screens and browsers

- [x] Title, menus and read-outs from 360 × 600 (small phone) and 667 × 331 (the same held sideways) up to 3840 × 2160
- [x] Turning the phone and resizing the window during the game
- [x] A prompt, a radio line and a lesson at the same time in nine window shapes from 360 × 640 to 1280 × 720, in orbit, on
      foot and in the clouds: none covers another or a button
- [x] Chromium 159: everything on this page
- [x] Firefox 162 and WebKitGTK 2.52, a relative of Safari: the built game from the title through launch, star map, trip,
      landing on the Moon, walking, survey, album, pause menu, settings and a reload, without errors
- [x] The built game inside a frame of another site under strict rules (no full screen, no gamepads, with and without
      mouse capture): title, orbit, walking on the Moon, album, pause and a reload
- [ ] Real iPhone, iPad, Android phone and tablet
- [ ] Safari on a Mac

## 10. Saving, errors and interruptions

- [x] Progress survives a reload and shows "Continue at …"
- [x] Damaged or outdated saves are repaired when the game starts
- [x] Erase progress
- [x] A failed download shows a message and can be tried again
- [x] The graphics chip switching off and on again
- [x] Pausing, closing and changing scenes at awkward moments, double clicks on every main button

## 11. Speed

Measured per picture at the High setting. A laptop should have about 16 ms for each picture at 60 a second.

| Scene        | Draw calls | Triangles          | Work for the processor |
| ------------ | ---------- | ------------------ | ---------------------- |
| Launch       | 51 to 82   | 94,000 to 119,000  | below 4 ms             |
| Orbit        | 146 to 149 | 101,000 to 132,000 | below 4 ms             |
| On foot      | 27 to 105  | 320,000 to 890,000 | below 4 ms             |
| Cloud flight | 107        | 34,000             | below 4 ms             |

- [x] No memory growth after many changes of scene
- [x] First download 4 MB, about 23 MB by the time the player stands on the Moon
- [x] Graphics memory at its peak, on the launch pad: 222 MB on a phone at Low, 396 MB on a phone at Medium, 472 MB on a
      laptop at High
- [x] Automatic quality lowers and raises the picture size in a running game, and tests with simulated chips settle at
      60 pictures a second
- [ ] Real frame rate on a mid-range laptop and on phones

## 12. Still needs a person

- [ ] Sound by ear: balance of music, engines, wind, breathing and voices. Only levels and tone were measured.
- [ ] The voices of real devices, in English
- [ ] A scientist or a teacher reads the cards
- [ ] Children aged 7 to 9 play it without help
