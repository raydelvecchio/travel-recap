import type { Segment, Timeline } from "./timeline"
import { MODES, type Mode, type Place } from "./types"

export type ModeCount = {
  mode: Mode
  legs: number
}

export type Stats = {
  title: string
  distanceKm: number
  timesAroundEarth: number
  places: number
  legs: number
  mostVisited: { name: string; visits: number } | null
  longestLeg: { from: string; to: string; distanceKm: number } | null
  modes: ModeCount[]
}

const EARTH_CIRCUMFERENCE_KM = 40075

function placeKey(place: Place): string {
  return `${place.lat.toFixed(2)},${place.lng.toFixed(2)}`
}

export function tripStats(timeline: Timeline): Stats {
  const names = new Map<string, string>()
  const arrivals = new Map<string, number>()
  const perMode = new Map<Mode, number>()
  const years = new Set<string>()
  let longest: Segment | null = null

  for (const segment of timeline.segments) {
    const { trip } = segment
    for (const place of [trip.from, trip.to]) {
      const key = placeKey(place)
      if (!names.has(key)) names.set(key, place.name)
    }
    const destination = placeKey(trip.to)
    arrivals.set(destination, (arrivals.get(destination) ?? 0) + 1)
    perMode.set(trip.mode, (perMode.get(trip.mode) ?? 0) + 1)
    if (trip.date) years.add(trip.date.slice(0, 4))
    if (!longest || segment.distanceKm > longest.distanceKm) longest = segment
  }

  let mostVisited: { name: string; visits: number } | null = null
  for (const [key, visits] of arrivals) {
    if (!mostVisited || visits > mostVisited.visits) mostVisited = { name: names.get(key) ?? "", visits }
  }

  const modes: ModeCount[] = MODES.filter((mode) => perMode.has(mode)).map(
    (mode) => ({ mode, legs: perMode.get(mode) ?? 0 })
  )

  return {
    title: years.size === 1 ? `${[...years][0]} in travel` : "The journey so far",
    distanceKm: timeline.distanceKm,
    timesAroundEarth: timeline.distanceKm / EARTH_CIRCUMFERENCE_KM,
    places: names.size,
    legs: timeline.segments.length,
    mostVisited,
    longestLeg: longest
      ? { from: longest.trip.from.name, to: longest.trip.to.name, distanceKm: longest.distanceKm }
      : null,
    modes,
  }
}
