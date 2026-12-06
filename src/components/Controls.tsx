import { formatSpeed } from "../lib/format"
import { UI_ICONS } from "../lib/icons"
import { Icon } from "./Icon"

type ControlsProps = {
  playing: boolean
  time: number
  duration: number
  speed: number
  panelOpen: boolean
  disabled: boolean
  track: string
  onToggle: () => void
  onRestart: () => void
  onSeek: (time: number) => void
  onSpeed: (speed: number) => void
  onTogglePanel: () => void
  onExportVideo: () => void
}

export const MIN_SPEED = 0.1
export const MAX_SPEED = 16
const SPEED_STEPS = 200

const toSlider = (speed: number) => (Math.log(speed / MIN_SPEED) / Math.log(MAX_SPEED / MIN_SPEED)) * SPEED_STEPS
const fromSlider = (value: number) => {
  const speed = MIN_SPEED * Math.pow(MAX_SPEED / MIN_SPEED, value / SPEED_STEPS)
  return Math.abs(speed - 1) < 0.06 ? 1 : speed
}

export function Controls(props: ControlsProps) {
  const { playing, time, duration, speed, disabled } = props
  return (
    <div className="controls" data-testid="controls">
      <button
        type="button"
        className="icon-button icon-button-large"
        aria-label={props.panelOpen ? "Hide trips" : "Show trips"}
        title={props.panelOpen ? "Hide trips" : "Show trips"}
        data-testid="toggle-panel"
        onClick={props.onTogglePanel}
      >
        <Icon icon={UI_ICONS.panel} />
      </button>
      <button
        type="button"
        className="icon-button icon-button-large"
        aria-label="Restart"
        title="Restart"
        data-testid="restart"
        disabled={disabled}
        onClick={props.onRestart}
      >
        <Icon icon={UI_ICONS.restart} />
      </button>
      <button
        type="button"
        className="button button-primary play"
        aria-label={playing ? "Pause" : "Play"}
        data-testid="play-toggle"
        disabled={disabled}
        onClick={props.onToggle}
      >
        <Icon icon={playing ? UI_ICONS.pause : UI_ICONS.play} size={16} />
      </button>
      <input
        className="slider scrubber"
        type="range"
        aria-label="Position in the recap"
        data-testid="scrubber"
        min={0}
        max={Math.max(duration, 0.01)}
        step={0.01}
        value={Math.min(time, duration)}
        disabled={disabled}
        style={{ "--fill": `${duration > 0 ? (time / duration) * 100 : 0}%`, "--track": props.track } as React.CSSProperties}
        onChange={(event) => props.onSeek(Number(event.target.value))}
      />
      <div className="speed">
        <input
          className="slider"
          type="range"
          aria-label="Speed"
          data-testid="speed"
          min={0}
          max={SPEED_STEPS}
          step={1}
          value={toSlider(speed)}
          style={{ "--fill": `${(toSlider(speed) / SPEED_STEPS) * 100}%` } as React.CSSProperties}
          onChange={(event) => props.onSpeed(fromSlider(Number(event.target.value)))}
          onDoubleClick={() => props.onSpeed(1)}
        />
        <span className="speed-value" data-testid="speed-value">
          {formatSpeed(speed)}
        </span>
      </div>
      <button
        type="button"
        className="icon-button icon-button-large"
        aria-label="Export video"
        title="Export video"
        data-testid="export-video"
        disabled={disabled}
        onClick={props.onExportVideo}
      >
        <Icon icon={UI_ICONS.video} />
      </button>
    </div>
  )
}
