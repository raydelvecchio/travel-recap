import { isCalendarDate } from "./format"
import { lookupPlace } from "./geocode"
import { newId } from "./storage"
import { type Mode, type Place, type Trip } from "./types"

// For agents importing travel data:
//
// Preferred: plain lines, one leg per line, as `DATE | FROM -> TO | MODE`.
//   2026-03-06 | San Francisco -> New York | plane
// Lines are the easiest thing to write correctly from emails and calendar events, a bad line
// is reported on its own without losing the rest, and the app looks up coordinates itself so
// you never have to guess a latitude. Paste them into Bulk Add.
//
// Use JSON (a list of { date, from, to, mode }) only when you already hold structured data.
// from and to can be plain names, or { name, lat, lng } when you know the exact spot.
//
// Either way: city names, not airport codes. Add a region after a comma when a name is
// ambiguous ("Portland, Maine"). Pin a spot the search will not know with "Name @ lat, lng".
// Dates are the departure day as YYYY-MM-DD and are optional. Oldest leg first, one line per
// leg, return journeys included. The full spec is docs/import-format.md.

export type PlaceRef = {
  query: string
  place?: Place
}

export type ParsedLeg = {
  source: string
  from: PlaceRef
  to: PlaceRef
  mode: Mode
  date?: string
}

export type LineProblem = {
  source: string
  reason: string
}

export type ParseResult = {
  format: "lines" | "json"
  legs: ParsedLeg[]
  problems: LineProblem[]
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

const ISO_DATE_REGEX = /^(\d{4})-(\d{1,2})-(\d{1,2})$/
const US_DATE_REGEX = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
const ROUTE_SPLIT_REGEX = /\s*(?:-+>|=+>|→|➔|➝|⟶)\s*|\s+to\s+/i
const COORDINATES_REGEX = /^(.*?)\s*[@(]\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)?\s*$/

const pad = (value: string) => value.padStart(2, "0")

function readDate(text: string): string | null {
  const iso = ISO_DATE_REGEX.exec(text)
  const us = US_DATE_REGEX.exec(text)
  const parts = iso ? [iso[1], iso[2], iso[3]] : us ? [us[3], us[1], us[2]] : null
  if (!parts) return null
  const [year, month, day] = parts
  const date = `${year}-${pad(month)}-${pad(day)}`
  return isCalendarDate(date) ? date : null
}

function readPlace(value: unknown): PlaceRef | null {
  if (typeof value === "object" && value !== null) {
    const { name, lat, lng } = value as Record<string, unknown>
    if (typeof name !== "string" || !name.trim()) return null
    if (typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { query: name, place: { name: name.trim(), lat, lng } }
    }
    return { query: name.trim() }
  }
  if (typeof value !== "string" || !value.trim()) return null
  const pinned = COORDINATES_REGEX.exec(value.trim())
  if (pinned) {
    const lat = Number(pinned[2])
    const lng = Number(pinned[3])
    const name = pinned[1].trim() || `${lat.toFixed(2)}, ${lng.toFixed(2)}`
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { query: name, place: { name, lat, lng } }
  }
  return { query: value.trim() }
}

function parseLine(line: string): ParsedLeg | LineProblem | null {
  const cleaned = line.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)?\|?/, "").replace(/\|\s*$/, "").trim()
  if (!cleaned || cleaned.startsWith("#") || cleaned.startsWith("```") || /^[\s|:-]+$/.test(cleaned)) return null

  let date: string | undefined
  let mode: Mode | undefined
  let route: string | undefined
  for (const field of cleaned.split(/\s*[|\t]\s*/).filter(Boolean)) {
    const asDate = readDate(field)
    const asMode = MODE_WORDS[field.toLowerCase()]
    if (asDate && !date) date = asDate
    else if (asMode && !mode) mode = asMode
    else if (ROUTE_SPLIT_REGEX.test(field) && !route) route = field
  }
  if (!route) {
    return /date|from|mode/i.test(cleaned) && !/\d{4}/.test(cleaned) ? null : { source: line.trim(), reason: "No route found. Write it as From -> To" }
  }
  const ends = route.split(ROUTE_SPLIT_REGEX)
  const from = readPlace(ends[0])
  const to = readPlace(ends.slice(1).join(" to "))
  if (ends.length !== 2 || !from || !to) return { source: line.trim(), reason: "A leg needs exactly one From and one To" }
  return { source: line.trim(), from, to, mode: mode ?? "plane", ...(date ? { date } : {}) }
}

function parseJson(text: string): ParseResult | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  const list = Array.isArray(data) ? data : (data as { trips?: unknown } | null)?.trips
  if (!Array.isArray(list)) return null
  const result: ParseResult = { format: "json", legs: [], problems: [] }
  for (const entry of list) {
    const row = (entry ?? {}) as Record<string, unknown>
    const source = JSON.stringify(entry)
    const from = readPlace(row.from)
    const to = readPlace(row.to)
    if (!from || !to) {
      result.problems.push({ source, reason: "A leg needs a from and a to" })
      continue
    }
    const mode = typeof row.mode === "string" ? MODE_WORDS[row.mode.toLowerCase()] : undefined
    const date = typeof row.date === "string" ? readDate(row.date.slice(0, 10)) : null
    result.legs.push({ source, from, to, mode: mode ?? "plane", ...(date ? { date } : {}) })
  }
  return result
}

export function parseBulk(text: string): ParseResult {
  const trimmed = text.trim()
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const json = parseJson(trimmed)
    if (json) return json
  }
  const result: ParseResult = { format: "lines", legs: [], problems: [] }
  for (const line of text.split(/\r?\n/)) {
    const parsed = parseLine(line)
    if (!parsed) continue
    if ("reason" in parsed) result.problems.push(parsed)
    else result.legs.push(parsed)
  }
  return result
}

export type ResolveResult = {
  trips: Trip[]
  problems: LineProblem[]
}

export async function resolveLegs(
  legs: ParsedLeg[],
  signal: AbortSignal,
  lookup: (query: string, signal: AbortSignal) => Promise<Place | null> = lookupPlace
): Promise<ResolveResult> {
  const found = new Map<string, Place | null>()
  const resolve = async (ref: PlaceRef) => {
    if (ref.place) return ref.place
    const key = ref.query.toLowerCase()
    if (!found.has(key)) found.set(key, await lookup(ref.query, signal))
    return found.get(key) ?? null
  }
  const result: ResolveResult = { trips: [], problems: [] }
  for (const leg of legs) {
    const from = await resolve(leg.from)
    const to = await resolve(leg.to)
    if (!from || !to) {
      const missing = [!from ? leg.from.query : null, !to ? leg.to.query : null].filter(Boolean).join(" and ")
      result.problems.push({ source: leg.source, reason: `Could not find ${missing}. Add a country, or coordinates with @ lat, lng` })
      continue
    }
    result.trips.push({ id: newId(), from, to, mode: leg.mode, ...(leg.date ? { date: leg.date } : {}) })
  }
  return result
}
