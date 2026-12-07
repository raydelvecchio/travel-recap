import { formatDate } from "./format"
import { angleBetween, formatDistance, project, shortestLngDelta, slerp, toVec, type Camera, type Vec3 } from "./geo"
import { MODE_ICONS, PLANE_GLYPH_HEADING, strokeIcon } from "./icons"
import type { Stats } from "./stats"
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
  overview?: number
}

const SURFACE = "#0d0d0f"
const INK = "255, 255, 255"
const FAMILY = '"Inter Variable", Inter, system-ui, sans-serif'
const FONT = `530 13px ${FAMILY}`
const DOT_ALPHA_STEPS = 5
const BADGE_RADIUS = 13
const MAX_PLANE_LIFT = 0.22
const LABEL_CLEARANCE = 70
const LABEL_NUDGE = 26
const FULL_GLOBE_LEG_KM = 3000
const CLOSEST_LEG_KM = 150
const CLOSEST_ZOOM = 1.9
const ROUTE_REPEAT_WIDTH = 0.7
const ROUTE_MAX_EXTRA_WIDTH = 2.8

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

export function routeKey(trip: Trip) {
  const ends = [`${trip.from.lat},${trip.from.lng}`, `${trip.to.lat},${trip.to.lng}`].sort()
  return `${trip.mode}|${ends[0]}|${ends[1]}`
}

export function routeExtraWidth(times: number) {
  return Math.min(ROUTE_MAX_EXTRA_WIDTH, Math.max(0, times - 1) * ROUTE_REPEAT_WIDTH)
}

function drawLeg(context: CanvasRenderingContext2D, scene: Scene, trip: Trip, upTo: number, current: boolean, times: number) {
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
  context.lineWidth = (current ? 2.25 : 1.6) + routeExtraWidth(times)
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

function fitText(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (context.measureText(text).width <= maxWidth) return text
  let cut = text.length
  while (cut > 1 && context.measureText(`${text.slice(0, cut)}…`).width > maxWidth) cut--
  return `${text.slice(0, cut).trimEnd()}…`
}

export function drawStats(
  context: CanvasRenderingContext2D,
  viewport: Viewport,
  stats: Stats,
  unit: DistanceUnit,
  alpha: number,
  top: number,
  bottom: number
) {
  if (alpha <= 0) return
  const x = viewport.width / 2
  const y = (top + bottom) / 2
  const column = Math.min(viewport.width * 0.23, 170)
  const columnWidth = column * 1.8

  context.save()
  context.globalAlpha = alpha * 0.9
  context.fillStyle = "#0a0a0b"
  context.fillRect(0, 0, viewport.width, viewport.height)
  context.globalAlpha = alpha
  context.textAlign = "center"
  context.textBaseline = "middle"

  context.font = `400 13px ${FAMILY}`
  context.fillStyle = "#a1a1a8"
  context.fillText(stats.title, x, y - 150)
  context.font = `530 52px ${FAMILY}`
  context.fillStyle = "#fff"
  context.fillText(formatDistance(stats.distanceKm, unit), x, y - 104)
  context.font = `400 13px ${FAMILY}`
  context.fillStyle = "#a1a1a8"
  const laps = stats.timesAroundEarth
  context.fillText(laps >= 0.1 ? `${laps.toFixed(1)} times around the Earth` : "Total distance", x, y - 62)

  const tiles: { value: string; label: string }[] = [
    { value: String(stats.places), label: stats.places === 1 ? "City" : "Cities" },
    { value: String(stats.legs), label: stats.legs === 1 ? "Leg" : "Legs" },
  ]
  if (stats.mostVisited) {
    const { name, visits } = stats.mostVisited
    tiles.push({ value: name, label: `Most visited, ${visits} ${visits === 1 ? "time" : "times"}` })
  }
  if (stats.longestLeg) {
    const { from, to, distanceKm: km } = stats.longestLeg
    tiles.push({ value: formatDistance(km, unit), label: `Longest leg, ${from} to ${to}` })
  }
  tiles.forEach((tile, index) => {
    const tileX = x + (index % 2 === 0 ? -column : column)
    const tileY = y - 4 + Math.floor(index / 2) * 74
    context.font = `530 21.6px ${FAMILY}`
    context.fillStyle = "#fff"
    context.fillText(fitText(context, tile.value, columnWidth), tileX, tileY)
    context.font = `400 13px ${FAMILY}`
    context.fillStyle = "#a1a1a8"
    context.fillText(fitText(context, tile.label, columnWidth), tileX, tileY + 25)
  })

  const spacing = 58
  const rowY = y + 152
  let modeX = x - ((stats.modes.length - 1) * spacing) / 2
  context.font = `530 13px ${FAMILY}`
  context.lineWidth = 2
  context.lineCap = "round"
  context.lineJoin = "round"
  for (const { mode, legs } of stats.modes) {
    context.save()
    context.translate(modeX - 10, rowY)
    context.scale(16 / 24, 16 / 24)
    context.strokeStyle = MODE_COLORS[mode]
    strokeIcon(context, MODE_ICONS[mode])
    context.restore()
    context.textAlign = "left"
    context.fillStyle = "#fff"
    context.fillText(String(legs), modeX + 4, rowY + 1)
    modeX += spacing
  }
  context.restore()
  drawLogo(context, x, Math.min(y + 214, bottom - 30), STATS_LOGO_WIDTH, alpha * 0.9, 10)
}

const LOGO_SIZE = 32
const LOGO_PATH =
  "M27.6591 11.2349L22.4829 20.6794C22.305 21.0043 22.2159 21.1665 22.0991 21.2186C21.9973 21.2638 21.8805 21.2624 21.7797 21.2147C21.6642 21.1602 21.5791 20.9957 21.409 20.6667L12.7897 4.00667C12.3471 3.15115 12.1258 2.72339 11.8298 2.58736C11.5723 2.46898 11.2746 2.471 11.0187 2.59287C10.7246 2.73289 10.5093 3.16362 10.0786 4.02507L0.500375 23.1825C0.141587 23.9002 -0.037808 24.259 0.0066724 24.5505C0.0455157 24.8049 0.188428 25.0325 0.401915 25.1798C0.646394 25.3484 1.05113 25.3484 1.86061 25.3484H14.4603C15.1864 25.3484 15.5494 25.3484 15.7757 25.2132C16.0395 25.0554 16.2095 24.7807 16.2312 24.4767C16.2498 24.2159 16.0845 23.8963 15.7537 23.257L15.0945 21.9828C14.941 21.686 14.8642 21.5376 14.7509 21.4292C14.6508 21.3335 14.5303 21.2607 14.3985 21.2161C14.2493 21.1656 14.0808 21.1656 13.7437 21.1656H7.02422C6.7015 21.1656 6.54013 21.1656 6.44246 21.0984C6.35715 21.0398 6.29992 20.9489 6.28418 20.8474C6.26613 20.731 6.33716 20.5877 6.47922 20.3011L10.9586 11.2647C11.1307 10.9175 11.2167 10.744 11.3345 10.6876C11.4371 10.6386 11.5564 10.6377 11.6597 10.6852C11.7784 10.7398 11.8671 10.912 12.0445 11.2565L20.6731 28.0117C21.1061 28.8525 21.3226 29.273 21.6152 29.4098C21.8699 29.5291 22.165 29.53 22.4205 29.4126C22.7139 29.2778 22.9335 28.8589 23.3725 28.0213L31.5663 12.3863C31.8537 11.838 31.9974 11.5637 31.9999 11.3406C32.0039 10.9828 31.8016 10.6539 31.4786 10.4928C31.2772 10.3923 30.9649 10.3923 30.3403 10.3923L28.9298 10.4506C28.6161 10.4635 28.4593 10.47 28.3202 10.5204C28.1973 10.565 28.0849 10.6343 27.9903 10.724C27.8834 10.8254 27.8087 10.9619 27.6591 11.2349Z"
const WATERMARK_CYCLE_SECONDS = 7
const WATERMARK_FADE_SECONDS = 1.1
const WATERMARK_REST_SECONDS = 0.5
const WATERMARK_PEAK_ALPHA = 0.62
const WATERMARK_WIDTH = 30
const WATERMARK_MARGIN = 26
const WATERMARK_BREATH_SECONDS = 2.6
const WATERMARK_BREATH_DEPTH = 0.3
const STATS_LOGO_WIDTH = 34

function drawLogo(context: CanvasRenderingContext2D, centerX: number, centerY: number, width: number, alpha: number, glow: number) {
  if (alpha <= 0) return
  const scale = width / LOGO_SIZE
  context.save()
  context.globalAlpha = alpha
  context.translate(centerX - width / 2, centerY - width / 2)
  context.scale(scale, scale)
  context.shadowColor = "rgba(255, 255, 255, 0.85)"
  context.shadowBlur = glow
  context.fillStyle = "#fff"
  context.fill(new Path2D(LOGO_PATH))
  context.restore()
}

export function drawWatermark(
  context: CanvasRenderingContext2D,
  viewport: Viewport,
  seconds: number,
  alpha: number,
  top: number,
  bottom: number,
) {
  const cycle = Math.floor(seconds / WATERMARK_CYCLE_SECONDS)
  const within = seconds - cycle * WATERMARK_CYCLE_SECONDS
  const shown = WATERMARK_CYCLE_SECONDS - WATERMARK_REST_SECONDS
  const fade = Math.max(0, Math.min(1, within / WATERMARK_FADE_SECONDS, (shown - within) / WATERMARK_FADE_SECONDS))
  const eased = fade * fade * (3 - 2 * fade)
  const breath = 0.5 + 0.5 * Math.cos((within / WATERMARK_BREATH_SECONDS) * Math.PI * 2)
  const centerX = viewport.width - WATERMARK_MARGIN - WATERMARK_WIDTH / 2
  const centerY = cycle % 2 === 0 ? top + WATERMARK_MARGIN + WATERMARK_WIDTH / 2 : bottom - WATERMARK_MARGIN - WATERMARK_WIDTH / 2
  drawLogo(context, centerX, centerY, WATERMARK_WIDTH, alpha * eased * WATERMARK_PEAK_ALPHA * (1 - WATERMARK_BREATH_DEPTH * (1 - breath)), 7 + 5 * breath)
}

export function drawScene(context: CanvasRenderingContext2D, scene: Scene, opaque = false) {
  const { viewport, timeline, playhead } = scene
  if (opaque) drawBackdrop(context, viewport)
  else context.clearRect(0, 0, viewport.width, viewport.height)
  drawSphere(context, viewport)
  drawLand(context, scene)
  if (!playhead) return

  const currentIndex = playhead.segment.index
  const routes = new Map<string, { trip: Trip; times: number }>()
  for (const segment of timeline.segments) {
    if (segment.index >= currentIndex) break
    const key = routeKey(segment.trip)
    const route = routes.get(key)
    if (route) route.times++
    else routes.set(key, { trip: segment.trip, times: 1 })
  }
  const overview = scene.overview ?? 0
  if (overview > 0) {
    const key = routeKey(playhead.segment.trip)
    const last = routes.get(key)
    if (last) last.times++
    else routes.set(key, { trip: playhead.segment.trip, times: 1 })
  }
  for (const route of routes.values()) drawLeg(context, scene, route.trip, 1, false, route.times)
  if (overview <= 0) {
    const before = routes.get(routeKey(playhead.segment.trip))?.times ?? 0
    drawLeg(context, scene, playhead.segment.trip, playhead.progress, true, before + 1)
  }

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
  if (overview > 0) drawStop(context, scene, to, false)
  if (overview >= 1) return
  context.save()
  context.globalAlpha = 1 - overview
  drawStop(context, scene, from, true)
  if (playhead.progress >= 1) drawStop(context, scene, to, true)

  const traveller = drawTraveller(context, scene, playhead)
  const a = toScreen(toVec(from.lat, from.lng), 0, scene)
  const b = toScreen(toVec(to.lat, to.lng), 0, scene)
  const crowded = Math.hypot(a.x - b.x, a.y - b.y) < LABEL_CLEARANCE
  const fromNudge = crowded ? (a.y <= b.y ? -LABEL_NUDGE : LABEL_NUDGE) : 0
  drawLabel(context, scene, from, traveller, fromNudge)
  drawLabel(context, scene, to, traveller, -fromNudge)
  context.restore()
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
