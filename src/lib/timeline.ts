import { distanceKm } from "./geo"
import type { Trip } from "./types"

export type Segment = {
  trip: Trip
  index: number
  start: number
  duration: number
  distanceKm: number
  distanceBeforeKm: number
}

export type Timeline = {
  segments: Segment[]
  duration: number
  distanceKm: number
}

export type Playhead = {
  segment: Segment
  /// Eased position along the leg, 0 at its origin and 1 at its destination.
  progress: number
  travelling: boolean
  distanceKm: number
}

export const LEG_PAUSE_SECONDS = 0.45
const LEG_MIN_SECONDS = 1.3
const LEG_EXTRA_SECONDS = 2.4
const HALF_EARTH_KM = 20_015

/// Longer legs take longer, but not in proportion: a hop across town and a flight across an ocean both stay watchable.
export function legSeconds(km: number) {
  return LEG_MIN_SECONDS + LEG_EXTRA_SECONDS * Math.sqrt(Math.min(1, km / HALF_EARTH_KM))
}

export function buildTimeline(trips: Trip[]): Timeline {
  const segments: Segment[] = []
  let clock = 0
  let travelled = 0
  trips.forEach((trip, index) => {
    const km = distanceKm(trip.from, trip.to)
    const duration = legSeconds(km)
    segments.push({ trip, index, start: clock, duration, distanceKm: km, distanceBeforeKm: travelled })
    clock += duration + (index < trips.length - 1 ? LEG_PAUSE_SECONDS : 0)
    travelled += km
  })
  return { segments, duration: clock, distanceKm: travelled }
}

function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

export function playheadAt(timeline: Timeline, time: number): Playhead | null {
  const { segments } = timeline
  if (segments.length === 0) return null
  const clamped = Math.max(0, Math.min(timeline.duration, time))
  let segment = segments[0]
  for (const candidate of segments) {
    if (candidate.start > clamped) break
    segment = candidate
  }
  const raw = Math.min(1, (clamped - segment.start) / segment.duration)
  const progress = easeInOut(raw)
  return {
    segment,
    progress,
    travelling: raw < 1,
    distanceKm: segment.distanceBeforeKm + segment.distanceKm * progress,
  }
}

export function sortByDate(trips: Trip[]): Trip[] {
  // Undated legs keep their place: each one travels with the dated leg before it.
  let anchor = ""
  return trips
    .map((trip, index) => {
      if (trip.date) anchor = trip.date
      return { trip, index, key: anchor }
    })
    .sort((a, b) => (a.key === b.key ? a.index - b.index : a.key < b.key ? -1 : 1))
    .map((entry) => entry.trip)
}
