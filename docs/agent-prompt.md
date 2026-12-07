# Prompt: build my travel recap

Paste everything below the line into an assistant that can read your email, calendar and notes. Change the year if
needed. It is complete on its own: what to search, how to decide what counts, and the exact format to reply in.

---

# Task

Build a complete list of every trip I took in {{YEAR}} (January 1 to December 31), as legs of travel that I will paste
into my Travel Recap app. The app animates each leg on a globe in order, so the list has to be complete, in order,
and free of duplicates. You reply with one JSON document: every city listed once with its coordinates, and legs that
point at those cities by code. The app never looks a city up by name, so the coordinates you give are where it goes.

A **leg** is one journey from one city to another by one way of travelling. A flight with a connection is two legs.
A round trip is two legs. A road trip with three overnight stops is four legs.

# Where to look

Search every source you are connected to. Do not stop at the first one that returns results, and say in your notes
which sources you could and could not reach.

**Email** (the richest source)

- Flights: booking confirmations, e-tickets, receipts, itinerary updates, schedule changes, check-in reminders,
  boarding passes, upgrade and seat emails, lounge passes, in-flight wifi receipts, baggage claims.
- Rail, bus and ferry: tickets and confirmations from national rail operators, Amtrak, Eurostar, Trainline, Omio,
  FlixBus, Greyhound, ferry and cruise lines.
- Cars: rental confirmations and return receipts, rideshare and taxi receipts in other cities (Uber, Lyft, Bolt,
  Grab), tolls, parking, fuel and EV charging receipts away from home.
- Stays: hotel, Airbnb, Vrbo, Booking.com and hostel confirmations and folios. A stay proves I was in a city on
  those nights even when there is no ticket.
- Aggregators and agents: Expedia, Kayak, Google Travel, Hopper, TripIt, Navan, Concur, Egencia, Amex Travel, Chase
  Travel, corporate travel desks. These often hold the whole itinerary in one email.
- Events: conference registrations, wedding and event invitations, race and tournament entries, restaurant and
  activity bookings in other cities.
- Loyalty programmes: monthly or yearly activity summaries from airlines and hotels list every flight and stay.
- Money: card statements and expense reports with merchants in other cities or currencies, foreign transaction
  alerts.

Useful search terms: `confirmation`, `itinerary`, `e-ticket`, `boarding pass`, `check-in`, `reservation`,
`booking`, `your trip`, `your flight`, `your stay`, `receipt`, `folio`, `rental agreement`, the names of airlines,
rail operators and booking sites, and the names of cities once you find them. Search by sender as well as by subject.

**Calendar**

- Flights, trains and stays added automatically from email.
- Events with a location outside my home city, all-day and multi-day events, out-of-office blocks.
- Conferences, offsites, weddings, holidays, visits to family.
- A change of time zone on events is evidence of where I was.

**Meeting and call notes**

- Mentions of being somewhere, travelling to or from somewhere, or meeting someone in person.
- Notes taken from an unusual place ("in the lobby", "at the airport", "from the Tokyo office").
- Plans discussed ahead of a trip, which tell you what to look for in email.

**Anything else connected**

- Documents and spreadsheets (trip plans, packing lists, shared itineraries), chat and messages, files and photos
  with locations, expense tools, task lists.

# How to work

1. **Home city.** Work out where I live from where most trips start and end. If I moved during the year, note the
   date and both cities.
2. **Sweep the whole year.** Go month by month, January to December, so nothing is skipped. Also check the last
   weeks of the year before and the first weeks of the year after for trips that cross the new year; include only
   the legs that departed in {{YEAR}}.
3. **Collect evidence per trip.** Group everything that belongs to one trip away from home before writing legs.
4. **Write the legs.** Turn each trip into legs in the order travelled, out and back.
5. **Fill gaps.** Each leg should start in the city where the previous one ended. Where it does not, look for the
   missing journey. If evidence shows I was in a city with no ticket to it (a hotel stay, a meeting, a receipt), add
   the leg that got me there and mark it as inferred in your notes.
6. **Remove duplicates.** The same journey usually appears as a confirmation, a reminder, a calendar event and a
   receipt. Count it once.
7. **Check each leg happened.** Look for a later cancellation, refund, rebooking or schedule change before trusting
   a confirmation. Use the final version of a changed itinerary.
8. **Read it back in order.** Walk the list from the first leg to the last and confirm it makes a continuous path
   that returns home wherever I returned home.

# What counts

Include:

- Every journey between two different cities or towns, by any mode.
- Connections as separate legs, using the connecting city (San Francisco to Dallas, then Dallas to Miami).
- The journey home at the end of each trip.
- One-way trips and moves.
- Day trips to another city.
- Legs in someone else's car, on a tour bus, on a cruise (one leg per port to port sailing).

Leave out:

- Anything cancelled, refunded, missed, or replaced by a rebooking.
- Quotes, holds, price alerts, searches, abandoned carts and marketing emails.
- Bookings made for other people that I did not travel on.
- Travel inside one city: commutes, rides across town, getting to and from the airport.
- Anything you cannot tie to a date or to evidence. Do not invent legs to make the list look complete.

# Judgement calls

- **Cities, not terminals.** Write the city the airport or station serves: `New York`, not `JFK` or `Newark
  Liberty`; `London`, not `Heathrow`; `Tokyo`, not `Narita`. Use the airport's own city only when it is the real
  destination.
- **One entry per city.** Every city goes in `places` exactly once, however many legs use it. Never list the same
  city under two codes, and never give two cities the same code.
- **Codes.** Use the city's three-letter IATA code where it has one (`SFO`, `NYC`, `LON`, `WAS`, `TYO`), and a
  short code of your own in capitals where it does not (`TAHOE`, `SANTORINI`). The code only has to be unique in
  your reply and used the same way in every leg.
- **Coordinates.** Give the latitude and longitude of the city centre in decimal degrees, to four decimal places.
  North and east are positive, south and west are negative: San Francisco is `37.7749, -122.4194`, Sydney is
  `-33.8688, 151.2093`. Check the signs. Make sure you have the right city of that name: San Diego, California is
  `32.7157, -117.1611`, not a San Diego in South America.
- **Names.** `name` is what is shown on screen: the plain city name, such as `Washington, D.C.` or `San Diego`.
  Add a region only where two cities in your reply share a name (`Portland, Maine`).
- **Small or unusual places.** A resort, park, lake, trailhead or village is a place like any other: give it a name,
  a code and its coordinates.
- **Dates.** Use the local departure date of the leg. For an overnight flight, that is the day it took off.
- **Unknown date.** If you know a leg happened but not the day, leave `date` out of that leg and put the leg where
  it belongs in the order.
- **Unknown mode.** With no evidence, choose by distance and geography: `car` under about 300 miles (500 km) on the
  same landmass, `plane` beyond that or across water, `boat` only when there is a ferry or cruise booking.
- **Rental cars and road trips.** One leg per stretch between overnight stops, from the pickup city to the return
  city.
- **Mixed journeys.** A train to the airport city and then a flight is two legs only if the train went between two
  different cities.
- **Rideshare.** Count it only when it went from one city to another.

# Reply format

Reply with exactly two things.

**1. One code block containing only this JSON document:**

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

**2. Notes, after the code block, as a short list:**

- The home city you assumed.
- Which sources you searched, and any you could not reach.
- Legs you inferred without a ticket, each with the evidence you used.
- Gaps you could not explain (I was in A, then in B, with nothing in between).
- Bookings you left out and why (cancelled, duplicate, someone else's).
- Anything you want me to confirm.

If I reply with corrections, or paste back problems the app reported, send the whole JSON document again with the
fixes applied, not just the changed parts. The app skips legs it already has, so a full resend is always safe.
