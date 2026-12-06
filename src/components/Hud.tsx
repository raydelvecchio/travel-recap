import { formatDate } from "../lib/format"
import { formatDistance } from "../lib/geo"
import type { Playhead, Timeline } from "../lib/timeline"
import { MODE_ICONS } from "../lib/icons"
import { MODE_COLORS, type DistanceUnit } from "../lib/types"
import { Icon } from "./Icon"

type HudProps = {
  timeline: Timeline
  playhead: Playhead | null
  unit: DistanceUnit
  inset: number
  onToggleUnit: () => void
}

export function Hud({ timeline, playhead, unit, inset, onToggleUnit }: HudProps) {
  if (!playhead) return null
  const { trip, index } = playhead.segment
  return (
    <div className="hud" style={{ left: inset }} data-testid="hud">
      <p className="hud-date">
        <span className="hud-mode" style={{ color: MODE_COLORS[trip.mode] }}>
          <Icon icon={MODE_ICONS[trip.mode]} size={14} />
        </span>
        {trip.date ? formatDate(trip.date) : `Leg ${index + 1} of ${timeline.segments.length}`}
      </p>
      <p className="hud-route" data-testid="hud-route">
        {trip.from.name} to {trip.to.name}
      </p>
      <button type="button" className="hud-distance" data-testid="hud-distance" title="Switch between miles and kilometres" onClick={onToggleUnit}>
        {formatDistance(playhead.distanceKm, unit)}
      </button>
    </div>
  )
}
