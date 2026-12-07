import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { parseBulk } from "./bulk"
import { placeNameKey, rankPlaces, splitPlaceQuery } from "./geocode"
import { videoPlan } from "./export"
import { distanceKm, project, shortestLngDelta, slerp, toLatLng, toVec } from "./geo"
import { routeExtraWidth, routeKey } from "./render"
import { parseTrips, serializeTrips } from "./storage"
import { sampleTrips } from "./sample"
import { tripStats } from "./stats"
import { buildTimeline, playheadAt, sortByDate } from "./timeline"
import { MODES, type Trip } from "./types"

const SFO = { name: "San Francisco", lat: 37.7749, lng: -122.4194 }
const TYO = { name: "Tokyo", lat: 35.6895, lng: 139.6917 }
const NYC = { name: "New York", lat: 40.7128, lng: -74.006 }

const trip = (id: string, from: typeof SFO, to: typeof SFO, date?: string): Trip => ({ id, from, to, mode: "plane", date })

describe("geo", () => {
  it("measures a great-circle distance", () => {
    expect(distanceKm(SFO, TYO)).toBeGreaterThan(8200)
    expect(distanceKm(SFO, TYO)).toBeLessThan(8350)
  })

  it("crosses the Pacific on the short way round", () => {
    const mid = toLatLng(slerp(toVec(SFO.lat, SFO.lng), toVec(TYO.lat, TYO.lng), 0.5))
    expect(Math.abs(mid.lng)).toBeGreaterThan(150)
    expect(mid.lat).toBeGreaterThan(40)
  })

  it("survives a route between antipodes", () => {
    const mid = slerp(toVec(0, 0), toVec(0, 180), 0.5)
    expect(mid.every(Number.isFinite)).toBe(true)
  })

  it("hides the far side of the globe and keeps a lifted point that clears the edge", () => {
    const camera = { lat: 0, lng: 0 }
    expect(project(toVec(0, 0), camera).visible).toBe(true)
    expect(project(toVec(0, 180), camera).visible).toBe(false)
    expect(project(toVec(0, 95), camera).visible).toBe(false)
    expect(project(toVec(0, 95), camera, 0.2).visible).toBe(true)
  })

  it("turns the short way across the date line", () => {
    expect(shortestLngDelta(170, -170)).toBe(20)
    expect(shortestLngDelta(-170, 170)).toBe(-20)
  })
})

describe("timeline", () => {
  const timeline = buildTimeline([trip("a", SFO, TYO), trip("b", TYO, NYC)])

  it("plays legs in order and ends on the last destination", () => {
    expect(playheadAt(timeline, 0)?.segment.trip.id).toBe("a")
    const end = playheadAt(timeline, timeline.duration)
    expect(end?.segment.trip.id).toBe("b")
    expect(end?.progress).toBe(1)
    expect(end?.distanceKm).toBeCloseTo(timeline.distanceKm)
  })

  it("rests at a destination between legs", () => {
    const first = timeline.segments[0]
    const resting = playheadAt(timeline, first.start + first.duration + 0.1)
    expect(resting?.segment.trip.id).toBe("a")
    expect(resting?.travelling).toBe(false)
  })

  it("has no playhead without trips", () => {
    expect(playheadAt(buildTimeline([]), 1)).toBeNull()
  })

  it("draws a route travelled again thicker, in either direction, up to a limit", () => {
    expect(routeKey(trip("a", SFO, NYC))).toBe(routeKey(trip("b", NYC, SFO)))
    expect(routeKey(trip("a", SFO, NYC))).not.toBe(routeKey(trip("c", SFO, TYO)))
    expect(routeExtraWidth(1)).toBe(0)
    expect(routeExtraWidth(3)).toBeGreaterThan(routeExtraWidth(2))
    expect(routeExtraWidth(50)).toBe(routeExtraWidth(5))
  })

  it("speeds the whole video up evenly and the closing spin and card by half as much", () => {
    const once = videoPlan(timeline, 1)
    const fourfold = videoPlan(timeline, 4)
    expect(fourfold.leadIn).toBeCloseTo(once.leadIn / 4)
    expect(fourfold.spinFrom).toBeCloseTo(once.spinFrom / 4)
    expect(fourfold.total - fourfold.spinFrom).toBeCloseTo((once.total - once.spinFrom) / 2)
    expect(videoPlan(timeline, 2).total - videoPlan(timeline, 2).spinFrom).toBeCloseTo(once.total - once.spinFrom)
    expect(once.statsFrom + once.statsFade).toBeCloseTo(once.spinFrom + once.spinSeconds)
    expect(videoPlan(timeline, 16).total - videoPlan(timeline, 16).statsFrom).toBeCloseTo(1.5)
  })

  it("sorts by date and keeps undated legs after the leg they followed", () => {
    const sorted = sortByDate([trip("c", SFO, TYO, "2026-06-01"), trip("d", TYO, NYC), trip("a", NYC, SFO, "2026-01-05")])
    expect(sorted.map((entry) => entry.id)).toEqual(["a", "c", "d"])
  })
})

describe("trip files", () => {
  it("round-trips an export", () => {
    const trips = [trip("a", SFO, TYO, "2026-03-14")]
    expect(parseTrips(serializeTrips(trips))).toEqual(trips)
  })

  it("rejects a trip without coordinates", () => {
    expect(() => parseTrips(JSON.stringify([{ from: { name: "Nowhere" }, to: TYO }]))).toThrow("Trip 1")
  })

  it("falls back to a plane for an unknown way of travelling", () => {
    expect(parseTrips(JSON.stringify([{ from: SFO, to: TYO, mode: "teleport" }]))[0].mode).toBe("plane")
  })
})

describe("bulk import", () => {
  const places = {
    SFO: { name: "San Francisco", lat: 37.7749, lng: -122.4194 },
    WAS: { name: "Washington, D.C.", lat: 38.9072, lng: -77.0369 },
    SAN: { name: "San Diego", lat: 32.7157, lng: -117.1611 },
  }
  const document = (legs: unknown[], table: Record<string, unknown> = places) => JSON.stringify({ places: table, legs })

  it("places every leg at the coordinates its code names", () => {
    const text = document([
      { date: "2026-05-05", from: "SFO", to: "WAS", mode: "plane" },
      { date: "2026-05-18T09:00:00Z", from: "was", to: "SAN", mode: "Flight" },
      { from: "SAN", to: "SFO", mode: "car" },
    ])
    const { trips, problems } = parseBulk("Here you go:\n```json\n" + text + "\n```", [])
    expect(problems).toEqual([])
    expect(trips.map((leg) => [leg.from.name, leg.to.name, leg.mode, leg.date])).toEqual([
      ["San Francisco", "Washington, D.C.", "plane", "2026-05-05"],
      ["Washington, D.C.", "San Diego", "plane", "2026-05-18"],
      ["San Diego", "San Francisco", "car", undefined],
    ])
    expect(trips[1].to).toEqual(places.SAN)
  })

  it("adds nothing and names every problem when any part is wrong", () => {
    const text = document(
      [
        { date: "2026-05-05", from: "SFO", to: "WAS", mode: "plane" },
        { date: "2026-02-31", from: "SFO", to: "DCA", mode: "teleport" },
        { from: "SFO", to: "SFO", mode: "car" },
        { to: "WAS", mode: "car" },
      ],
      { ...places, BAD: { name: "Nowhere", lat: "north", lng: 200 } }
    )
    const { trips, problems } = parseBulk(text, [])
    expect(trips).toEqual([])
    expect(problems).toEqual([
      "places.BAD needs lat as a number from -90 to 90",
      "places.BAD needs lng as a number from -180 to 180",
      'legs[1].to is "DCA", which is not a code in places',
      "legs[1].mode must be one of plane, train, car, boat, bus, bike, walk",
      "legs[1].date must be a real day written YYYY-MM-DD, or left out",
      "legs[2] starts and ends in San Francisco",
      "legs[3].from is missing",
    ])
    expect(parseBulk("2026-05-05 | San Francisco -> Washington, D.C. | plane", []).problems).toHaveLength(1)
  })

  it("skips legs already on the list and keeps a journey made twice", () => {
    const text = document([
      { date: "2026-05-05", from: "SFO", to: "WAS", mode: "plane" },
      { from: "WAS", to: "SFO", mode: "plane" },
      { from: "WAS", to: "SFO", mode: "plane" },
    ])
    const first = parseBulk(text, [])
    expect(first.trips).toHaveLength(3)
    expect(parseBulk(text, first.trips)).toMatchObject({ trips: [], skipped: 3, problems: [] })
  })

  it("gives a city already on the list its existing coordinates", () => {
    const existing = [trip("a", SFO, NYC, "2026-01-02")]
    const text = document(
      [{ date: "2026-02-02", from: "NYC", to: "SF2", mode: "plane" }],
      { SF2: { name: "san francisco", lat: 37.62, lng: -122.38 }, NYC: { name: "New York", lat: 40.7128, lng: -74.006 } }
    )
    const { trips, problems } = parseBulk(text, existing)
    expect(problems).toEqual([])
    expect(trips[0].to).toBe(SFO)
  })
})

describe("place matching", () => {
  it("splits a region off a place name however it is written", () => {
    expect(splitPlaceQuery("Washington, D.C.")).toEqual({ name: "Washington", hints: ["dc"] })
    expect(splitPlaceQuery("Washington DC")).toEqual({ name: "Washington", hints: ["dc"] })
    expect(splitPlaceQuery("San Diego, CA, USA")).toEqual({ name: "San Diego", hints: ["ca", "usa"] })
    expect(splitPlaceQuery("Santa Fe")).toEqual({ name: "Santa Fe", hints: [] })
  })

  it("spells a place name one way", () => {
    expect(placeNameKey("St. Louis")).toBe(placeNameKey("Saint Louis"))
    expect(placeNameKey("San José del Cabo")).toBe(placeNameKey("san jose del cabo"))
    expect(placeNameKey("Washington, D.C.")).toBe(placeNameKey("Washington DC"))
    expect(placeNameKey("東京")).not.toBe(placeNameKey("横浜"))
  })

  it("ranks the place a region points at first, then towns, then the bigger place", () => {
    const place = (name: string, region: string, country: string, countryCode: string, population: number | null, kind = "PPL") => ({
      name,
      lat: population ?? 1,
      lng: name.length,
      region,
      country,
      countryCode,
      population,
      kind,
    })
    const sanDiegos = [
      place("San Diego", "Cesar Department", "Colombia", "CO", 18531),
      place("San Diego Zoo", "California", "United States", "US", null, "PRK"),
      place("San Diego", "California", "United States", "US", 1404452),
    ]
    expect(rankPlaces(sanDiegos, [])[0].region).toBe("California")
    expect(rankPlaces(sanDiegos, ["ca"])[0]).toMatchObject({ name: "San Diego", region: "California" })
    expect(rankPlaces(sanDiegos, ["colombia"])[0].country).toBe("Colombia")
    const londons = [place("London", "Ontario", "Canada", "CA", 422324), place("London", "England", "United Kingdom", "GB", 8961989)]
    expect(rankPlaces(londons, ["uk"])[0].country).toBe("United Kingdom")
    expect(rankPlaces(londons, ["ontario"])[0].country).toBe("Canada")
  })

  it("reads past notes with brackets, keeps a short walk and refuses a leg that goes nowhere", () => {
    const doc = JSON.stringify({
      places: { A: { name: "Paradise", lat: 46.8501, lng: -121.7601 }, B: { name: "Panorama Point", lat: 46.854, lng: -121.764 } },
      legs: [{ from: "A", to: "B", mode: "walk" }],
    })
    expect(parseBulk("```json\n" + doc + "\n```\nNotes: [inferred] {none}", [])).toMatchObject({ trips: [{ mode: "walk" }], problems: [] })
    const twins = JSON.stringify({
      places: { NYC: { name: "NYC", lat: 40.7128, lng: -74.006 }, NY: { name: "New York", lat: 40.7128, lng: -74.006 } },
      legs: [{ from: "NYC", to: "NY", mode: "car" }],
    })
    expect(parseBulk(twins, []).problems).toEqual(["legs[0] starts and ends in NYC"])
  })
})

describe("agent prompt", () => {
  const prompt = readFileSync("docs/agent-prompt.md", "utf8")

  it("names every mode the app accepts", () => {
    for (const mode of MODES) expect(prompt).toContain(`\`${mode}\``)
  })

  it("gives an example the app reads without a problem", () => {
    const { trips, problems } = parseBulk(prompt.slice(prompt.indexOf("Example:"), prompt.indexOf("**2. Notes")), [])
    expect(problems).toEqual([])
    expect(trips).toHaveLength(9)
    expect(trips.every((leg) => leg.date)).toBe(true)
  })
})

describe("stats", () => {
  it("totals the sample year", () => {
    const stats = tripStats(buildTimeline(sampleTrips()))
    expect(stats.title).toBe("2026 in travel")
    expect(stats.legs).toBe(15)
    expect(stats.places).toBe(12)
    expect(stats.mostVisited).toEqual({ name: "San Francisco", visits: 3 })
    expect(stats.longestLeg?.from).toBe("Sydney")
    expect(stats.timesAroundEarth).toBeGreaterThan(1)
    expect(stats.modes.map((entry) => `${entry.mode} ${entry.legs}`)).toEqual(["plane 9", "train 2", "car 2", "boat 2"])
  })

  it("is empty without legs", () => {
    const stats = tripStats(buildTimeline([]))
    expect(stats.mostVisited).toBeNull()
    expect(stats.longestLeg).toBeNull()
  })
})

describe("bad input", () => {
  it("drops dates that are not real days and gives repeated ids a fresh one", () => {
    const parsed = parseTrips(
      JSON.stringify([
        { id: "same", from: SFO, to: TYO, date: "2026-99-99" },
        { id: "same", from: TYO, to: NYC, date: "2026-02-31" },
      ])
    )
    expect(parsed.map((entry) => entry.date)).toEqual([undefined, undefined])
    expect(new Set(parsed.map((entry) => entry.id)).size).toBe(2)
  })
})
