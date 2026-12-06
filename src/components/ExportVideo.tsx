import { useEffect, useRef, useState } from "react"
import { canExportVideo, exportVideo, VIDEO_SIZES, videoSeconds, type VideoShape } from "../lib/export"
import { formatSpeed } from "../lib/format"
import type { Timeline } from "../lib/timeline"
import type { DistanceUnit } from "../lib/types"
import { MAX_SPEED, MIN_SPEED } from "./Controls"

type ExportVideoProps = {
  timeline: Timeline
  speed: number
  unit: DistanceUnit
  onClose: () => void
}

const SHAPES: VideoShape[] = ["landscape", "portrait", "square"]
const FRAME_RATES = [30, 60] as const

export function ExportVideo({ timeline, speed: initialSpeed, unit, onClose }: ExportVideoProps) {
  const [speedText, setSpeedText] = useState(String(Number(initialSpeed.toFixed(2))))
  const [shape, setShape] = useState<VideoShape>("landscape")
  const [fps, setFps] = useState<30 | 60>(30)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(canExportVideo() ? null : "This browser cannot export video. Try Chrome, Edge or Safari")
  const job = useRef<AbortController | null>(null)

  const parsed = Number(speedText)
  const speed = Number.isFinite(parsed) && parsed >= MIN_SPEED && parsed <= MAX_SPEED ? parsed : null
  const working = progress !== null

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !job.current) onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      job.current?.abort()
    }
  }, [onClose])

  const start = async () => {
    if (speed === null) return
    job.current = new AbortController()
    setError(null)
    setProgress(0)
    try {
      const blob = await exportVideo(timeline, { shape, fps, speed, unit }, setProgress, job.current.signal)
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = "travel-recap.mp4"
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      onClose()
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) {
        setError(cause instanceof Error ? cause.message : "The export failed")
      }
      setProgress(null)
    } finally {
      job.current = null
    }
  }

  return (
    <div className="scrim" onPointerDown={(event) => event.target === event.currentTarget && !working && onClose()}>
      <div className="dialog dialog-narrow" role="dialog" aria-modal="true" aria-labelledby="video-title" data-testid="video-dialog">
        <div>
          <h2 id="video-title">Export video</h2>
          <p className="dialog-copy" data-testid="video-length">
            {speed === null
              ? `Speed must be between ${MIN_SPEED} and ${MAX_SPEED}`
              : `MP4, ${VIDEO_SIZES[shape].width} × ${VIDEO_SIZES[shape].height}, about ${Math.round(videoSeconds(timeline, speed))} seconds at ${formatSpeed(speed)}`}
          </p>
        </div>
        <div className="field">
          <label htmlFor="video-speed">Speed</label>
          <input
            id="video-speed"
            data-testid="video-speed"
            className="input"
            type="number"
            inputMode="decimal"
            min={MIN_SPEED}
            max={MAX_SPEED}
            step={0.1}
            disabled={working}
            aria-invalid={speed === null || undefined}
            value={speedText}
            onChange={(event) => setSpeedText(event.target.value)}
          />
        </div>
        <div className="field">
          <span className="field-label">Shape</span>
          <div className="segments" role="radiogroup" aria-label="Shape">
            {SHAPES.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={shape === option}
                className="segment"
                data-testid={`video-shape-${option}`}
                disabled={working}
                onClick={() => setShape(option)}
              >
                {VIDEO_SIZES[option].label}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">Frames per second</span>
          <div className="segments" role="radiogroup" aria-label="Frames per second">
            {FRAME_RATES.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={fps === option}
                className="segment"
                data-testid={`video-fps-${option}`}
                disabled={working}
                onClick={() => setFps(option)}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        {working && (
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
        {error && <p className="form-error" data-testid="video-error">{error}</p>}
        <div className="dialog-actions">
          <span className="spacer" />
          <button
            type="button"
            className="button button-secondary"
            data-testid="video-cancel"
            onClick={() => (working ? job.current?.abort() : onClose())}
          >
            Cancel
          </button>
          <button
            type="button"
            className="button button-primary"
            data-testid="video-start"
            disabled={working || speed === null || !canExportVideo()}
            onClick={start}
          >
            Export MP4
          </button>
        </div>
      </div>
    </div>
  )
}
