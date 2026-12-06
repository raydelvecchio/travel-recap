import type { Place } from "./types"

export type Vec3 = [number, number, number]

export type Camera = {
  lat: number
  lng: number
}

export type Projected = {
  x: number
  y: number
  depth: number
  visible: boolean
}

export const EARTH_RADIUS_KM = 6371.0088
export const KM_PER_MILE = 1.609344

const RAD = Math.PI / 180

export function toVec(lat: number, lng: number): Vec3 {
  const phi = lat * RAD
  const lambda = lng * RAD
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)]
}

export function toLatLng([x, y, z]: Vec3): { lat: number; lng: number } {
  return { lat: Math.asin(Math.max(-1, Math.min(1, z))) / RAD, lng: Math.atan2(y, x) / RAD }
}

function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function angleBetween(a: Vec3, b: Vec3) {
  return Math.acos(Math.max(-1, Math.min(1, dot(a, b))))
}

export function distanceKm(from: Place, to: Place) {
  return angleBetween(toVec(from.lat, from.lng), toVec(to.lat, to.lng)) * EARTH_RADIUS_KM
}

/// The point a fraction of the way along the great circle from a to b.
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const omega = angleBetween(a, b)
  if (omega < 1e-9) return a
  // Antipodal points have no single shortest path, so the route is nudged over the pole.
  if (Math.PI - omega < 1e-6) {
    const mid: Vec3 = Math.abs(a[2]) > 0.99 ? [1, 0, 0] : [0, 0, 1]
    return t < 0.5 ? slerp(a, mid, t * 2) : slerp(mid, b, (t - 0.5) * 2)
  }
  const sin = Math.sin(omega)
  const wa = Math.sin((1 - t) * omega) / sin
  const wb = Math.sin(t * omega) / sin
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb]
}

/// Orthographic projection onto a unit disc facing the camera. `lift` raises the point above the surface, as a
/// fraction of the globe's radius. A lifted point stays visible past the horizon while it clears the globe's edge.
export function project(v: Vec3, camera: Camera, lift = 0): Projected {
  const phi0 = camera.lat * RAD
  const lambda0 = camera.lng * RAD
  const cx = Math.cos(phi0) * Math.cos(lambda0)
  const cy = Math.cos(phi0) * Math.sin(lambda0)
  const cz = Math.sin(phi0)
  const depth = v[0] * cx + v[1] * cy + v[2] * cz
  const east = -v[0] * Math.sin(lambda0) + v[1] * Math.cos(lambda0)
  const north =
    -v[0] * Math.sin(phi0) * Math.cos(lambda0) - v[1] * Math.sin(phi0) * Math.sin(lambda0) + v[2] * Math.cos(phi0)
  const scale = 1 + lift
  const x = east * scale
  const y = -north * scale
  return { x, y, depth, visible: depth >= 0 || x * x + y * y > 1 }
}

export function shortestLngDelta(from: number, to: number) {
  return ((((to - from) % 360) + 540) % 360) - 180
}

export function formatDistance(km: number, unit: "mi" | "km") {
  const value = unit === "mi" ? km / KM_PER_MILE : km
  return `${Math.round(value).toLocaleString("en-US")} ${unit}`
}
