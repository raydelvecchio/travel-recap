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

export const MODE_COLORS: Record<Mode, string> = {
  plane: "#4d8dff",
  train: "#ffb547",
  car: "#ff6b5e",
  boat: "#2dd4bf",
  bus: "#b78cff",
  bike: "#7ee081",
  walk: "#ff8ac4",
}
