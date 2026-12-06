# Prompt: build my travel recap

Paste everything below into an assistant that can read your email, calendar and notes. Change the year if needed.

---

I want a complete list of every trip I took in {{YEAR}}, as legs of travel I can paste into my Travel Recap app.

Search every source you are connected to. Do not stop at the first one that has results:

- **Email**: flight, train, bus and ferry confirmations and e-tickets, boarding passes, itinerary and check-in
  emails, car rental and rideshare receipts, hotel and rental bookings, travel agency and corporate travel itineraries,
  loyalty programme activity summaries.
- **Calendar**: events with a location away from home, flights and trains added automatically, all-day events,
  out-of-office blocks, conferences, weddings, offsites.
- **Meeting and call notes**: mentions of being somewhere, travelling to or from somewhere, or meeting in person.
- **Anything else connected**: documents, chat, files, expense reports, photos with locations.

How to work:

1. Work out my home city first, from where most trips start and end. Tell me what you assumed.
2. Go month by month through the whole year so nothing is skipped. Search several ways for each kind of booking
   (airline names, "confirmation", "itinerary", "e-ticket", "boarding pass", "reservation", "your trip", "receipt").
3. Turn each booking into legs. A leg is one journey from one city to another by one way of travelling. A flight with
   a connection is two legs. A round trip is two legs.
4. Use the other sources to fill gaps. A hotel stay in a city I had no ticket to means I got there somehow: add the
   leg, and guess the mode from the distance (car under about 300 miles unless something says otherwise).
5. Make the legs chain. Each leg should start where the previous one ended. If there is a gap you cannot explain,
   keep the legs you can prove and list the gap in your notes.
6. Remove duplicates. The same flight often appears in a confirmation, a check-in reminder, a calendar event and a
   receipt. Count it once.
7. Leave out anything cancelled, refunded, rebooked onto something else, or only quoted or held. Check for a later
   cancellation or change email before trusting a confirmation.
8. Leave out everyday local movement in my home city (commutes, rides across town).

Reply with two things:

1. One code block containing only the legs, oldest first, in the format below.
2. After it, a short list of notes: the home city you assumed, legs you inferred instead of finding a ticket for, gaps
   you could not explain, and anything you left out and why.

