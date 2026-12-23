# Asset tools

Everything these scripts make is already in `public/`, so you only need them to change or rebuild an asset.

## 1. Set up

Python 3.11 or newer, Node, `curl`, about 5 GB of free disk space.

```bash
python3 -m venv venv && . venv/bin/activate
pip install numpy scipy pillow rasterio scikit-image fast-simplification xatlas fonttools brotli
```

## 2. Fetch the sources

```bash
tools/assets/download.sh raw
```

```bash
SPACEMAN_RAW=$PWD/raw python tools/assets/fetch_moon.py
```

`download.sh` skips finished files, and takes a filter as its second argument (`download.sh raw Pluto`).
`fetch_moon.py` reads only the parts it needs from two very large Moon files. The maps of Mars and the colour map
of the Moon are read directly over the network by `build_maps.py`.

## 3. Build

Each script reads `SPACEMAN_RAW` and writes into `public/`. The first four accept names, for example
`build_maps.py mars pluto`.

| Script | Makes | From |
| --- | --- | --- |
| `build_maps.py` | Colour and normal maps of 17 worlds | Space agency mosaics and elevation models |
| `build_procedural.py` | Saturn, Uranus, Neptune, Titania, Miranda, and the haze of Titan | Computed. No map with a clear licence exists, or the real one covers only part of the surface |
| `build_dems.py` | Ground at Taurus-Littrow, Tranquility and Jezero | Orbiter elevation models |
| `build_detail.py` | Close-up ground textures (dust, rock, ice, sand and more) | Computed |
| `build_sky.py` | Star list and Milky Way | Hipparcos catalogue, Tycho sky images |
| `build_smoke.py` | Smoke puffs with stored light directions | Computed |
| `build_astronaut.py` | Suit model and its textures. Takes about 6 minutes | Modelled in code as a solid, then meshed and unwrapped |

The settings used for the suit in the game:

```bash
STEP=0.005 FACES=26000 SPACEMAN_RAW=$PWD/raw python tools/assets/build_astronaut.py
```

## 4. Conventions

- Global maps are equirectangular, north up, longitude 180° W at the left edge and 180° E at the right.
- Normal maps store east in red, north in green and up in blue.
- The suit, the stars and all height grids are packed as text (`write_packed` in `common.py`, `loadPacked` in `src/app/assets.js`): compressed, then base64. Some web hosts hide or refuse binary files of an unknown type; all of them serve text.
- Ground tiles store height in steps of 2 to 10 cm above a base level (`step` and `base` in `public/terrain/dems.json`), row by row from the north-west corner.

## 5. Sources

The maps come from the public bucket of the USGS Astrogeology Science Center,
`https://asc-pds-services.s3.us-west-2.amazonaws.com/`. The full list of credits and licences is in the main
[README](../../README.md#credits-and-licences).

## Card pictures and star map portraits

The pictures on the cards are photographs taken inside the game's own engine. The recipes are in
`tools/cards/shots.json`: which world, where the camera stands, what it looks at. You need Playwright with Chromium.

```bash
npm install --no-save playwright && npx playwright install chromium
```

```bash
node tools/cards/shoot.cjs --only mars-delta,moon-eagle
```

```bash
python3 tools/cards/pack.py
```

`shoot.cjs` writes PNG files to `tools/cards/out`, and `pack.py` turns them into small WebP files in `public/cards`.
Leave out `--only` to take all 184. With `--kind globes` the same two steps rebuild the pictures on the star map.
