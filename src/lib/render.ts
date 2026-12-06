import { formatDate } from "./format"
import { angleBetween, formatDistance, project, shortestLngDelta, slerp, toVec, type Camera, type Vec3 } from "./geo"
import { MODE_ICONS, PLANE_GLYPH_HEADING, strokeIcon } from "./icons"
import type { Playhead, Timeline } from "./timeline"
import { MODE_COLORS, type DistanceUnit, type Mode, type Place, type Trip } from "./types"

export type Viewport = {
  width: number
  height: number
  centerX: number
  centerY: number
  radius: number
}

export type Scene = {
  dots: Vec3[]
  timeline: Timeline
  playhead: Playhead | null
  camera: Camera
  viewport: Viewport
}

const SURFACE = "#0d0d0f"
const INK = "255, 255, 255"
const FONT = '530 13px "Inter Variable", Inter, system-ui, sans-serif'
const DOT_ALPHA_STEPS = 5
const BADGE_RADIUS = 13
const MAX_PLANE_LIFT = 0.22
const LABEL_CLEARANCE = 70
const LABEL_NUDGE = 26
const FULL_GLOBE_LEG_KM = 3000
const CLOSEST_LEG_KM = 150
const CLOSEST_ZOOM = 1.9

const LINE_DASH: Record<Mode, number[]> = {
  plane: [],
  train: [],
  car: [],
  bus: [],
  boat: [2, 5],
  bike: [1, 4],
  walk: [1, 4],
}

function peakLift(mode: Mode, angle: number) {
  return mode === "plane" ? Math.min(MAX_PLANE_LIFT, 0.03 + angle * 0.11) : 0
}

function legPoint(trip: Trip, progress: number) {
  const from = toVec(trip.from.lat, trip.from.lng)
  const to = toVec(trip.to.lat, trip.to.lng)
  const lift = peakLift(trip.mode, angleBetween(from, to)) * Math.sin(Math.PI * progress)
  return { vector: slerp(from, to, progress), lift }
}

function toScreen(vector: Vec3, lift: number, scene: Scene) {
  const { centerX, centerY, radius } = scene.viewport
  const point = project(vector, scene.camera, lift)
  return { x: centerX + point.x * radius, y: centerY + point.y * radius, visible: point.visible, depth: point.depth }
}

function drawSphere(context: CanvasRenderingContext2D, { centerX, centerY, radius }: Viewport) {
  const glow = context.createRadialGradient(centerX, centerY, radius * 0.96, centerX, centerY, radius * 1.22)
  glow.addColorStop(0, `rgba(${INK}, 0.07)`)
  glow.addColorStop(1, `rgba(${INK}, 0)`)
  context.fillStyle = glow
  context.beginPath()
  context.arc(centerX, centerY, radius * 1.22, 0, Math.PI * 2)
  context.fill()

  context.fillStyle = SURFACE
  context.beginPath()
  context.arc(centerX, centerY, radius, 0, Math.PI * 2)
  context.fill()
  context.strokeStyle = `rgba(${INK}, 0.12)`
  context.lineWidth = 1
  context.stroke()
}

function drawLand(context: CanvasRenderingContext2D, scene: Scene) {
  const { centerX, centerY, radius } = scene.viewport
  const size = Math.max(0.6, radius * 0.0052)
  const buckets: Path2D[] = Array.from({ length: DOT_ALPHA_STEPS }, () => new Path2D())
  for (const dot of scene.dots) {
    const point = project(dot, scene.camera)
    if (point.depth <= 0.02) continue
    const bucket = buckets[Math.min(DOT_ALPHA_STEPS - 1, Math.floor(point.depth * DOT_ALPHA_STEPS))]
    const x = centerX + point.x * radius
    const y = centerY + point.y * radius
    bucket.moveTo(x + size, y)
    bucket.arc(x, y, size, 0, Math.PI * 2)
  }
  buckets.forEach((bucket, index) => {
    context.fillStyle = `rgba(${INK}, ${0.1 + 0.26 * ((index + 1) / DOT_ALPHA_STEPS)})`
    context.fill(bucket)
  })
}

function drawLeg(context: CanvasRenderingContext2D, scene: Scene, trip: Trip, upTo: number, current: boolean) {
  if (upTo <= 0) return
  const angle = angleBetween(toVec(trip.from.lat, trip.from.lng), toVec(trip.to.lat, trip.to.lng))
  const steps = Math.max(2, Math.min(160, Math.ceil((angle / Math.PI) * 160)))
  context.beginPath()
  let drawing = false
  for (let step = 0; step <= steps; step++) {
    const progress = Math.min(upTo, step / steps)
    const { vector, lift } = legPoint(trip, progress)
    const point = toScreen(vector, lift, scene)
    if (!point.visible) {
      drawing = false
    } else if (drawing) {
      context.lineTo(point.x, point.y)
    } else {
      context.moveTo(point.x, point.y)
      drawing = true
    }
    if (step / steps >= upTo) break
  }
  context.setLineDash(LINE_DASH[trip.mode])
  context.lineCap = "round"
  context.lineJoin = "round"
  context.lineWidth = current ? 2.25 : 1.6
  context.strokeStyle = MODE_COLORS[trip.mode]
  context.globalAlpha = current ? 1 : 0.85
  if (current) {
    context.shadowColor = MODE_COLORS[trip.mode]
    context.shadowBlur = 10
  }
  context.stroke()
  context.shadowBlur = 0
  context.globalAlpha = 1
  context.setLineDash([])
}

function drawStop(context: CanvasRenderingContext2D, scene: Scene, place: Place, active: boolean) {
  const point = toScreen(toVec(place.lat, place.lng), 0, scene)
  if (!point.visible) return
  context.fillStyle = `rgba(${INK}, ${active ? 1 : 0.75})`
  context.beginPath()
  context.arc(point.x, point.y, active ? 3 : 2.25, 0, Math.PI * 2)
  context.fill()
  if (!active) return
  context.strokeStyle = `rgba(${INK}, 0.35)`
  context.lineWidth = 1
  context.beginPath()
  context.arc(point.x, point.y, 7, 0, Math.PI * 2)
  context.stroke()
}

function drawLabel(
  context: CanvasRenderingContext2D,
  scene: Scene,
  place: Place,
  avoid: { x: number; y: number },
  nudge: number
) {
  const point = toScreen(toVec(place.lat, place.lng), 0, scene)
  if (!point.visible) return
  const { centerX } = scene.viewport
  const onRight = point.x >= centerX
  const overlapped = Math.hypot(avoid.x - point.x, avoid.y - point.y) < 40
  context.font = FONT
  context.textBaseline = "middle"
  context.textAlign = onRight ? "left" : "right"
  const x = point.x + (onRight ? 14 : -14)
  const y = point.y + (nudge !== 0 ? nudge : overlapped ? 26 : 0)
  context.lineWidth = 4
  context.strokeStyle = "rgba(10, 10, 11, 0.85)"
  context.strokeText(place.name, x, y)
  context.fillStyle = `rgb(${INK})`
  context.fillText(place.name, x, y)
}

function drawTraveller(context: CanvasRenderingContext2D, scene: Scene, playhead: Playhead) {
  const { trip } = playhead.segment
  const here = legPoint(trip, playhead.progress)
  const point = toScreen(here.vector, here.lift, scene)
  if (!point.visible) return point

  let turn = 0
  if (trip.mode === "plane") {
    const ahead = legPoint(trip, Math.min(1, playhead.progress + 0.01))
    const behind = legPoint(trip, Math.max(0, playhead.progress - 0.01))
    const a = toScreen(behind.vector, behind.lift, scene)
    const b = toScreen(ahead.vector, ahead.lift, scene)
    turn = Math.atan2(b.x - a.x, -(b.y - a.y)) - PLANE_GLYPH_HEADING
  }

  context.save()
  context.translate(point.x, point.y)
  context.shadowColor = "rgba(0, 0, 0, 0.6)"
  context.shadowBlur = 12
  context.fillStyle = MODE_COLORS[trip.mode]
  context.beginPath()
  context.arc(0, 0, BADGE_RADIUS, 0, Math.PI * 2)
  context.fill()
  context.shadowColor = MODE_COLORS[trip.mode]
  context.shadowBlur = 18
  context.fill()
  context.shadowBlur = 0
  context.rotate(turn)
  context.scale(0.64, 0.64)
  context.strokeStyle = "#0a0a0b"
  context.lineWidth = 2
  context.lineCap = "round"
  context.lineJoin = "round"
  strokeIcon(context, MODE_ICONS[trip.mode])
  context.restore()
  return point
}

export type View = {
  camera: Camera
  zoom: number
}

const CAMERA_EASE_PER_SECOND = 3.2

export function followTraveller(view: View, playhead: Playhead, dt: number) {
  const target = cameraTarget(playhead)
  const ease = dt === Infinity ? 1 : 1 - Math.exp(-dt * CAMERA_EASE_PER_SECOND)
  view.camera.lat += (target.lat - view.camera.lat) * ease
  view.camera.lng += shortestLngDelta(view.camera.lng, target.lng) * ease
  view.zoom += (zoomTarget(playhead) - view.zoom) * ease
}

export function drawBackdrop(context: CanvasRenderingContext2D, viewport: Viewport) {
  context.fillStyle = "#0a0a0b"
  context.fillRect(0, 0, viewport.width, viewport.height)
}

export function drawHud(
  context: CanvasRenderingContext2D,
  viewport: Viewport,
  timeline: Timeline,
  playhead: Playhead,
  unit: DistanceUnit,
  top = 0
) {
  const { trip, index } = playhead.segment
  const x = viewport.width / 2
  const shadeBottom = top + 200
  const shade = context.createLinearGradient(0, 0, 0, shadeBottom)
  shade.addColorStop(0, "rgba(10, 10, 11, 1)")
  shade.addColorStop((top + 112) / shadeBottom, "rgba(10, 10, 11, 0.94)")
  shade.addColorStop(1, "rgba(10, 10, 11, 0)")
  context.fillStyle = shade
  context.fillRect(0, 0, viewport.width, shadeBottom)

  const caption = trip.date ? formatDate(trip.date) : `Leg ${index + 1} of ${timeline.segments.length}`
  context.textBaseline = "middle"
  context.font = '400 13px "Inter Variable", Inter, system-ui, sans-serif'
  const captionWidth = context.measureText(caption).width
  context.save()
  context.translate(x - captionWidth / 2 - 10, top + 38)
  context.scale(14 / 24, 14 / 24)
  context.strokeStyle = MODE_COLORS[trip.mode]
  context.lineWidth = 2
  context.lineCap = "round"
  context.lineJoin = "round"
  strokeIcon(context, MODE_ICONS[trip.mode])
  context.restore()
  context.textAlign = "center"
  context.fillStyle = "#a1a1a8"
  context.fillText(caption, x + 10, top + 38)
  context.fillText(formatDistance(playhead.distanceKm, unit), x, top + 96)
  context.font = '530 21.6px "Inter Variable", Inter, system-ui, sans-serif'
  context.fillStyle = "#fff"
  context.fillText(`${trip.from.name} to ${trip.to.name}`, x, top + 66)
}

export function drawScene(context: CanvasRenderingContext2D, scene: Scene, opaque = false) {
  const { viewport, timeline, playhead } = scene
  if (opaque) drawBackdrop(context, viewport)
  else context.clearRect(0, 0, viewport.width, viewport.height)
  drawSphere(context, viewport)
  drawLand(context, scene)
  if (!playhead) return

  const currentIndex = playhead.segment.index
  for (const segment of timeline.segments) {
    if (segment.index < currentIndex) drawLeg(context, scene, segment.trip, 1, false)
  }
  drawLeg(context, scene, playhead.segment.trip, playhead.progress, true)

  const seen = new Set<string>()
  const { from, to } = playhead.segment.trip
  for (const segment of timeline.segments) {
    if (segment.index > currentIndex) break
    const stops = segment.index < currentIndex ? [segment.trip.from, segment.trip.to] : [segment.trip.from]
    for (const place of stops) {
      const key = `${place.lat},${place.lng}`
      if (seen.has(key)) continue
      seen.add(key)
      drawStop(context, scene, place, false)
    }
  }
  drawStop(context, scene, from, true)
  if (playhead.progress >= 1) drawStop(context, scene, to, true)

  const traveller = drawTraveller(context, scene, playhead)
  const a = toScreen(toVec(from.lat, from.lng), 0, scene)
  const b = toScreen(toVec(to.lat, to.lng), 0, scene)
  const crowded = Math.hypot(a.x - b.x, a.y - b.y) < LABEL_CLEARANCE
  const fromNudge = crowded ? (a.y <= b.y ? -LABEL_NUDGE : LABEL_NUDGE) : 0
  drawLabel(context, scene, from, traveller, fromNudge)
  drawLabel(context, scene, to, traveller, -fromNudge)
}

export function cameraTarget(playhead: Playhead): Camera {
  const { trip } = playhead.segment
  const from = toVec(trip.from.lat, trip.from.lng)
  const to = toVec(trip.to.lat, trip.to.lng)
  const [x, y, z] = slerp(from, to, playhead.progress)
  return { lat: (Math.asin(z) * 180) / Math.PI, lng: (Math.atan2(y, x) * 180) / Math.PI }
}

export function zoomTarget(playhead: Playhead) {
  const km = playhead.segment.distanceKm
  if (km >= FULL_GLOBE_LEG_KM) return 1
  if (km <= CLOSEST_LEG_KM) return CLOSEST_ZOOM
  const t = Math.log(km / CLOSEST_LEG_KM) / Math.log(FULL_GLOBE_LEG_KM / CLOSEST_LEG_KM)
  return CLOSEST_ZOOM - (CLOSEST_ZOOM - 1) * t
}
