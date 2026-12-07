import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Controls, MAX_SPEED, MIN_SPEED } from "./components/Controls"
import { Globe } from "./components/Globe"
import { Hud } from "./components/Hud"
import { TripPanel } from "./components/TripPanel"
import { sampleTrips } from "./lib/sample"
import { loadTrips, loadUnit, parseTrips, saveTrips, saveUnit, serializeTrips } from "./lib/storage"
import { buildTimeline, playheadAt, sortByDate } from "./lib/timeline"
import { MODE_COLORS, type DistanceUnit, type Trip } from "./lib/types"
import { BulkImport } from "./components/BulkImport"
import { ExportVideo } from "./components/ExportVideo"

const PANEL_WIDTH = 384
const WIDE_QUERY = "(min-width: 900px)"

const wantsSample = () => new URLSearchParams(window.location.search).has("sample")
const initialTrips = () => {
  const saved = loadTrips()
  return saved.length === 0 && wantsSample() ? sampleTrips() : saved
}

export function App() {
  const [trips, setTrips] = useState<Trip[]>(initialTrips)
  const [unit, setUnit] = useState<DistanceUnit>(loadUnit)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(() => wantsSample() && trips.length > 0)
  const [speed, setSpeed] = useState(1)
  const [panelOpen, setPanelOpen] = useState(true)
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_QUERY).matches)
  const [notice, setNotice] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [videoOpen, setVideoOpen] = useState(false)

  const timeline = useMemo(() => buildTimeline(trips), [trips])
  const playhead = useMemo(() => playheadAt(timeline, time), [timeline, time])
  const track = useMemo(() => {
    if (timeline.duration === 0) return "var(--fg)"
    const stops = timeline.segments.flatMap((segment, index) => {
      const start = (segment.start / timeline.duration) * 100
      const next = timeline.segments[index + 1]
      const end = ((next ? next.start : timeline.duration) / timeline.duration) * 100
      const color = MODE_COLORS[segment.trip.mode]
      return [`${color} ${start}%`, `${color} ${end}%`]
    })
    return `linear-gradient(to right, ${stops.join(", ")})`
  }, [timeline])
  const clock = useRef({ speed, duration: timeline.duration })
  clock.current = { speed, duration: timeline.duration }

  useEffect(() => saveTrips(trips), [trips])
  useEffect(() => saveUnit(unit), [unit])

  useEffect(() => {
    const query = window.matchMedia(WIDE_QUERY)
    const onChange = () => setWide(query.matches)
    query.addEventListener("change", onChange)
    return () => query.removeEventListener("change", onChange)
  }, [])

  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      setTime((current) => {
        const next = current + dt * clock.current.speed
        if (next >= clock.current.duration) {
          setPlaying(false)
          return clock.current.duration
        }
        return next
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  const toggle = useCallback(() => {
    if (timeline.segments.length === 0) return
    setPlaying((current) => {
      if (!current) setTime((at) => (at >= timeline.duration ? 0 : at))
      return !current
    })
  }, [timeline])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ["INPUT", "TEXTAREA", "BUTTON"].includes(target.tagName)) return
      if (event.code === "Space") {
        event.preventDefault()
        toggle()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [toggle])

  const jumpToEndOf = (list: Trip[]) => {
    setPlaying(false)
    setTime(buildTimeline(list).duration)
  }

  const save = (trip: Trip) => {
    const exists = trips.some((entry) => entry.id === trip.id)
    const next = exists ? trips.map((entry) => (entry.id === trip.id ? trip : entry)) : [...trips, trip]
    setTrips(next)
    if (exists) return
    jumpToEndOf(next)
  }

  const move = (id: string, by: -1 | 1) => {
    const index = trips.findIndex((trip) => trip.id === id)
    const target = index + by
    if (index < 0 || target < 0 || target >= trips.length) return
    const next = [...trips]
    ;[next[index], next[target]] = [next[target], next[index]]
    setTrips(next)
  }

  const jump = (id: string) => {
    const segment = timeline.segments.find((entry) => entry.trip.id === id)
    if (!segment) return
    setPlaying(false)
    setTime(segment.start + segment.duration)
  }

  const importFile = async (file: File) => {
    try {
      const imported = parseTrips(await file.text())
      setTrips(imported)
      setPlaying(false)
      setTime(0)
      setNotice(null)
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "That file could not be read")
    }
  }

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([serializeTrips(trips)], { type: "application/json" }))
    const link = document.createElement("a")
    link.href = url
    link.download = "travel-recap.json"
    link.click()
    URL.revokeObjectURL(url)
  }

  const inset = panelOpen && wide ? PANEL_WIDTH : 0

  return (
    <main className="app">
      <Globe timeline={timeline} time={time} playing={playing} inset={inset} />
      <Hud
        timeline={timeline}
        playhead={playhead}
        unit={unit}
        inset={inset}
        onToggleUnit={() => setUnit(unit === "mi" ? "km" : "mi")}
      />
      {panelOpen && (
        <TripPanel
          trips={trips}
          unit={unit}
          activeId={playhead?.segment.trip.id ?? null}
          onSave={save}
          onRemove={(id) => setTrips(trips.filter((trip) => trip.id !== id))}
          onMove={move}
          onJump={jump}
          onSort={() => setTrips(sortByDate(trips))}
          onClear={() => {
            if (!window.confirm("Delete every leg? Export first if you want a copy.")) return
            setTrips([])
            setPlaying(false)
            setTime(0)
          }}
          onLoadSample={() => {
            setTrips(sampleTrips())
            setTime(0)
          }}
          onImport={importFile}
          onBulk={() => setBulkOpen(true)}
          onExport={exportFile}
        />
      )}
      {bulkOpen && (
        <BulkImport
          trips={trips}
          onClose={() => setBulkOpen(false)}
          onAdd={(added) => {
            const next = [...trips, ...added]
            setTrips(next)
            setPlaying(false)
            setTime(0)
          }}
        />
      )}
      {videoOpen && <ExportVideo timeline={timeline} speed={speed} unit={unit} onClose={() => setVideoOpen(false)} />}
      {notice && (
        <div className="notice" role="alert" data-testid="notice">
          {notice}
          <button type="button" className="text-button" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}
      <div className="dock" style={{ left: inset }}>
        <Controls
          playing={playing}
          time={time}
          duration={timeline.duration}
          speed={speed}
          panelOpen={panelOpen}
          disabled={timeline.segments.length === 0}
          track={track}
          onToggle={toggle}
          onRestart={() => {
            setTime(0)
            setPlaying(true)
          }}
          onSeek={(next) => {
            setPlaying(false)
            setTime(next)
          }}
          onSpeed={(next) => setSpeed(Math.max(MIN_SPEED, Math.min(MAX_SPEED, next)))}
          onTogglePanel={() => setPanelOpen(!panelOpen)}
          onExportVideo={() => {
            setPlaying(false)
            setVideoOpen(true)
          }}
        />
      </div>
    </main>
  )
}
