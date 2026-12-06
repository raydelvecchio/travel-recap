import { feature } from "topojson-client"
import type { GeometryCollection, Topology } from "topojson-specification"
import landTopology from "world-atlas/land-110m.json"
import { toVec, type Vec3 } from "./geo"

const RASTER_WIDTH = 1440
const RASTER_HEIGHT = 720
const DOT_SPACING_DEGREES = 1.5

/// Land as an even field of dots. The coastline is painted flat once, then sampled on a grid that widens toward
/// the poles so the dots sit the same distance apart everywhere on the sphere.
export function buildLandDots(): Vec3[] {
  const topology = landTopology as unknown as Topology<{ land: GeometryCollection }>
  const land = feature(topology, topology.objects.land)
  const canvas = document.createElement("canvas")
  canvas.width = RASTER_WIDTH
  canvas.height = RASTER_HEIGHT
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) return []

  const toX = (lng: number) => ((lng + 180) / 360) * RASTER_WIDTH
  const toY = (lat: number) => ((90 - lat) / 180) * RASTER_HEIGHT
  context.fillStyle = "#fff"
  context.beginPath()
  for (const shape of land.features) {
    const geometry = shape.geometry
    const polygons =
      geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : []
    for (const polygon of polygons) {
      for (const ring of polygon) {
        ring.forEach(([lng, lat], index) => {
          if (index === 0) context.moveTo(toX(lng), toY(lat))
          else context.lineTo(toX(lng), toY(lat))
        })
        context.closePath()
      }
    }
  }
  context.fill("evenodd")

  const pixels = context.getImageData(0, 0, RASTER_WIDTH, RASTER_HEIGHT).data
  const dots: Vec3[] = []
  for (let lat = -88; lat <= 88; lat += DOT_SPACING_DEGREES) {
    const count = Math.max(1, Math.round((360 * Math.cos((lat * Math.PI) / 180)) / DOT_SPACING_DEGREES))
    for (let step = 0; step < count; step++) {
      const lng = -180 + (step + 0.5) * (360 / count)
      const x = Math.min(RASTER_WIDTH - 1, Math.floor(toX(lng)))
      const y = Math.min(RASTER_HEIGHT - 1, Math.floor(toY(lat)))
      if (pixels[(y * RASTER_WIDTH + x) * 4 + 3] > 127) dots.push(toVec(lat, lng))
    }
  }
  return dots
}
