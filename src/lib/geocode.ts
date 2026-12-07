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
}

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

async function fetchRows(name: string, count: number, signal: AbortSignal): Promise<GeocodeRow[]> {
  const url = `${SEARCH_URL}?name=${encodeURIComponent(name.trim())}&count=${count}&language=en&format=json`
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error("Place search is unavailable")
  const body = (await response.json()) as { results?: GeocodeRow[] }
  return body.results ?? []
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<PlaceMatch[]> {
  const coordinates = parseCoordinates(query)
  if (coordinates) return [coordinates]
  const rows = await fetchRows(query, 6, signal)
  return rows.map((row) => ({
    name: row.name,
    lat: row.latitude,
    lng: row.longitude,
    detail: [row.admin1, row.country].filter((part) => part && part !== row.name).join(", "),
  }))
}
