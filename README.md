# Spaceman

A space exploration game for ages 7 to adult. Launch from Earth at dusk, fly to every planet, walk on 20 landing
sites, fly through the clouds of the four giant planets, and collect 184 knowledge cards along the way.

It runs in a web browser. There is no server, account, advert, tracker or chat, and nothing about the player leaves
the device.

![The title screen: a rocket on its launch pad at dusk, reflected in the water](docs/images/title.webp)

<p>
  <img src="docs/images/liftoff.webp" width="49%" alt="The rocket lifts off over the water, with smoke rolling away from the pad" />
  <img src="docs/images/saturn.webp" width="49%" alt="Saturn and its rings seen from orbit, with the ship beside them" />
</p>

<p>
  <img src="docs/images/moon.webp" width="49%" alt="An astronaut on the grey plain of Tranquility Base, looking at the lunar module" />
  <img src="docs/images/mars.webp" width="49%" alt="An astronaut in Jezero crater on Mars, with a dust devil in the distance" />
</p>

<p>
  <img src="docs/images/clouds.webp" width="49%" alt="The winged ship flies above the cream and brown clouds of Jupiter" />
  <img src="docs/images/map.webp" width="49%" alt="The map of the solar system, with facts about Earth" />
</p>

All pictures here were taken in the running game.

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints. To play on a phone or tablet in the same Wi-Fi network, start it like this instead and open
the network address:

```bash
npm run dev -- --host
```

For a finished version that any static web host can serve:

```bash
npm run build
```

```bash
npm run preview
```

`npm run build` writes the game to `dist/`. `npm test` checks the content, units, orbits, saved progress, keys,
read-aloud, automatic picture quality, playing offline, shaders and files.

## Controls

|                         | Keyboard and mouse         | Touch                      |
| ----------------------- | -------------------------- | -------------------------- |
| Walk                    | W A S D, Shift to run      | Left pad                   |
| Look                    | Mouse, or the ← → keys     | Drag on the right side     |
| Jump, then hover        | Space, C to come down      | Jump                       |
| Examine                 | E                          | Examine                    |
| Find hidden places      | F                          | Survey                     |
| Visor or outside view   | V                          | View                       |
| Back to the ship        | H                          | Button, top right          |
| Orbit view              | Drag, scroll, E            | Drag, pinch, tap           |
| Free flight             | G, then W A S D            | Button, then left pad      |
| Clouds                  | W A S D, Shift, H to leave | Left pad, Boost            |
| Map, cards, log         | M, B, L                    | Top right                  |
| Telemetry, sound, pause | T, N, Esc                  | Pause menu                 |
| Full screen             | Title screen or pause menu | Same, see below for iPhone |

A gamepad works for walking and flying. Menus need a keyboard, a mouse or touch. The full list is in the game under
Pause, Controls and help.

An iPhone cannot fill the screen from a web page. Add the game to the Home Screen from the Share menu instead, and it
opens without the browser bars. It keeps its own saved progress there.

## Publish it

`.github/workflows/pages.yml` tests, builds and publishes the game on GitHub Pages after every change to `main`. It needs
one setting, once: on GitHub under Settings, Pages, set Source to GitHub Actions. The address is then
<https://4b4z7d8txh-lgtm.github.io/spaceman/>.

## Install it and play offline

The game can be installed as an app and works without a connection. This needs the finished version (`npm run build`) on
a web address that starts with `https`, or on `localhost`.

- Choose the download button at the top right of the title screen, or Settings, Offline.
- **Install.** Chrome, Edge and Android browsers show an Install button there. On an iPhone or iPad use Share, Add to Home
  Screen. In Safari on a Mac use File, Add to Dock.
- **Play offline.** The first visit saves the launch and Earth's orbit, about 10 MB. Places are saved as the player visits
  them. "Download the whole game" fetches everything at once, about 51 MB.
- **New versions** arrive in the background and start when the game is next closed and opened, or from the same page.

## What is in it

- **Launch.** Countdown, ignition, stage separation, and the first sight of Earth from orbit.
- **The solar system.** 23 worlds: the Sun, eight planets, Pluto and 13 moons, with a map, autopilot and free flight.
  The planets stand where they really are today.
- **Landings.** Every solid world has its own way down, with entry through the air where there is air. Landing assist can
  be switched off for a manual touchdown.
- **On foot.** Real gravity, sky colour, Sun height and light for each place. On Phobos and Deimos nobody could walk, so
  the player floats with small thrusters.
- **In the clouds.** Jupiter, Saturn, Uranus and Neptune have no ground. The ship grows wings and flies between the cloud
  decks, and a cutaway explains what lies below.
- **Cards.** 184 cards with two texts each: Explorer (short sentences, reading age 7 to 9) and Scientist (terms, figures
  and units). Every card names its source, and 54 of them carry a note that says which part is a theory.
- **Quizzes.** Two for each world. Passing one wins a bonus card.
- **Optional depth.** Telemetry, a Mission Control log, and metric or imperial units.

![The card album on the page for Mars, with twelve of fifteen cards found](docs/images/album.webp)

## For parents and teachers

- The first screen offers Explorer, Scientist or Auto. It asks for no name and no age. Auto starts with the simple texts
  and changes only when the player opens Scientist texts or passes Scientist quizzes.
- Text can be made larger, set in a dyslexia-friendly typeface, and read aloud at both levels with the voices built
  into the device.
- Nothing can go wrong for good. The ship always lands softly, oxygen never runs out, and quizzes can be tried again.
- "Reduce motion" removes camera shake, speed effects and card flips. It follows the device setting by default. The
  game also follows the system settings for high contrast.
- Progress is saved in this browser only, and can be erased under Settings, Progress.

## Design decisions

These were made while building, without asking.

- **One spacecraft.** The Meridian flies between worlds, lands, and grows wings for the giant planets. No real craft can do
  all of that. One ship keeps the story simple.
- **Sizes and distances are squeezed.** Drawn sizes follow the square root of true sizes, and distances from the Sun follow
  the square root of true distances. Bigger is always bigger and further is always further, but everything fits on
  the way. The map has a note that explains this.
- **Travel takes seconds.** The trip panel shows how far it really is and how long a real spacecraft needs.
- **Real ground where good data exists.** Taurus-Littrow, Tranquility Base and Jezero crater use elevation models from
  orbiters. The other 17 landing sites are generated, following what missions and papers describe.
- **Some liberties with the view.** The ship lands closer to the Apollo sites than NASA's guidelines allow, and closer to
  the Eduard Bohlen shipwreck in Namibia than the real distance. Pluto's ice cells and Miranda's cliff are drawn smaller
  than they are, so that they fit into a walk. Neptune is a little bluer than its true colour.
- **Weak gravity gets a little help.** On very small worlds the suit's jets push the player back down, because a real jump
  could last for minutes.
- **Card pictures are taken inside the game.** They show what the game can show honestly: real maps, modelled hardware and
  generated ground. Radar, infrared and ultraviolet views are named as such.
- **Space is quiet.** In a vacuum only sounds that travel through the suit or the hull are heard.

## Facts and sources

Every card names its source, mostly NASA and ESA fact sheets and mission pages, and papers for the finer points. The
texts were written for this game and have not been reviewed by a scientist or a teacher. If you plan to use it in
class, look through `public/data/planets.json` first.

These are the facts most likely to change. They were looked up in December 2026:

| Fact in the game                                        | Source                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Moons: Jupiter 115, Saturn 293, Uranus 29               | [NASA APOD, August 2026](https://science.nasa.gov/image-article/apod/apod-2026-august-11-six-moons-of-saturn/), [EarthSky](https://earthsky.org/space/more-moons-for-jupiter-and-saturn-total-satellite-discoveries/), [NASA Webb](https://science.nasa.gov/blogs/webb/2025/08/19/new-moon-discovered-orbiting-uranus-using-nasas-webb-telescope) |
| Artemis II, April 2026, 406,771 km from Earth           | [Boeing](https://www.boeing.com/features/2026/04/artemis-ii-crew-back-on-earth-after-historic-lunar-flyby)                                                                                                                                                                                                                                        |
| Air pressure on the summit of Olympus Mons, 72 Pa       | [Wikipedia](https://en.wikipedia.org/wiki/Olympus_Mons)                                                                                                                                                                                                                                                                                           |
| BepiColombo in orbit around Mercury since November 2026 | [ESA](https://www.esa.int/Science_Exploration/Space_Science/BepiColombo/Latest_updates_BepiColombo_s_arrival_at_Mercury)                                                                                                                                                                                                                          |
| Perseverance holds the driving record                   | [NASA JPL](https://www.jpl.nasa.gov/news/nasas-perseverance-sets-off-world-record-for-total-distance-driven/)                                                                                                                                                                                                                                     |
| Parker Solar Probe, 6.2 million km from the Sun         | [NASA](https://science.nasa.gov/blogs/parker-solar-probe/2026/12/09/nasas-parker-solar-probe-marks-30th-solar-encounter/)                                                                                                                                                                                                                         |
| Voyager 1 is one light-day away                         | [NASA JPL](https://www.jpl.nasa.gov/news/nasas-voyager-1-makes-history-reaching-one-light-day-from-earth/)                                                                                                                                                                                                                                        |
| MMX is on its way to Phobos                             | [ESA](https://www.esa.int/ESA_Multimedia/Images/2026/10/MMX_lifts_off_to_Mars_s_moon_Phobos)                                                                                                                                                                                                                                                      |
| Europa Clipper passed Earth in December 2026            | [NASA](https://science.nasa.gov/mission/europa-clipper/earth-flyby/)                                                                                                                                                                                                                                                                              |
| Europa's ice is about 29 km thick                       | [NASA JPL](https://www.jpl.nasa.gov/news/nasas-juno-measures-thickness-of-europas-ice-shell)                                                                                                                                                                                                                                                      |
| Io's strongest eruption so far                          | [NASA JPL](https://www.jpl.nasa.gov/news/nasa-juno-mission-spots-most-powerful-volcanic-activity-on-io-to-date/)                                                                                                                                                                                                                                  |
| Building blocks of life in the water of Enceladus       | [NASA JPL](https://www.jpl.nasa.gov/news/nasa-cassini-data-reveals-building-block-for-life-in-enceladus-ocean/), [ESA](https://www.esa.int/Science_Exploration/Space_Science/Cassini_proves_complex_chemistry_in_Enceladus_ocean)                                                                                                                 |
| Titan may have no global ocean                          | [NASA JPL](https://www.jpl.nasa.gov/news/nasa-study-suggests-saturns-moon-titan-may-not-have-global-ocean/)                                                                                                                                                                                                                                       |
| How long a day on Uranus is                             | [ESA](https://www.esa.int/ESA_Multimedia/Images/2025/04/Hubble_helps_determine_Uranus_rotation_rate_with_unprecedented_precision)                                                                                                                                                                                                                 |
| Uranus and Neptune may hold more rock than ice          | [University of Zurich](https://news.uzh.ch/en/articles/media/2025/Uranus-Neptune.html)                                                                                                                                                                                                                                                            |
| First pictures of the Sun's south pole                  | [ESA](https://www.esa.int/ESA_Multimedia/Images/2025/06/Solar_Orbiter_s_world-first_views_of_the_Sun_s_south_pole)                                                                                                                                                                                                                                |
| The Great Red Spot shrinks and wobbles                  | [NASA Hubble](https://science.nasa.gov/missions/hubble/nasas-hubble-shows-jupiters-great-red-spot-is-smaller-than-ever-measured), [2](https://science.nasa.gov/missions/hubble/nasas-hubble-watches-jupiters-great-red-spot-behave-like-a-stress-ball/)                                                                                           |
| Neptune's auroras                                       | [NASA Webb](https://science.nasa.gov/missions/webb/nasas-webb-captures-neptunes-auroras-for-first-time/)                                                                                                                                                                                                                                          |
| How old Saturn's rings are (debated)                    | [Scientific American](https://scientificamerican.com/article/how-old-are-saturns-rings-the-debate-rages-on), [PBS](https://www.pbs.org/newshour/world/study-suggests-saturns-rings-could-be-4-5-billion-years-old-just-like-the-planet)                                                                                                           |
| Phosphine on Venus (debated)                            | [Scientific American](https://www.scientificamerican.com/article/prospects-for-life-on-venus-fade-but-arent-dead-yet/)                                                                                                                                                                                                                            |
| How Charon was made (theory)                            | [University of Arizona](https://news.arizona.edu/news/newly-discovered-kiss-and-capture-mechanism-explains-formation-pluto-and-its-largest-moon)                                                                                                                                                                                                  |
| Miranda may have had an ocean (theory)                  | [Johns Hopkins APL](https://www.jhuapl.edu/news/news-releases/241028-uranus-moon-miranda-with-ocean-beneath-surface-new-study)                                                                                                                                                                                                                    |
| Pluto's haze cools its air                              | [UC Santa Cruz](https://news.ucsc.edu/2025/06/pluto-cooling-haze/)                                                                                                                                                                                                                                                                                |
| The Eduard Bohlen shipwreck                             | [Wikipedia](https://en.wikipedia.org/wiki/Eduard_Bohlen)                                                                                                                                                                                                                                                                                          |

## Change the content

All worlds, landing sites, cards and quizzes are in one file, `public/data/planets.json`. Every text has an `explorer`
and a `scientist` version. Measurements are written in metric inside double brackets, such as `[[21.9 km]]`, and the
game converts them for players who use imperial units.

Run `npm test` after a change. It checks that every card has both texts, a source, a picture and a place to be found,
and that the simple texts stay simple.

## How the project is organised

```
index.html            page shell and first paint
public/data           worlds, cards and quizzes
public/textures       planet and moon maps, ground, smoke
public/terrain        measured ground of three landing sites
public/cards          pictures on the cards
public/worlds         small pictures for the star map
public/icons          icons for the Home Screen
public/screenshots    pictures for the browser's install window
src/app               settings, saved game, input, reading levels, units
src/render            Three.js pipeline: planets, Sun, terrain, smoke, clouds
src/worlds            what each world and landing site looks like
src/models            rocket, ship, spacesuit, landers and rovers
src/scenes            launch, space, landing and walking, cloud flight
src/ui                read-outs, cards, album, quizzes, map, settings
src/audio             music, effects and read-aloud
src/sw.js             keeps the game's files on the device
tools                 scripts that made the maps, models and card pictures, and the list of files to keep
tests                 automatic checks
```

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the parts work together.
- [docs/TEST_CHECKLIST.md](docs/TEST_CHECKLIST.md) lists what was tested, and what still needs a person.
- [tools/assets/README.md](tools/assets/README.md) explains how to rebuild the maps and pictures.
- [PROGRESS.md](PROGRESS.md) is the milestone list.

## Credits and licences

Spaceman is not made or endorsed by NASA, ESA or any other space agency. The complete licence texts are in
[`public/licences.txt`](public/licences.txt), and in the game under Pause, Credits and sources.

**Planet and moon maps.** Most come from the public archive of the USGS Astrogeology Science Center. NASA and USGS
material is generally free of copyright. All maps were cropped, recoloured, filled in or resized.

| World                          | Data                                             | Credit                                                                                            |
| ------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Moon                           | Clementine, Lunar Reconnaissance Orbiter, Kaguya | NASA, Arizona State University, USGS, JAXA                                                        |
| Mars                           | Viking, MOLA                                     | NASA, USGS, NASA Ames                                                                             |
| Mercury                        | MESSENGER                                        | NASA, Johns Hopkins APL, USGS                                                                     |
| Venus                          | Magellan radar                                   | NASA, JPL, USGS                                                                                   |
| Jupiter                        | Cassini                                          | NASA, JPL, Space Science Institute                                                                |
| Io, Europa, Ganymede, Callisto | Galileo, Voyager                                 | NASA, JPL, USGS                                                                                   |
| Enceladus, Titan               | Cassini                                          | NASA, JPL, Space Science Institute, USGS                                                          |
| Triton                         | Voyager 2                                        | NASA, JPL, USGS                                                                                   |
| Pluto, Charon                  | New Horizons                                     | NASA, Johns Hopkins APL, Southwest Research Institute, USGS                                       |
| Phobos                         | Viking, Mars Express                             | NASA, ESA, DLR, FU Berlin, USGS                                                                   |
| Deimos                         | Viking                                           | NASA, Philip Stooke                                                                               |
| Earth                          | Blue Marble, Black Marble                        | NASA Earth Observatory, files from [three-globe](https://github.com/vasturiano/three-globe) (MIT) |
| Earth's clouds                 |                                                  | Tom Patterson, [shadedrelief.com](https://www.shadedrelief.com), public domain                    |

**Landing sites.** Taurus-Littrow: terrain model by Haase and others from Lunar Reconnaissance Orbiter pictures (NASA,
Arizona State University). Tranquility Base: Lunar Reconnaissance Orbiter and Kaguya heights (NASA, USGS, JAXA). Jezero:
terrain models made for Perseverance (NASA, JPL-Caltech, USGS).

**Sky.** Star list: Hipparcos catalogue from [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD 3-clause).
Milky Way: rebuilt from the Tycho-2 sky map of the NASA Goddard Scientific Visualization Studio, files from CesiumJS.

**Made for this game by code.** The maps of the Sun, Saturn, Uranus, Neptune, Titania and Miranda, the haze of Titan, 17
landing sites, all rocks, clouds, smoke and close-up ground, the rocket, ship, spacesuit and other hardware, the pictures on
the cards, and all music and sound. The mission patch is invented.

**Software and fonts.** [Three.js](https://threejs.org) (MIT, includes fflate) and [Vite](https://vite.dev) (MIT, only for
building). Archivo, Atkinson Hyperlegible Next, B612 and OpenDyslexic, all under the SIL Open Font Licence 1.1.

**The code of this game** has no licence yet. Until its owner adds one, others may read it but not reuse it.
