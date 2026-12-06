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
}

const SEARCH_URL = "https://geocoding-api.open-meteo.com/v1/search"
const COORDINATES_REGEX = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/

/// Typed coordinates ("37.77, -122.42") are a place of their own, for anywhere the search does not know.
export function parseCoordinates(text: string): PlaceMatch | null {
  const match = COORDINATES_REGEX.exec(text)
  if (!match) return null
  const lat = Number(match[1])
  const lng = Number(match[2])
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { name: `${lat.toFixed(2)}, ${lng.toFixed(2)}`, lat, lng, detail: "Coordinates" }
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<PlaceMatch[]> {
  const coordinates = parseCoordinates(query)
  if (coordinates) return [coordinates]
  const url = `${SEARCH_URL}?name=${encodeURIComponent(query.trim())}&count=6&language=en&format=json`
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error("Place search is unavailable")
  const body = (await response.json()) as { results?: GeocodeRow[] }
  return (body.results ?? []).map((row) => ({
    name: row.name,
    lat: row.latitude,
    lng: row.longitude,
    detail: [row.admin1, row.country].filter((part) => part && part !== row.name).join(", "),
  }))
}
