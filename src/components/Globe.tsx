import { useEffect, useRef } from "react"
import { shortestLngDelta, type Camera, type Vec3 } from "../lib/geo"
import { buildLandDots } from "../lib/land"
import { cameraTarget, drawScene, zoomTarget, type Viewport } from "../lib/render"
import { playheadAt, type Timeline } from "../lib/timeline"

type GlobeProps = {
  timeline: Timeline
  time: number
  playing: boolean
  /// Width the side panel covers on the left, so the globe centres in what is left.
  inset: number
}

const IDLE_DEGREES_PER_SECOND = 4
const CAMERA_EASE_PER_SECOND = 3.2
const MIN_ZOOM = 0.6
const MAX_ZOOM = 6
const HOME: Camera = { lat: 24, lng: -100 }

export function Globe({ timeline, time, playing, inset }: GlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const props = useRef({ timeline, time, playing, inset })
  props.current = { timeline, time, playing, inset }
  const view = useRef({ camera: { ...HOME }, zoom: 1, held: false, dragging: false })

  // Looking around is the viewer's until the recap moves again.
  useEffect(() => {
    view.current.held = false
  }, [time, playing])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    if (!canvas || !context) return

    const dots: Vec3[] = buildLandDots()
    let frame = 0
    let last = performance.now()

    const viewport = (): Viewport => {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      const free = width - props.current.inset
      const base = Math.min(free, height - 190) / 2
      return {
        width,
        height,
        centerX: props.current.inset + free / 2,
        centerY: (height - 84) / 2 + 12,
        radius: Math.max(80, base * 0.88) * view.current.zoom,
      }
    }

    const render = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const ratio = window.devicePixelRatio || 1
      const width = Math.round(canvas.clientWidth * ratio)
      const height = Math.round(canvas.clientHeight * ratio)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0)

      const state = view.current
      const playhead = playheadAt(props.current.timeline, props.current.time)
      if (!state.held) {
        if (playhead) {
          const target = cameraTarget(playhead)
          const ease = 1 - Math.exp(-dt * CAMERA_EASE_PER_SECOND)
          state.camera.lat += (target.lat - state.camera.lat) * ease
          state.camera.lng += shortestLngDelta(state.camera.lng, target.lng) * ease
          state.zoom += (zoomTarget(playhead) - state.zoom) * ease
        } else {
          state.camera.lng += IDLE_DEGREES_PER_SECOND * dt
          state.camera.lat += (HOME.lat - state.camera.lat) * dt
          state.zoom += (1 - state.zoom) * dt * 2
        }
      }
      drawScene(context, { dots, timeline: props.current.timeline, playhead, camera: state.camera, viewport: viewport() })
      frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)

    let pointer: { x: number; y: number } | null = null
    const onDown = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY }
      view.current.held = true
      view.current.dragging = true
      canvas.setPointerCapture(event.pointerId)
    }
    const onMove = (event: PointerEvent) => {
      if (!pointer) return
      const { radius } = viewport()
      const degreesPerPixel = 180 / (Math.PI * radius)
      const state = view.current
      state.camera.lng -= (event.clientX - pointer.x) * degreesPerPixel
      state.camera.lat = Math.max(-85, Math.min(85, state.camera.lat + (event.clientY - pointer.y) * degreesPerPixel))
      pointer = { x: event.clientX, y: event.clientY }
    }
    const onUp = () => {
      pointer = null
      view.current.dragging = false
    }
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const state = view.current
      state.held = true
      state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.zoom * Math.exp(-event.deltaY * 0.0015)))
    }
    canvas.addEventListener("pointerdown", onDown)
    canvas.addEventListener("pointermove", onMove)
    canvas.addEventListener("pointerup", onUp)
    canvas.addEventListener("pointercancel", onUp)
    canvas.addEventListener("wheel", onWheel, { passive: false })

    return () => {
      cancelAnimationFrame(frame)
      canvas.removeEventListener("pointerdown", onDown)
      canvas.removeEventListener("pointermove", onMove)
      canvas.removeEventListener("pointerup", onUp)
      canvas.removeEventListener("pointercancel", onUp)
      canvas.removeEventListener("wheel", onWheel)
    }
  }, [])

  return <canvas ref={canvasRef} className="globe" data-testid="globe" aria-label="Globe showing your trips" />
}
