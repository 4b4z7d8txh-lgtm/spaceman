# Architecture

Spaceman is a static web app: ES modules, Three.js and Vite. There is no backend, account or analytics, and no network
request beyond the app's own files.

## Layout

```
index.html                 page shell, first paint, messages for browsers without scripts or WebGL 2
public/
  data/planets.json        every world, landing site, card (two reading levels) and quiz
  textures/                global maps, sky, ground detail, smoke
  terrain/                 measured ground of Taurus-Littrow, Tranquility and Jezero
  models/                  spacesuit mesh
  cards/                   one picture per card
  worlds/                  portraits for the star map
  screenshots/             pictures for the browser's install window
  fonts/                   self-hosted fonts
  licences.txt             licence texts, also shown in the game
src/
  main.js                  boot: settings, data, director, title screen
  sw.js                    service worker: keeps the game's files on the device
  app/                     no Three.js scenes in here: director, game actions, input, settings, saved game,
                           reading level, units, quality, full screen, file loading
  render/                  HDR pipeline and everything that is drawn by a shader
  worlds/                  recipes: how each world, landing site and giant-planet sky looks; orbits; terrain makers
  workers/                 terrain worker
  models/                  hardware built in code: rocket, ship, pad, spacesuit, landers, rovers
  scenes/                  launch, space (orbit, transit, free flight), surface (with descent and walk), clouds
  ui/                      read-outs, cards, album, quiz, map, settings, tutorial, log, help
  audio/                   score, effects, wind, breathing, read-aloud
  styles/                  design tokens and components
tools/assets/              scripts that made the maps, terrain, textures and suit (Python)
tools/cards/               the studio that photographs the card pictures inside the engine
tests/                     content, units, orbits, saved game, keys, read-aloud, picture quality, shaders and files
```

Only `three` is loaded at run time. Vite is used for development and building.

The spacesuit, the star list and the height grids are tables of numbers, compressed and stored as text
(`loadPacked` in `src/app/assets.js`). Some web hosts offer binary files only as downloads, which would leave the game
without ground to walk on.

## Flow

`Director` owns one renderer, one pipeline and one active scene. A scene has `load`, `enter`, `update(dt)`, `layers()`
(what to draw, back to front), `resize` and `exit`. To change scene, the director fades to black, disposes of the old
scene, builds the next one behind a progress line, compiles its shaders, then fades up. While a dialog is open the scene
stops.

Nothing is fetched while playing. All code is in the first bundle, the terrain worker included, and `src/app/preload.js`
fetches every file before the title appears and keeps it in memory, still compressed. Building a place unpacks what it needs,
because all maps unpacked at once would not fit into the memory of a phone.

A switch never waits for ever. If the device resets the graphics meanwhile, which phones do when memory runs short, the
director builds the place again with a lighter preset. After three tries, or a minute without progress, the player gets a
message with a way out. Some drivers never report that a shader is ready, so that wait ends after 15 seconds.

```
title -> launch -> space (orbit of Earth)
space (orbit) <-> map -> space (transit) -> space (orbit)
space (orbit) -> surface (descent, walk, lift-off) -> space (orbit)
space (orbit) -> clouds (entry, flight, climb) -> space (orbit)
```

`Game` holds the actions that cross scenes: travel, land, collect a card, open a panel, speak a line. Modules talk
through a small event bus (`src/app/events.js`). Settings and progress are two JSON objects in `localStorage`; if storage
is blocked the game still runs, without saving.

## Content

`planets.json` is the only place for text about worlds. Every text is a pair, `{ "explorer": …, "scientist": … }`, and
every measurement is a token such as `[[1.62 m/s2]]`. `units.js` turns tokens into metric or imperial for the screen, and
into spoken words for reading aloud.

A card says where it is found: `"in": "orbit"` with latitude and longitude, `"in": "surface"` with a site and metres
east and north of the ship, or `"in": "clouds"` with kilometres and altitude. Cards without a place are quiz prizes.

The reading level has three settings. Auto starts as Explorer and moves to Scientist after the player has opened a few
Scientist texts or passed Scientist quizzes. It never asks for an age.

## Drawing

- **Two scales.** Planets live in a far scene in planet units, the ship and the ground in a near scene in metres. The depth
  buffer is cleared between them, so neither loses precision. Drawn sizes and distances follow the square root of the
  real ones (`src/worlds/orbits.js`).
- **HDR.** Scenes are drawn into a half-float target with multisampling, then combined in one pass: bloom, Sun flare,
  exposure, AgX tone curve, visor, light grain.
- **Soft pass.** Smoke, plumes, dust and mist are drawn at reduced resolution against the scene's depth, then blended
  back. This keeps large, overlapping sprites cheap.
- **Planets.** One shader per world with colour, normal, cloud, night and ring maps, an analytic atmosphere, and the
  shadows that a planet and its rings cast on each other. Venus and Titan have a second map for the radar and infrared
  views. Moons cast no shadows on planets: they are drawn so much larger than life that the shadows would look wrong.
- **Terrain.** A worker builds three nested height tiles per site (2 m, 6 m and 16 to 64 m per sample), then bakes
  slopes, sky visibility and long Sun shadows into textures. Patches of a grid follow the camera and drop with the true
  curvature of the world. Close up, a repeating micro tile adds relief down to a few centimetres. Three sites start from
  measured ground, the others from recipes in `src/worlds/terrain/recipes.js`.
- **Light.** One analytic sky per site lights the ground, the rocks, the haze and every model, so they always agree.
- **Giant planets.** Three cloud decks are ray-marched in kilometres at reduced resolution and accumulated over
  several frames. Rings, moons and the Sun are drawn sharp behind them.
  An iPhone switched its graphics off there, for a reason not yet known. Phones get eleven samples per pixel instead, drawn
  into one picture and with nothing read back from the chip
  (`LIGHT` in `src/render/cloudsea.js`). `src/app/sky.js` remembers a failure and moves to the next simpler kind; the last one
  is haze alone.
- **Strict mathematics.** GLSL leaves some results open, such as the power of a negative number. Some drivers give a
  sensible value, but Apple's Metal and Direct3D on Windows answer "not a number", and bloom would spread one such pixel
  over the whole picture. So the base of every `pow` is written so that it cannot fall below zero, which `npm test`
  checks. As a safety net, bloom, the Sun flare, the final pass and the cloud history skip a broken pixel (`BROKEN` in
  `src/render/glsl.js`).
- **Small hardware.** No material asks for more than WebGL 2 guarantees. The ground uses all 16 textures a shader may
  read, so a new one there has to share a channel. The number of samples per pixel is asked for the half-float format
  itself, because some chips allow fewer there, or none.

## Speed

`src/app/quality.js` has four presets that set resolution, samples, terrain density, rock count, smoke count, shadow
size and ray steps. On Auto the game picks a preset from the graphics hardware and lowers or raises the resolution to
hold the frame time. If the smallest picture is still too slow, a lighter preset takes over. If fewer pixels do not
help, the sharpness comes back. Maps are unpacked only when they are needed, and textures are released when the player leaves.

## Input

`src/app/input.js` turns keyboard, mouse, touch and gamepad into the same actions (`move`, `look`, `jump`,
`interact`, …), so scenes never ask which device is used. On foot and in the clouds the mouse is captured, which means
buttons on the screen cannot be clicked. Every action there also has a key. Where a browser refuses to hand over the
mouse, as inside some frames, dragging turns the view instead, and the lessons and the help page say so.

Keys are read by position, so W, A, S and D lie together on every keyboard. A key without a job answers to the letter
printed on it, which makes M and the rest work as written on French keyboards.

On Android a drag from the edge of the screen is the Back gesture, which happens by accident while looking around. Through
the browser's `CloseWatcher` it closes the top menu. With no menu open it pauses the game, and one more leaves the page.

`src/app/screen.js` keeps the screen on for five minutes after the last touch, because a launch takes longer than most
phones wait before they go dark. `public/manifest.json` and `public/icons` let players add the game to the Home Screen;
`tools/icons.cjs` draws the icons.

## Offline

`src/sw.js` is a service worker that answers every request for a file of the game from the device, and saves what it has to
fetch. `tools/offline.js` runs at the end of `npm run build` and writes it to `dist/sw.js` with a list of all files: path,
fingerprint, size, and who saves it. The worker saves the program and its fonts. Everything else is fetched by the page
at the start, which hands it to the store once the title is up, so nothing is downloaded twice. The same script gives the page
its list, as the module `virtual:files`. `npm run dev` does not use the worker.

Saved files carry their fingerprint in the address (`?v=…`), so two versions can lie side by side. A new version fetches only
what changed, including worlds the player had saved, and waits until the old one is closed everywhere or the player asks for
it. Code and content therefore always belong together. `src/app/offline.js` does the rest in the page: installing,
saving everything, and resuming. The player sees it in `src/ui/offline.js`.

## Read-outs

`src/ui/hud.js` holds the instruments of every scene, `src/ui/shell.js` the radio line, the prompt and the arrival title,
and `src/ui/tutor.js` the lessons. They share one window from a small phone to a television, so `Hud._arrange()` measures
what is on screen and hands the style sheets a few lengths on `#ui`:

- `--mid` and `--room`: middle and width of the free column between the instruments and the buttons. Line, prompt and
  lesson stand in it.
- `--low`: height of the prompt. Without room beside the buttons the class `above` lifts it, and all the rest, over them.
- `--foot`: height of the line, above a prompt if there is one. `--cap` lifts the lesson by the height of the line.
- `--head`: lower edge of the name of the place. A lesson that would reach it waits until the line has been spoken.

`#ui.touching` keeps the lower corners free for the thumbs. On `<html>`, `tight` stands for large text on a narrow phone
and `short` for a phone held sideways (`settings.js`).

## Accessibility

- Menus are real HTML dialogs with labels, focus order, focus trapping and Escape.
- Captions show every spoken or radio line and stay long enough to read.
- Text size, the dyslexia-friendly typeface and reading aloud apply to every text in the game.
- Everything on the glass grows with large windows, so it stays readable on a television. The style sheets use `--px` in
  place of a pixel for that.
- "Reduce motion" follows the device setting and removes shake, speed effects, lightning flicker and card flips.
- `contrast.css` serves Windows' high contrast mode, where the browser replaces all colours and drops gradients and
  shadows, and "Increase contrast" on Apple devices. A new control that shows its state by background alone needs a rule
  there.
