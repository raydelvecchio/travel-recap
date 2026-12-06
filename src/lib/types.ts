export const MODES = ["plane", "train", "car", "boat", "bus", "bike", "walk"] as const

export type Mode = (typeof MODES)[number]

export type Place = {
  name: string
  lat: number
  lng: number
}

export type Trip = {
  id: string
  from: Place
  to: Place
  mode: Mode
  date?: string
}

export type TripFile = {
  version: 1
  trips: Trip[]
}

export type DistanceUnit = "mi" | "km"
