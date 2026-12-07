import { ArrayBufferTarget, Muxer } from "mp4-muxer"
import { landDots } from "./land"
import { drawHud, drawScene, drawStats, drawWatermark, followTraveller, type View, type Viewport } from "./render"
import { tripStats } from "./stats"
import { playheadAt, type Timeline } from "./timeline"
import type { DistanceUnit } from "./types"

export type VideoShape = "landscape" | "portrait" | "square"

export type VideoOptions = {
  shape: VideoShape
  speed: number
  unit: DistanceUnit
}

type VideoSize = {
  width: number
  height: number
  label: string
  logicalShortSide: number
  safeTop: number
  safeBottom: number
}

export const VIDEO_SIZES: Record<VideoShape, VideoSize> = {
  landscape: { width: 1920, height: 1080, label: "Landscape", logicalShortSide: 760, safeTop: 0.05, safeBottom: 0.04 },
  portrait: { width: 1080, height: 1920, label: "Portrait", logicalShortSide: 560, safeTop: 0.14, safeBottom: 0.2 },
  square: { width: 1080, height: 1080, label: "Square", logicalShortSide: 620, safeTop: 0.07, safeBottom: 0.05 },
}

export const VIDEO_FPS = 60
const BITS_PER_PIXEL = 0.07
const LEAD_IN_SECONDS = 0.6
const HOLD_SECONDS = 1
const STATS_FADE_SECONDS = 0.7
const STATS_SECONDS = 3.6
const SPIN_SECONDS = 4.2
const SPIN_SETTLE_SECONDS = 0.6
const SPIN_RESTING_LATITUDE = 22
const HUD_HEIGHT = 120
const KEYFRAME_EVERY_SECONDS = 2
const MAX_QUEUED_FRAMES = 12
const SHORTEST_CLOSING_SECONDS = 1.5
const PROGRESS_EVERY_MS = 120
const ACCELERATIONS: HardwareAcceleration[] = ["prefer-hardware", "no-preference"]

const CODECS: { muxer: "avc" | "vp9"; encoder: string }[] = [
  { muxer: "avc", encoder: "avc1.64002a" },
  { muxer: "avc", encoder: "avc1.640032" },
  { muxer: "avc", encoder: "avc1.640033" },
  { muxer: "vp9", encoder: "vp09.00.41.08" },
]

export function videoPlan(timeline: Timeline, speed: number) {
  const leadIn = LEAD_IN_SECONDS / speed
  const spinFrom = leadIn + (timeline.duration + HOLD_SECONDS) / speed
  const closingSpeed = Math.min(Math.max(1, speed / 2), (STATS_FADE_SECONDS + STATS_SECONDS) / SHORTEST_CLOSING_SECONDS)
  const spinSeconds = SPIN_SECONDS / closingSpeed
  const statsFade = STATS_FADE_SECONDS / closingSpeed
  const statsFrom = spinFrom + spinSeconds - statsFade
  return {
    leadIn,
    spinFrom,
    spinSeconds,
    settleSeconds: SPIN_SETTLE_SECONDS / closingSpeed,
    statsFrom,
    statsFade,
    total: statsFrom + statsFade + STATS_SECONDS / closingSpeed,
  }
}

function smooth(t: number) {
  const clamped = Math.max(0, Math.min(1, t))
  return clamped * clamped * clamped * (clamped * (clamped * 6 - 15) + 10)
}

export function videoSeconds(timeline: Timeline, speed: number) {
  return videoPlan(timeline, speed).total
}

export function canExportVideo() {
  return typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined"
}

async function pickCodec(width: number, height: number, fps: number, bitrate: number) {
  for (const hardwareAcceleration of ACCELERATIONS) {
    for (const codec of CODECS) {
      const config = { codec: codec.encoder, width, height, framerate: fps, bitrate, hardwareAcceleration }
      const { supported } = await VideoEncoder.isConfigSupported(config)
      if (supported) return { ...codec, config }
    }
  }
  throw new Error("This browser cannot encode this video. Try Chrome on a recent computer")
}

function createYield() {
  const channel = new MessageChannel()
  const waiting: (() => void)[] = []
  channel.port1.onmessage = () => waiting.shift()?.()
  return () =>
    new Promise<void>((resolve) => {
      waiting.push(resolve)
      channel.port2.postMessage(null)
    })
}

function encoderDrained(encoder: VideoEncoder) {
  return new Promise<void>((resolve) => {
    encoder.addEventListener("dequeue", () => resolve(), { once: true })
  })
}

export async function exportVideo(
  timeline: Timeline,
  options: VideoOptions,
  onProgress: (fraction: number) => void,
  signal: AbortSignal
): Promise<Blob> {
  if (!canExportVideo()) throw new Error("This browser cannot export video. Try Chrome, Edge or Safari")
  const { width, height, logicalShortSide, safeTop, safeBottom } = VIDEO_SIZES[options.shape]
  const { speed } = options
  const fps = VIDEO_FPS
  const bitrate = Math.round(width * height * fps * BITS_PER_PIXEL)
  const codec = await pickCodec(width, height, fps, bitrate)

  await document.fonts.load('530 21.6px "Inter Variable"')
  await document.fonts.load('400 13px "Inter Variable"')

  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("Could not start drawing the video")

  const scale = Math.min(width, height) / logicalShortSide
  const logicalWidth = width / scale
  const logicalHeight = height / scale
  const hudTop = logicalHeight * safeTop
  const globeTop = hudTop + HUD_HEIGHT
  const globeBottom = logicalHeight * (1 - safeBottom)
  const baseRadius = (Math.min(logicalWidth, globeBottom - globeTop) / 2) * 0.9
  const safeBottomY = logicalHeight * (1 - safeBottom)
  const dots = landDots()
  const stats = tripStats(timeline)
  const plan = videoPlan(timeline, speed)

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: codec.muxer, width, height, frameRate: fps },
    fastStart: "in-memory",
  })
  let failure: Error | null = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (cause) => {
      failure = cause
    },
  })
  encoder.configure(codec.config)

  const first = playheadAt(timeline, 0)
  if (!first) throw new Error("Add a leg before exporting")
  const view: View = { camera: { lat: 0, lng: 0 }, zoom: 1 }
  followTraveller(view, first, Infinity)

  const totalFrames = Math.ceil(plan.total * fps)
  const keyframeEvery = fps * KEYFRAME_EVERY_SECONDS
  const frameMicros = 1_000_000 / fps
  const yieldToBrowser = createYield()
  const resting: View = { camera: { lat: 0, lng: 0 }, zoom: 1 }
  let spinning = false
  let reportedAt = 0

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      if (signal.aborted) throw new DOMException("Export cancelled", "AbortError")
      if (failure) throw failure

      const seconds = frame / fps
      const time = Math.min(timeline.duration, Math.max(0, seconds - plan.leadIn) * speed)
      const playhead = playheadAt(timeline, time)
      if (!playhead) break
      const spin = (seconds - plan.spinFrom) / plan.spinSeconds
      if (spin < 0) {
        followTraveller(view, playhead, speed / fps)
      } else {
        if (!spinning) {
          spinning = true
          resting.camera = { ...view.camera }
          resting.zoom = view.zoom
        }
        const turned = smooth(spin)
        const pulledBack = smooth(spin * 2)
        const restingLat = Math.max(-SPIN_RESTING_LATITUDE, Math.min(SPIN_RESTING_LATITUDE, resting.camera.lat))
        view.camera.lat = resting.camera.lat + (restingLat - resting.camera.lat) * pulledBack
        view.camera.lng = resting.camera.lng - 360 * turned
        view.zoom = resting.zoom + (1 - resting.zoom) * pulledBack
      }
      const overview = Math.max(0, Math.min(1, (seconds - plan.spinFrom) / plan.settleSeconds))

      const viewport: Viewport = {
        width: logicalWidth,
        height: logicalHeight,
        centerX: logicalWidth / 2,
        centerY: (globeTop + globeBottom) / 2,
        radius: baseRadius * view.zoom,
      }
      context.setTransform(scale, 0, 0, scale, 0, 0)
      drawScene(context, { dots, timeline, playhead, camera: view.camera, viewport, overview }, true)
      const statsAlpha = Math.max(0, Math.min(1, (seconds - plan.statsFrom) / plan.statsFade))
      context.globalAlpha = 1 - Math.max(statsAlpha, overview)
      drawHud(context, viewport, timeline, playhead, options.unit, hudTop)
      context.globalAlpha = 1
      drawWatermark(context, viewport, seconds, 1 - statsAlpha, hudTop, safeBottomY)
      drawStats(context, viewport, stats, options.unit, statsAlpha, hudTop, safeBottomY)

      const videoFrame = new VideoFrame(canvas, { timestamp: Math.round(frame * frameMicros), duration: Math.round(frameMicros) })
      encoder.encode(videoFrame, { keyFrame: frame % keyframeEvery === 0 })
      videoFrame.close()

      while (encoder.encodeQueueSize > MAX_QUEUED_FRAMES && !failure) {
        await encoderDrained(encoder)
      }
      const now = performance.now()
      if (now - reportedAt > PROGRESS_EVERY_MS) {
        reportedAt = now
        onProgress(frame / totalFrames)
        await yieldToBrowser()
      }
    }
    await encoder.flush()
    if (failure) throw failure
    muxer.finalize()
    onProgress(1)
    return new Blob([muxer.target.buffer], { type: "video/mp4" })
  } finally {
    if (encoder.state !== "closed") encoder.close()
  }
}
