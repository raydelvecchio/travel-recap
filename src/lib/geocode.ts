import type { Place } from "./types"

export type PlaceMatch = Place & {
  detail: string
}

type GeocodeRow = {
  name: string
  latitude: number
  longitude: number
  admin1?: string
  country?: string
  country_code?: string
  population?: number
  feature_code?: string
}

export type PlaceCandidate = Place & {
  region: string | null
  country: string | null
  countryCode: string | null
  population: number | null
  kind: string | null
}

export type PlaceQuery = {
  name: string
  hints: string[]
}

const US_STATES: Record<string, string> = {
  al: "Alabama",
  ak: "Alaska",
  az: "Arizona",
  ar: "Arkansas",
  ca: "California",
  co: "Colorado",
  ct: "Connecticut",
  de: "Delaware",
  fl: "Florida",
  ga: "Georgia",
  hi: "Hawaii",
  id: "Idaho",
  il: "Illinois",
  in: "Indiana",
  ia: "Iowa",
  ks: "Kansas",
  ky: "Kentucky",
  la: "Louisiana",
  me: "Maine",
  md: "Maryland",
  ma: "Massachusetts",
  mi: "Michigan",
  mn: "Minnesota",
  ms: "Mississippi",
  mo: "Missouri",
  mt: "Montana",
  ne: "Nebraska",
  nv: "Nevada",
  nh: "New Hampshire",
  nj: "New Jersey",
  nm: "New Mexico",
  ny: "New York",
  nc: "North Carolina",
  nd: "North Dakota",
  oh: "Ohio",
  ok: "Oklahoma",
  or: "Oregon",
  pa: "Pennsylvania",
  ri: "Rhode Island",
  sc: "South Carolina",
  sd: "South Dakota",
  tn: "Tennessee",
  tx: "Texas",
  ut: "Utah",
  vt: "Vermont",
  va: "Virginia",
  wa: "Washington",
  wv: "West Virginia",
  wi: "Wisconsin",
  wy: "Wyoming",
  dc: "District of Columbia",
}
const REGION_ALIASES: Record<string, string[]> = {
  uk: ["unitedkingdom", "gb"],
  gb: ["unitedkingdom"],
  england: ["unitedkingdom", "gb"],
  usa: ["unitedstates", "us"],
  us: ["unitedstates"],
  america: ["unitedstates", "us"],
  uae: ["unitedarabemirates", "ae"],
  dc: ["districtofcolumbia", "washingtondc"],
  holland: ["netherlands", "nl"],
  korea: ["southkorea", "kr"],
}
const NAME_ABBREVIATIONS: Record<string, string> = { st: "saint", ste: "sainte", ft: "fort", mt: "mount" }
const TRAILING_REGION_REGEX = /^(.+?)\s+((?:[A-Z]\.?){2,4})$/
const SETTLEMENT_KIND_REGEX = /^(PPL|PCL)/
const SEARCH_URL = "https://geocoding-api.open-meteo.com/v1/search"
const COORDINATES_REGEX = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/

export function parseCoordinates(text: string): PlaceMatch | null {
  const match = COORDINATES_REGEX.exec(text)
  if (!match) return null
  const lat = Number(match[1])
  const lng = Number(match[2])
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { name: `${lat.toFixed(2)}, ${lng.toFixed(2)}`, lat, lng, detail: "Coordinates" }
}

function fold(text: string): string {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
}

export function splitPlaceQuery(text: string): PlaceQuery {
  const cleaned = text.trim().replace(/\s+/g, " ")
  const [first, ...rest] = cleaned
    .split(",")
    .map((part: string): string => part.trim())
    .filter(Boolean)
  if (first === undefined) return { name: "", hints: [] }
  if (rest.length > 0) return { name: first, hints: rest.map(fold).filter(Boolean) }
  const trailing = TRAILING_REGION_REGEX.exec(cleaned)
  const code = trailing ? fold(trailing[2]) : ""
  if (trailing && (US_STATES[code] || REGION_ALIASES[code])) return { name: trailing[1], hints: [code] }
  return { name: cleaned, hints: [] }
}

export function placeNameKey(name: string): string {
  const words = splitPlaceQuery(name)
    .name.normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]+/gu, "")
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((word: string): string => NAME_ABBREVIATIONS[word] ?? word)
  if (words.length > 1 && words[words.length - 1] === "city") words.pop()
  return words.join("")
}

function matchesHint(candidate: PlaceCandidate, hint: string): boolean {
  const region = fold(candidate.region ?? "")
  const country = fold(candidate.country ?? "")
  const code = fold(candidate.countryCode ?? "")
  const state = US_STATES[hint]
  if (state && code === "us" && region === fold(state)) return true
  return [hint, ...(REGION_ALIASES[hint] ?? [])].some(
    (word: string): boolean =>
      region === word ||
      country === word ||
      code === word ||
      fold(candidate.name) === word ||
      (word.length >= 3 && (region.startsWith(word) || country.startsWith(word)))
  )
}

export function rankPlaces(candidates: PlaceCandidate[], hints: string[]): PlaceCandidate[] {
  const seen = new Set<string>()
  const unique = candidates.filter((candidate: PlaceCandidate): boolean => {
    const key = `${fold(candidate.name)}|${candidate.lat.toFixed(2)}|${candidate.lng.toFixed(2)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const score = (candidate: PlaceCandidate): number[] => [
    hints.length > 0 && hints.every((hint: string): boolean => matchesHint(candidate, hint)) ? 1 : 0,
    candidate.kind === null || SETTLEMENT_KIND_REGEX.test(candidate.kind) ? 1 : 0,
    candidate.population ?? 0,
  ]
  return unique
    .map((candidate: PlaceCandidate, index: number): [PlaceCandidate, number[], number] => [
      candidate,
      score(candidate),
      index,
    ])
    .sort((a: [PlaceCandidate, number[], number], b: [PlaceCandidate, number[], number]): number => {
      for (let part = 0; part < a[1].length; part++) {
        if (a[1][part] !== b[1][part]) return b[1][part] - a[1][part]
      }
      return a[2] - b[2]
    })
    .map((entry: [PlaceCandidate, number[], number]): PlaceCandidate => entry[0])
}

async function fetchCandidates(name: string, count: number, signal: AbortSignal): Promise<PlaceCandidate[]> {
  const url = `${SEARCH_URL}?name=${encodeURIComponent(name.trim())}&count=${count}&language=en&format=json`
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error("Place search is unavailable")
  const body = (await response.json()) as { results?: GeocodeRow[] }
  return (body.results ?? []).map((row) => ({
    name: row.name,
    lat: row.latitude,
    lng: row.longitude,
    region: row.admin1 ?? null,
    country: row.country ?? null,
    countryCode: row.country_code ?? null,
    population: row.population ?? null,
    kind: row.feature_code ?? null,
  }))
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<PlaceMatch[]> {
  const coordinates = parseCoordinates(query)
  if (coordinates) return [coordinates]
  const cleaned = query.trim().replace(/\s+/g, " ")
  if (cleaned.length < 2) return []
  const { name, hints } = splitPlaceQuery(cleaned)
  const searches = [fetchCandidates(cleaned, 10, signal)]
  if (hints.length > 0 && name.length >= 2) searches.push(fetchCandidates(name, 20, signal))
  const settled = await Promise.allSettled(searches)
  const found: PlaceCandidate[] = []
  const failures: unknown[] = []
  for (const result of settled) {
    if (result.status === "fulfilled") found.push(...result.value)
    else failures.push(result.reason)
  }
  signal.throwIfAborted()
  if (failures.length === settled.length) throw failures[0]
  return rankPlaces(found, hints)
    .slice(0, 6)
    .map((candidate) => ({
      name: candidate.name,
      lat: candidate.lat,
      lng: candidate.lng,
      detail: [candidate.region, candidate.country].filter((part) => part && part !== candidate.name).join(", "),
    }))
}
