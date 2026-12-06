import { isCalendarDate } from "./format"
import { MODES, type DistanceUnit, type Mode, type Place, type Trip, type TripFile } from "./types"

const TRIPS_KEY = "travel-recap:trips"
const UNIT_KEY = "travel-recap:unit"

function isPlace(value: unknown): value is Place {
  if (typeof value !== "object" || value === null) return false
  const place = value as Record<string, unknown>
  return (
    typeof place.name === "string" &&
    typeof place.lat === "number" &&
    typeof place.lng === "number" &&
    Math.abs(place.lat) <= 90 &&
    Math.abs(place.lng) <= 180
  )
}

export function newId() {
  return crypto.randomUUID()
}

export function parseTrips(text: string): Trip[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("That file is not valid JSON")
  }
  const list = Array.isArray(data) ? data : (data as Partial<TripFile> | null)?.trips
  if (!Array.isArray(list)) throw new Error("That file has no trips in it")
  const seen = new Set<string>()
  return list.map((entry, index) => {
    const row = entry as Record<string, unknown>
    if (!isPlace(row.from) || !isPlace(row.to)) throw new Error(`Trip ${index + 1} is missing a place or its coordinates`)
    const mode = MODES.includes(row.mode as Mode) ? (row.mode as Mode) : "plane"
    const date = typeof row.date === "string" && isCalendarDate(row.date) ? row.date : undefined
    const id = typeof row.id === "string" && row.id !== "" && !seen.has(row.id) ? row.id : newId()
    seen.add(id)
    return {
      id,
      from: { name: row.from.name, lat: row.from.lat, lng: row.from.lng },
      to: { name: row.to.name, lat: row.to.lat, lng: row.to.lng },
      mode,
      ...(date ? { date } : {}),
    }
  })
}

export function serializeTrips(trips: Trip[]) {
  const file: TripFile = { version: 1, trips }
  return JSON.stringify(file, null, 2)
}

export function loadTrips(): Trip[] {
  try {
    const stored = localStorage.getItem(TRIPS_KEY)
    return stored ? parseTrips(stored) : []
  } catch {
    return []
  }
}

export function saveTrips(trips: Trip[]) {
  localStorage.setItem(TRIPS_KEY, serializeTrips(trips))
}

export function loadUnit(): DistanceUnit {
  return localStorage.getItem(UNIT_KEY) === "km" ? "km" : "mi"
}

export function saveUnit(unit: DistanceUnit) {
  localStorage.setItem(UNIT_KEY, unit)
}
