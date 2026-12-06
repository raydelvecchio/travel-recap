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
  landscape: { width: 3840, height: 2160, label: "Landscape", logicalShortSide: 760, safeTop: 0.05, safeBottom: 0.04 },
  portrait: { width: 2160, height: 3840, label: "Portrait", logicalShortSide: 560, safeTop: 0.14, safeBottom: 0.2 },
  square: { width: 2160, height: 2160, label: "Square", logicalShortSide: 620, safeTop: 0.07, safeBottom: 0.05 },
}

export const VIDEO_FPS = 120
const BITS_PER_PIXEL = 0.04
const LEAD_IN_SECONDS = 0.6
const HOLD_SECONDS = 1
const STATS_FADE_SECONDS = 0.7
const STATS_SECONDS = 3.6
const HUD_HEIGHT = 120
const KEYFRAME_EVERY_SECONDS = 2
const MAX_QUEUED_FRAMES = 4

const CODECS: { muxer: "avc" | "vp9"; encoder: string }[] = [
  { muxer: "avc", encoder: "avc1.64003e" },
  { muxer: "avc", encoder: "avc1.64003c" },
  { muxer: "avc", encoder: "avc1.640034" },
  { muxer: "vp9", encoder: "vp09.00.61.08" },
]

export function videoSeconds(timeline: Timeline, speed: number) {
  return LEAD_IN_SECONDS + timeline.duration / speed + HOLD_SECONDS + STATS_FADE_SECONDS + STATS_SECONDS
}

export function canExportVideo() {
  return typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined"
}

async function pickCodec(width: number, height: number, fps: number, bitrate: number) {
  for (const codec of CODECS) {
    const config = { codec: codec.encoder, width, height, framerate: fps, bitrate }
    const { supported } = await VideoEncoder.isConfigSupported(config)
    if (supported) return { ...codec, config }
  }
  throw new Error("This browser cannot encode 4K video at 120 frames per second. Try Chrome on a recent computer")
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
  const context = canvas.getContext("2d")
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
  const statsFrom = LEAD_IN_SECONDS + timeline.duration / speed + HOLD_SECONDS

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

  const totalFrames = Math.ceil(videoSeconds(timeline, speed) * fps)
  const keyframeEvery = fps * KEYFRAME_EVERY_SECONDS
  const frameMicros = 1_000_000 / fps

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      if (signal.aborted) throw new DOMException("Export cancelled", "AbortError")
      if (failure) throw failure

      const seconds = frame / fps
      const time = Math.min(timeline.duration, Math.max(0, seconds - LEAD_IN_SECONDS) * speed)
      const playhead = playheadAt(timeline, time)
      if (!playhead) break
      followTraveller(view, playhead, 1 / fps)

      const viewport: Viewport = {
        width: logicalWidth,
        height: logicalHeight,
        centerX: logicalWidth / 2,
        centerY: (globeTop + globeBottom) / 2,
        radius: baseRadius * view.zoom,
      }
      context.setTransform(scale, 0, 0, scale, 0, 0)
      drawScene(context, { dots, timeline, playhead, camera: view.camera, viewport }, true)
      const statsAlpha = Math.max(0, Math.min(1, (seconds - statsFrom) / STATS_FADE_SECONDS))
      context.globalAlpha = 1 - statsAlpha
      drawHud(context, viewport, timeline, playhead, options.unit, hudTop)
      context.globalAlpha = 1
      drawWatermark(context, viewport, seconds, 1 - statsAlpha, hudTop, safeBottomY)
      drawStats(context, viewport, stats, options.unit, statsAlpha, hudTop, safeBottomY)

      const videoFrame = new VideoFrame(canvas, { timestamp: Math.round(frame * frameMicros), duration: Math.round(frameMicros) })
      encoder.encode(videoFrame, { keyFrame: frame % keyframeEvery === 0 })
      videoFrame.close()

      while (encoder.encodeQueueSize > MAX_QUEUED_FRAMES) {
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
      if (frame % 10 === 0) {
        onProgress(frame / totalFrames)
        await new Promise((resolve) => setTimeout(resolve, 0))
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
