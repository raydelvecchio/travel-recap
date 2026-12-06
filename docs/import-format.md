# Travel Recap bulk import format

Write one leg of travel per line. A leg is one journey from one place to another by one way of travelling. A trip
with a connection is two legs.

```
DATE | FROM -> TO | MODE
```

- **DATE** is optional, as `YYYY-MM-DD`. Use the day the leg departed. Leave it out if unknown.
- **FROM** and **TO** are city names. Add a region or country after a comma when the name is ambiguous
  (`Portland, Maine`, `Cambridge, United Kingdom`). Use the city, not the airport code or station name.
  To pin an exact spot, add coordinates after the name: `Lake Tahoe @ 39.0968, -120.0324`.
- **MODE** is one of `plane`, `train`, `car`, `boat`, `bus`, `bike`, `walk`. It defaults to `plane` when left out.

Rules:

- List legs in the order they happened, oldest first.
- Include the journey home. A round trip is two lines.
- One line per leg, nothing else on the line. Lines starting with `#` are ignored.
- Do not invent legs. Skip anything you are not sure happened (cancelled or refunded bookings, holds, quotes).

Example:

```
2026-01-17 | San Francisco -> Lake Tahoe @ 39.0968, -120.0324 | car
2026-01-19 | Lake Tahoe @ 39.0968, -120.0324 -> San Francisco | car
2026-03-06 | San Francisco -> New York | plane
2026-03-10 | New York -> London, United Kingdom | plane
2026-03-14 | London, United Kingdom -> Paris | train
2026-03-24 | Athens -> Santorini | boat
```

JSON works too, as a list of legs with the same fields. Places can be plain names, or objects with coordinates:

```json
[
  { "date": "2026-03-06", "from": "San Francisco", "to": "New York", "mode": "plane" },
  { "from": { "name": "Lake Tahoe", "lat": 39.0968, "lng": -120.0324 }, "to": "San Francisco", "mode": "car" }
]
```
