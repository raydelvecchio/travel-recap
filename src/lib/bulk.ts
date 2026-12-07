import { isCalendarDate } from "./format"
import { distanceKm } from "./geo"
import { placeNameKey } from "./geocode"
import { newId } from "./storage"
import { type Mode, type Place, type Trip } from "./types"

// For agents importing travel data:
//
// Bulk Add takes one JSON document with two parts.
//   { "places": { "SFO": { "name": "San Francisco", "lat": 37.7749, "lng": -122.4194 } },
//     "legs": [ { "date": "2026-03-06", "from": "SFO", "to": "NYC", "mode": "plane" } ] }
// places lists every city once under a short code (its IATA code, or one you make up) with the
// coordinates of the city centre. legs point at places by code, oldest first. The app never looks
// a city up by name: your coordinates are where it goes, so check the signs (west and south are
// negative) and that you have the right city of that name.
//
// mode is required: plane, train, car, boat, bus, bike or walk. date is the departure day as
// YYYY-MM-DD and may be left out. Include return journeys. If anything is wrong the whole
// document is rejected with a list of problems, and legs already in the app are skipped, so
// always resend the full document. The full spec is docs/import-format.md.

export type BulkResult = {
  trips: Trip[]
  skipped: number
  problems: string[]
}

const MODE_WORDS: Record<string, Mode> = {
  plane: "plane",
  flight: "plane",
  fly: "plane",
  flew: "plane",
  air: "plane",
  airplane: "plane",
  train: "train",
  rail: "train",
  subway: "train",
  metro: "train",
  car: "car",
  drive: "car",
  drove: "car",
  taxi: "car",
  rideshare: "car",
  uber: "car",
  lyft: "car",
  boat: "boat",
  ferry: "boat",
  ship: "boat",
  cruise: "boat",
  sail: "boat",
  bus: "bus",
  coach: "bus",
  shuttle: "bus",
  bike: "bike",
  bicycle: "bike",
  cycle: "bike",
  walk: "walk",
  hike: "walk",
  foot: "walk",
}

const ISO_DATE_REGEX = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T ])/
const LATITUDE_KEYS = ["lat", "latitude"]
const LONGITUDE_KEYS = ["lng", "lon", "long", "longitude"]
const NAME_KEYS = ["name", "city"]
const SAME_PLACE_KM = 60
const MAX_PROBLEMS = 25

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function firstOf(row: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) return row[key]
  }
  return undefined
}

function readNumber(value: unknown): number | null {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value
  return typeof number === "number" && Number.isFinite(number) ? number : null
}

function readPlace(value: unknown, where: string, problems: string[]): Place | null {
  if (!isRecord(value)) {
    problems.push(`${where} must be an object with name, lat and lng`)
    return null
  }
  const name = firstOf(value, NAME_KEYS)
  const lat = readNumber(firstOf(value, LATITUDE_KEYS))
  const lng = readNumber(firstOf(value, LONGITUDE_KEYS))
  const before = problems.length
  if (typeof name !== "string" || !name.trim()) problems.push(`${where} needs a name`)
  if (lat === null || Math.abs(lat) > 90) problems.push(`${where} needs lat as a number from -90 to 90`)
  if (lng === null || Math.abs(lng) > 180) problems.push(`${where} needs lng as a number from -180 to 180`)
  if (problems.length > before || typeof name !== "string" || lat === null || lng === null) return null
  return { name: name.trim(), lat, lng }
}

function spot(place: Place): string {
  return `${place.lat.toFixed(2)},${place.lng.toFixed(2)}`
}

function legKey(trip: Trip): string {
  return [trip.date ?? "", trip.mode, spot(trip.from), spot(trip.to)].join("|")
}

function balancedEnd(text: string, start: number): number {
  let depth = 0
  let quoted = false
  for (let index = start; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (char === "\\") index++
      else if (char === '"') quoted = false
    } else if (char === '"') quoted = true
    else if (char === "{" || char === "[") depth++
    else if (char === "}" || char === "]") {
      depth--
      if (depth === 0) return index
    }
  }
  return -1
}

function extractJson(text: string): unknown {
  const start = text.search(/[{[]/)
  const end = start === -1 ? -1 : balancedEnd(text, start)
  if (end === -1) return undefined
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return undefined
  }
}

export function parseBulk(text: string, existing: Trip[]): BulkResult {
  const data = extractJson(text)
  const failed = (problem: string): BulkResult => ({ trips: [], skipped: 0, problems: [problem] })
  if (data === undefined) return failed("This is not valid JSON. Paste the whole reply from the agent")
  const rows = Array.isArray(data) ? data : isRecord(data) ? (data.legs ?? data.trips) : undefined
  if (!Array.isArray(rows)) return failed('No "legs" list found')
  if (rows.length === 0) return failed('"legs" is empty')

  const problems: string[] = []
  const known: Place[] = existing.flatMap((trip: Trip): Place[] => [trip.from, trip.to])
  const settle = (place: Place): Place => {
    const key = placeNameKey(place.name)
    const match = known.find(
      (other: Place): boolean => placeNameKey(other.name) === key && distanceKm(other, place) <= SAME_PLACE_KM
    )
    if (match) return match
    known.push(place)
    return place
  }

  const places = new Map<string, Place>()
  const table = isRecord(data) ? data.places : undefined
  if (table !== undefined && !isRecord(table)) problems.push('"places" must be an object keyed by code')
  if (isRecord(table)) {
    for (const [code, value] of Object.entries(table)) {
      const place = readPlace(value, `places.${code}`, problems)
      if (place) places.set(code.trim().toUpperCase(), settle(place))
    }
  }

  const readEnd = (value: unknown, where: string): Place | null => {
    if (typeof value === "string" && value.trim()) {
      const place = places.get(value.trim().toUpperCase())
      if (!place) problems.push(`${where} is "${value.trim()}", which is not a code in places`)
      return place ?? null
    }
    if (value === undefined || value === null || value === "") {
      problems.push(`${where} is missing`)
      return null
    }
    const place = readPlace(value, where, problems)
    return place ? settle(place) : null
  }

  const trips: Trip[] = []
  rows.forEach((row: unknown, index: number): void => {
    const where = `legs[${index}]`
    if (!isRecord(row)) {
      problems.push(`${where} must be an object`)
      return
    }
    const from = readEnd(row.from, `${where}.from`)
    const to = readEnd(row.to, `${where}.to`)
    const mode = typeof row.mode === "string" ? MODE_WORDS[row.mode.trim().toLowerCase()] : undefined
    if (!mode) problems.push(`${where}.mode must be one of plane, train, car, boat, bus, bike, walk`)
    let date: string | undefined
    if (row.date !== undefined && row.date !== null && row.date !== "") {
      const match = typeof row.date === "string" ? ISO_DATE_REGEX.exec(row.date.trim()) : null
      const day = match ? `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}` : ""
      if (isCalendarDate(day)) date = day
      else problems.push(`${where}.date must be a real day written YYYY-MM-DD, or left out`)
    }
    const still = from !== null && to !== null && from.lat === to.lat && from.lng === to.lng
    if (from && still) problems.push(`${where} starts and ends in ${from.name}`)
    if (from && to && mode && !still) trips.push({ id: newId(), from, to, mode, ...(date ? { date } : {}) })
  })

  if (problems.length > 0) {
    const shown = problems.slice(0, MAX_PROBLEMS)
    if (problems.length > MAX_PROBLEMS) shown.push(`And ${problems.length - MAX_PROBLEMS} more`)
    return { trips: [], skipped: 0, problems: shown }
  }

  const onList = new Map<string, number>()
  for (const trip of existing) onList.set(legKey(trip), (onList.get(legKey(trip)) ?? 0) + 1)
  const fresh = trips.filter((trip: Trip): boolean => {
    const left = onList.get(legKey(trip)) ?? 0
    if (left === 0) return true
    onList.set(legKey(trip), left - 1)
    return false
  })
  return { trips: fresh, skipped: trips.length - fresh.length, problems: [] }
}
