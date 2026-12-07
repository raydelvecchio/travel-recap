# travel-recap

Plays back a year of travel on a globe. You enter each leg (from, to, how you got there, optionally when) and it
animates the whole thing in order. A route you take more than once is drawn thicker each time.

![screenshot](docs/screenshot.png)

## Run

```sh
bun install
bun run dev
```

Open http://localhost:5173. Add `?sample` to the URL to watch a sample year.

`bun run test` runs the tests, `bun run build` builds to `dist/`.

## Notes

- Legs play in list order. Sort puts dated legs in date order; undated legs stay with the one before them.
- Space plays and pauses. Drag the globe to look around, scroll to zoom.
- The small slider is speed, 0.1× to 16×. Double-click it for 1×.
- The panel button hides the trip list.
- Click the mileage to switch to kilometres.
- Trips are kept in the browser's local storage. Export and Import move them around as JSON.
- City search is the [Open-Meteo geocoding API](https://open-meteo.com/en/docs/geocoding-api). It knows cities, not
  airport codes. Anything it can't find can be entered as `lat, lng`.

## Video

The film button on the playback bar exports the recap as a 1080p MP4 (H.264) at 60 frames per second. Pick the speed
and the shape (1920 × 1080, 1080 × 1920 or 1080 × 1080). The file is named with the date, like
`2026-12-06_journey.mp4`. The title and the globe sit inside the area phone apps leave clear, so portrait exports are
not covered by Instagram, TikTok or X controls. The video ends with the globe turning once to show every route, then fades to the year's totals: distance, times around
the Earth, cities, legs, most visited city, longest leg and legs per mode. The Cerebral Valley mark fades in and out
between the top right and bottom right corners during the video and sits under the totals at the end. It is rendered frame by frame, not
screen-recorded, so the result is smooth and exactly the speed you set. The whole trip runs at that speed; the totals
at the end run at half of it. Needs a browser with WebCodecs: Chrome, Edge or Safari.

## Bulk add

Bulk Add takes one JSON document: every city once with its coordinates, and legs that point at cities by code.

```json
{
  "places": {
    "SFO": { "name": "San Francisco", "lat": 37.7749, "lng": -122.4194 },
    "NYC": { "name": "New York", "lat": 40.7128, "lng": -74.006 }
  },
  "legs": [{ "date": "2026-03-06", "from": "SFO", "to": "NYC", "mode": "plane" }]
}
```

Cities are never looked up by name, so a leg always lands where its coordinates say. A document with a mistake adds
nothing and lists what to fix, and legs already on the list are skipped. The format is written up in
[docs/import-format.md](docs/import-format.md).

To have an assistant do the digging, press Copy Agent Prompt in the Bulk Add box and paste it into any agent that can
read your email, calendar and notes. The prompt is complete on its own: where to look, what counts as a leg,
how to handle connections, gaps, duplicates and cancellations, and the exact format to reply in, so the answer pastes
straight back in. You can read or copy it from [docs/agent-prompt.md](docs/agent-prompt.md).
