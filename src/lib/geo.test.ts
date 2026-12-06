import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { parseBulk, resolveLegs } from "./bulk"
import { distanceKm, project, shortestLngDelta, slerp, toLatLng, toVec } from "./geo"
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
  it("reads one leg per line, with the fields in any order and the usual words for a mode", () => {
    const { legs, problems } = parseBulk(`
      # spring
      2026-03-06 | San Francisco -> New York | plane
      London, United Kingdom → Paris | 3/14/2026 | rail
      - Athens to Santorini | ferry
    `)
    expect(problems).toEqual([])
    expect(legs.map((leg) => [leg.date, leg.from.query, leg.to.query, leg.mode])).toEqual([
      ["2026-03-06", "San Francisco", "New York", "plane"],
      ["2026-03-14", "London, United Kingdom", "Paris", "train"],
      [undefined, "Athens", "Santorini", "boat"],
    ])
  })

  it("reads a markdown table and skips its heading", () => {
    const { legs, problems } = parseBulk(`
      | Date | Route | Mode |
      |------|-------|------|
      | 2026-08-06 | Tokyo -> Kyoto | train |
    `)
    expect(problems).toEqual([])
    expect(legs).toHaveLength(1)
  })

  it("keeps coordinates written after a place", () => {
    const { legs } = parseBulk("Lake Tahoe @ 39.0968, -120.0324 -> San Francisco | car")
    expect(legs[0].from.place).toEqual({ name: "Lake Tahoe", lat: 39.0968, lng: -120.0324 })
  })

  it("reads JSON with plain names or full places", () => {
    const { legs } = parseBulk(JSON.stringify([{ date: "2026-03-06", from: "San Francisco", to: TYO, mode: "flight" }]))
    expect(legs[0].mode).toBe("plane")
    expect(legs[0].to.place).toEqual(TYO)
    expect(legs[0].from.place).toBeUndefined()
  })

  it("reports a line it cannot read and carries on", () => {
    const { legs, problems } = parseBulk("2026-03-06 | somewhere nice\nRome -> Athens")
    expect(legs).toHaveLength(1)
    expect(problems[0].source).toBe("2026-03-06 | somewhere nice")
  })

  it("looks each place up once and reports the ones it cannot find", async () => {
    const asked: string[] = []
    const lookup = async (query: string) => {
      asked.push(query)
      return query === "Atlantis" ? null : { name: query, lat: 1, lng: 2 }
    }
    const { legs } = parseBulk("Rome -> Athens\nAthens -> Rome\nRome -> Atlantis")
    const result = await resolveLegs(legs, new AbortController().signal, lookup)
    expect(asked).toEqual(["Rome", "Athens", "Atlantis"])
    expect(result.trips).toHaveLength(2)
    expect(result.problems[0].reason).toContain("Atlantis")
  })
})

describe("agent prompt", () => {
  const prompt = readFileSync("docs/agent-prompt.md", "utf8")

  it("names every mode the app accepts", () => {
    for (const mode of MODES) expect(prompt).toContain(`\`${mode}\``)
  })

  it("gives an example the app reads without a problem", () => {
    const example = prompt.slice(prompt.indexOf("Example:"))
    const block = example.slice(example.indexOf("```") + 3, example.indexOf("```", example.indexOf("```") + 3))
    const { legs, problems } = parseBulk(block)
    expect(problems).toEqual([])
    expect(legs).toHaveLength(11)
    expect(legs.every((leg) => leg.date)).toBe(true)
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
    expect(parseBulk("2026-02-31 | Rome -> Athens").legs[0].date).toBeUndefined()
  })

  it("marks a JSON paste so what is left can be written back as JSON", () => {
    expect(parseBulk('[{"from":"Rome","to":"Athens"}]').format).toBe("json")
    expect(parseBulk("Rome -> Athens").format).toBe("lines")
  })
})
