# Travel Recap bulk import format

Bulk Add takes one JSON document. Every city is listed once in `places` with its coordinates, and each leg in `legs`
points at its two cities by code. A leg is one journey from one place to another by one way of travelling. A trip with
a connection is two legs.

```json
{
  "places": {
    "CODE": { "name": "City name", "lat": 0.0, "lng": 0.0 }
  },
  "legs": [
    { "date": "YYYY-MM-DD", "from": "CODE", "to": "CODE", "mode": "plane" }
  ]
}
```

- `places` is an object. Each key is a code, and each value has `name` (text), `lat` and `lng` (numbers, not
  text).
- `legs` is a list, oldest first. `from` and `to` are codes that exist in `places` and are different from each
  other.
- `date` is `YYYY-MM-DD`, the day the leg departed. Leave the key out if unknown.
- `mode` is exactly one of `plane`, `train`, `car`, `boat`, `bus`, `bike`, `walk`. It is required.
- It must be valid JSON: double quotes, no comments, no trailing commas, nothing else inside the block.
- The app rejects the whole document if any leg uses a code that is not in `places`, so check every code before you
  reply.

Example:

```json
{
  "places": {
    "SFO": { "name": "San Francisco", "lat": 37.7749, "lng": -122.4194 },
    "TAHOE": { "name": "Lake Tahoe", "lat": 39.0968, "lng": -120.0324 },
    "NYC": { "name": "New York", "lat": 40.7128, "lng": -74.006 },
    "LON": { "name": "London", "lat": 51.5074, "lng": -0.1278 },
    "PAR": { "name": "Paris", "lat": 48.8566, "lng": 2.3522 },
    "ATH": { "name": "Athens", "lat": 37.9838, "lng": 23.7275 },
    "SANTORINI": { "name": "Santorini", "lat": 36.3932, "lng": 25.4615 }
  },
  "legs": [
    { "date": "2026-01-17", "from": "SFO", "to": "TAHOE", "mode": "car" },
    { "date": "2026-01-19", "from": "TAHOE", "to": "SFO", "mode": "car" },
    { "date": "2026-03-06", "from": "SFO", "to": "NYC", "mode": "plane" },
    { "date": "2026-03-10", "from": "NYC", "to": "LON", "mode": "plane" },
    { "date": "2026-03-14", "from": "LON", "to": "PAR", "mode": "train" },
    { "date": "2026-03-18", "from": "PAR", "to": "ATH", "mode": "plane" },
    { "date": "2026-03-24", "from": "ATH", "to": "SANTORINI", "mode": "boat" },
    { "date": "2026-03-28", "from": "SANTORINI", "to": "ATH", "mode": "boat" },
    { "date": "2026-03-29", "from": "ATH", "to": "SFO", "mode": "plane" }
  ]
}
```

Rules:

- The app never looks a city up by name. The coordinates in `places` are where the city is drawn, so use the city
  centre in decimal degrees, with west and south negative.
- A code is the city's IATA code where it has one, or any short code in capitals. One code per city.
- List legs in the order they happened, oldest first, and include the journey home.
- If anything is wrong (a code that is not in `places`, a missing coordinate, an unknown mode, an impossible date),
  nothing is added and every problem is listed with where it is.
- A leg that is already in the app is skipped, so the same document can be pasted again safely.
- Text around the JSON, such as a code fence, is ignored.
