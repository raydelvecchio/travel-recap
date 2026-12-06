import type { Mode, Place, Trip } from "./types"

const PLACES = {
  sf: { name: "San Francisco", lat: 37.7749, lng: -122.4194 },
  tahoe: { name: "Lake Tahoe", lat: 39.0968, lng: -120.0324 },
  nyc: { name: "New York", lat: 40.7128, lng: -74.006 },
  london: { name: "London", lat: 51.5072, lng: -0.1276 },
  paris: { name: "Paris", lat: 48.8566, lng: 2.3522 },
  rome: { name: "Rome", lat: 41.9028, lng: 12.4964 },
  athens: { name: "Athens", lat: 37.9838, lng: 23.7275 },
  santorini: { name: "Santorini", lat: 36.3932, lng: 25.4615 },
  tokyo: { name: "Tokyo", lat: 35.6895, lng: 139.6917 },
  kyoto: { name: "Kyoto", lat: 35.0116, lng: 135.7681 },
  seoul: { name: "Seoul", lat: 37.5665, lng: 126.978 },
  sydney: { name: "Sydney", lat: -33.8688, lng: 151.2093 },
} satisfies Record<string, Place>

const LEGS: [keyof typeof PLACES, keyof typeof PLACES, Mode, string][] = [
  ["sf", "tahoe", "car", "2026-01-17"],
  ["tahoe", "sf", "car", "2026-01-19"],
  ["sf", "nyc", "plane", "2026-03-06"],
  ["nyc", "london", "plane", "2026-03-10"],
  ["london", "paris", "train", "2026-03-14"],
  ["paris", "rome", "plane", "2026-03-18"],
  ["rome", "athens", "plane", "2026-03-22"],
  ["athens", "santorini", "boat", "2026-03-24"],
  ["santorini", "athens", "boat", "2026-03-28"],
  ["athens", "sf", "plane", "2026-03-29"],
  ["sf", "tokyo", "plane", "2026-08-02"],
  ["tokyo", "kyoto", "train", "2026-08-06"],
  ["kyoto", "seoul", "plane", "2026-08-10"],
  ["seoul", "sydney", "plane", "2026-08-14"],
  ["sydney", "sf", "plane", "2026-08-22"],
]

export function sampleTrips(): Trip[] {
  return LEGS.map(([from, to, mode, date], index) => ({
    id: `sample-${index}`,
    from: PLACES[from],
    to: PLACES[to],
    mode,
    date,
  }))
}
