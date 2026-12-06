# Travel Recap

An animated globe recap of where you went in a year. Add each leg of your travel (from, to, how you travelled, and
optionally the date), press play, and an icon flies, drives, rides or sails the whole route across a black and white
globe.

## Run it

```sh
bun install
bun run dev
```

Then open the address it prints (http://localhost:5173 by default). Add `?sample` to the address to watch a sample
year play straight away.

| Command | What it does |
| --- | --- |
| `bun run dev` | Runs the app locally with live reload |
| `bun run build` | Typechecks and builds the static site into `dist/` |
| `bun run preview` | Serves the built site |
| `bun run test` | Runs the unit tests |
| `bun run typecheck` | Typechecks without building |

## Using it

- **Add a leg**: type a city in From and To and pick it from the list, choose how you travelled, optionally set a
  date, and press Add Leg. The next leg starts where the last one ended. Anywhere the search does not know can be
  typed as `latitude, longitude`.
- **Order**: legs play in list order. Reorder them with the arrows on each row, or press Sort by Date. A leg without
  a date stays with the leg before it.
- **Play**: the play button or the space bar. Drag the long slider to move through the recap, and the short slider to
  set the speed from 0.1× to 16× (double-click it to return to 1×).
- **Look around**: drag the globe and scroll to zoom. The camera follows the traveller again when the recap moves.
- **Clean view**: the panel button in the control bar hides the trip list, for screen recording.
- **Distance**: click the running distance to switch between miles and kilometres.

## Your data

Trips are saved in the browser's local storage, so they survive a reload on the same browser. Export writes them to a
`travel-recap.json` file and Import reads one back, which is how to move a year between browsers or keep a copy.

```json
{
  "version": 1,
  "trips": [
    {
      "id": "any-unique-text",
      "from": { "name": "San Francisco", "lat": 37.7749, "lng": -122.4194 },
      "to": { "name": "Tokyo", "lat": 35.6895, "lng": 139.6917 },
      "mode": "plane",
      "date": "2026-08-02"
    }
  ]
}
```

`mode` is one of `plane`, `train`, `car`, `boat`, `bus`, `bike`, `walk`. `date` is optional.

City search uses the free [Open-Meteo geocoding API](https://open-meteo.com/en/docs/geocoding-api). Only the text
typed into a place field is sent to it.

## How it is built

Vite, React and TypeScript, with no map library: the globe is drawn on one canvas.

| File | What lives there |
| --- | --- |
| `src/lib/geo.ts` | Great-circle maths and the globe projection |
| `src/lib/timeline.ts` | Turns the list of legs into a playable timeline |
| `src/lib/render.ts` | Draws the globe, routes, stops and the travelling icon |
| `src/lib/land.ts` | Builds the dotted land from Natural Earth coastlines |
| `src/lib/storage.ts` | Saving, importing and exporting trips |
| `src/lib/geocode.ts` | Place search |
| `src/components/` | The globe canvas, trip panel, playback controls and heads-up display |
| `src/styles.css` | Every colour, size and radius, as variables at the top |
