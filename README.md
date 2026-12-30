# ol-climbs

Finds the climbs in a track, colours them by gradient on an OpenLayers map and shows the profile of each one.

![Four climbs of the Sella Ronda on an OpenLayers map, with the list of climbs in a card](demo/preview.png)

**[Open the demo](https://bikingnetwork.github.io/ol-climbs/)**, also with a GPX file of your own.

- Give it a whole ride. It finds where each climb begins and ends, how long and how steep it is.
- The climb is coloured in even sections, and the card shows the same sections with the same numbers.
- Move along the profile, or along the climb on the map: a mark moves on both and says how far the top is and how many metres are left.
- Works without a server, a key or an account. No dependencies besides OpenLayers.
- Works with a keyboard, a screen reader and touch. Metric or imperial, and every text can be translated.

It is one OpenLayers control: add it to the map and remove it like any other. The projection of the view is respected.

## Requirements

OpenLayers 10, any current browser, desktop or phone.

## Install

```
npm install ol github:bikingnetwork/ol-climbs
```

## Use

```js
import Map from 'ol/Map.js';
import {Climbs} from 'ol-climbs';
import 'ol/ol.css';
import 'ol-climbs/style.css';

const map = new Map({target: 'map', layers, view});
const climbs = new Climbs(await (await fetch('ride.gpx')).text());
map.addControl(climbs);
climbs.fit();
```

The track can be the text of a GPX or TCX file, GeoJSON with heights, or an array of points: `[lng, lat, height]` or `{lng, lat, ele}`. Heights are needed: a track without them is drawn, but it has no climbs.

## Options

`new Climbs(track, options)`

| Option | Default | What it does |
|---|---|---|
| `name` | | `climb => string`, the name of a climb. Without it climbs are "Climb 1", "Climb 2" |
| `panel` | `true` | The card with the list and the profiles. `false` leaves only the map layer |
| `position` | `'bottomleft'` | Corner of the map: `topleft`, `topright`, `bottomleft`, `bottomright` |
| `collapsed` | `false` | Start with the card folded |
| `fit` | `true` | Move the map to the climb that is chosen |
| `units` | `'metric'` | or `'imperial'` |
| `locale` | browser | How numbers are written, for example `'de'` |
| `labels` | English | Texts of the card, see `Climbs.LABELS`. Give only those you change |
| `colors` | `Climbs.COLORS` | `[[-Infinity, '#f2c230'], [4, '#f28c1e'], …]`: from this gradient on, this colour (`#rrggbb`) |
| `trackColor` | `'#3b6fd8'` | Colour of the rest of the track |
| `weight` | `5` | Width of the track, px |
| `zIndex` | `10` | Order of the lines among the layers |
| `minGainM` | `50` | Smallest climb, metres of height |
| `minLengthKm` | `0.5` | Shortest climb |
| `minGrade` | `3` | Lowest average gradient, percent |
| `baseGrade` | `2` | Road flatter than this is trimmed from the ends of a climb |
| `toleranceM` | `30` | How deep a dip may be before it splits a climb in two |

## Methods

| Method | What it does |
|---|---|
| `getClimbs()` | The climbs: `startKm`, `endKm`, `lengthKm`, `gainM`, `startEleM`, `topEleM`, `avgGrade`, `maxGrade` (steepest 500 m), `category`, `sections` |
| `select(index)` | Chooses a climb, from 0. `null` goes back to the whole route |
| `setTrack(track)` | Shows another track |
| `fit()` | Moves the map to the chosen climb or the whole route, clear of the card |
| `getExtent()` | Extent of the whole route, in the projection of the view |

## Events

| Event | Data |
|---|---|
| `climbselect` | `climb`, or `null` when the list is shown |
| `climbmove` | `km` from the start of the track and `climb`, while the mark moves; `km` is `null` when it leaves |
| `climbsfound` | `climbs`, after `setTrack()` |

```js
climbs.on('climbselect', ({climb}) => console.log(climb?.lengthKm));
```

## Only the numbers

`findClimbs(points)` and `parseTrack(text)` are exported too, for a list or a table without a map.

## How climbs are found

Heights are put on an even 50 m grid and averaged over 300 m, which takes out the noise of a recorder. A climb is a rise that stays steeper than `baseGrade`; its foot and top are the lowest and the highest point against that slope, so a flat run-in is not counted. The category (HC, 1 to 4) comes from length in metres times average gradient, a common convention and not an official one: races set their own.

Bridges and tunnels are a known weak spot. When the heights of a file come from a terrain model, the road seems to climb over the hill above a tunnel.

## Develop

`npm install`, `npm test`. For Leaflet and MapLibre there are twins with the same options: [leaflet-climbs](https://github.com/bikingnetwork/leaflet-climbs), [maplibre-gl-climbs](https://github.com/bikingnetwork/maplibre-gl-climbs).

## Licence

MIT. Made by [Biking Network](https://biking.network). The demo tracks: roads © OpenStreetMap contributors (ODbL), heights Mapterhorn.
