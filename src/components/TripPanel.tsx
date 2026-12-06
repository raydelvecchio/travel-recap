import { useEffect, useRef, useState } from "react"
import { formatDate } from "../lib/format"
import { distanceKm, formatDistance } from "../lib/geo"
import { MODE_ICONS, MODE_LABELS, UI_ICONS } from "../lib/icons"
import { newId } from "../lib/storage"
import { MODE_COLORS, MODES, type DistanceUnit, type Mode, type Place, type Trip } from "../lib/types"
import { Icon } from "./Icon"
import { PlaceInput } from "./PlaceInput"

type TripPanelProps = {
  trips: Trip[]
  unit: DistanceUnit
  activeId: string | null
  onSave: (trip: Trip) => void
  onRemove: (id: string) => void
  onMove: (id: string, by: -1 | 1) => void
  onJump: (id: string) => void
  onSort: () => void
  onClear: () => void
  onLoadSample: () => void
  onImport: (file: File) => void
  onBulk: () => void
  onExport: () => void
}

type Draft = {
  id: string | null
  fromText: string
  from: Place | null
  toText: string
  to: Place | null
  mode: Mode
  date: string
}

const emptyDraft = (from: Place | null, mode: Mode): Draft => ({
  id: null,
  fromText: from?.name ?? "",
  from,
  toText: "",
  to: null,
  mode,
  date: "",
})

export function TripPanel(props: TripPanelProps) {
  const { trips, unit, activeId } = props
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(trips.at(-1)?.to ?? null, "plane"))
  const [submitted, setSubmitted] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const lastStop = trips.at(-1)?.to ?? null

  useEffect(() => {
    setDraft((current) =>
      current.id === null && current.toText === "" && !current.date ? emptyDraft(lastStop, current.mode) : current
    )
  }, [lastStop])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!draft.from || !draft.to) {
      setSubmitted(true)
      return
    }
    props.onSave({
      id: draft.id ?? newId(),
      from: draft.from,
      to: draft.to,
      mode: draft.mode,
      ...(draft.date ? { date: draft.date } : {}),
    })
    setDraft(emptyDraft(draft.to, draft.mode))
    setSubmitted(false)
  }

  const edit = (trip: Trip) => {
    setDraft({
      id: trip.id,
      fromText: trip.from.name,
      from: trip.from,
      toText: trip.to.name,
      to: trip.to,
      mode: trip.mode,
      date: trip.date ?? "",
    })
    setSubmitted(false)
  }

  return (
    <aside className="panel" data-testid="trip-panel">
      <header className="panel-header">
        <h1>Travel Recap</h1>
        <p>{trips.length === 0 ? "Add each leg of your year" : `${trips.length} ${trips.length === 1 ? "leg" : "legs"}`}</p>
      </header>

      <form className="leg-form" onSubmit={submit} noValidate>
        <PlaceInput
          label="From"
          testId="from-input"
          text={draft.fromText}
          place={draft.from}
          invalid={submitted && !draft.from}
          onChange={(fromText, from) => setDraft({ ...draft, fromText, from })}
        />
        <PlaceInput
          label="To"
          testId="to-input"
          text={draft.toText}
          place={draft.to}
          invalid={submitted && !draft.to}
          onChange={(toText, to) => setDraft({ ...draft, toText, to })}
        />
        <div className="field">
          <span className="field-label">Travelled by</span>
          <div className="modes" role="radiogroup" aria-label="Travelled by">
            {MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={draft.mode === mode}
                aria-label={MODE_LABELS[mode]}
                title={MODE_LABELS[mode]}
                className="mode"
                style={{ "--mode": MODE_COLORS[mode] } as React.CSSProperties}
                data-testid={`mode-${mode}`}
                onClick={() => setDraft({ ...draft, mode })}
              >
                <Icon icon={MODE_ICONS[mode]} />
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="leg-date">
            Date <span className="optional">Optional</span>
          </label>
          <input
            id="leg-date"
            data-testid="date-input"
            className="input"
            type="date"
            value={draft.date}
            onChange={(event) => setDraft({ ...draft, date: event.target.value })}
          />
        </div>
        {submitted && (!draft.from || !draft.to) && <p className="form-error">Pick both places from the list</p>}
        <div className="form-actions">
          <button type="submit" className="button button-primary" data-testid="save-leg">
            {draft.id ? "Save Leg" : "Add Leg"}
          </button>
          {draft.id && (
            <button
              type="button"
              className="button button-secondary"
              data-testid="cancel-edit"
              onClick={() => setDraft(emptyDraft(trips.at(-1)?.to ?? null, draft.mode))}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="legs">
        {trips.length === 0 ? (
          <div className="empty">
            <p>No trips yet</p>
            <button type="button" className="button button-secondary" data-testid="load-sample" onClick={props.onLoadSample}>
              Load a Sample Year
            </button>
          </div>
        ) : (
          <ol>
            {trips.map((trip, index) => (
              <li key={trip.id} className="leg" data-active={trip.id === activeId || undefined} data-testid="leg-row">
                <button type="button" className="leg-main" onClick={() => props.onJump(trip.id)}>
                  <span className="leg-icon" style={{ color: MODE_COLORS[trip.mode] }}>
                    <Icon icon={MODE_ICONS[trip.mode]} size={16} />
                  </span>
                  <span className="leg-text">
                    <span className="leg-route">
                      {trip.from.name} to {trip.to.name}
                    </span>
                    <span className="leg-meta">
                      {[trip.date ? formatDate(trip.date) : null, formatDistance(distanceKm(trip.from, trip.to), unit)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </button>
                <span className="leg-actions">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Move earlier"
                    title="Move earlier"
                    disabled={index === 0}
                    onClick={() => props.onMove(trip.id, -1)}
                  >
                    <Icon icon={UI_ICONS.up} size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Move later"
                    title="Move later"
                    disabled={index === trips.length - 1}
                    onClick={() => props.onMove(trip.id, 1)}
                  >
                    <Icon icon={UI_ICONS.down} size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Edit"
                    title="Edit"
                    data-testid="edit-leg"
                    onClick={() => edit(trip)}
                  >
                    <Icon icon={UI_ICONS.edit} size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Delete"
                    title="Delete"
                    data-testid="delete-leg"
                    onClick={() => props.onRemove(trip.id)}
                  >
                    <Icon icon={UI_ICONS.remove} size={15} />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <footer className="panel-footer">
        <button type="button" className="text-button" data-testid="sort-legs" disabled={trips.length < 2} onClick={props.onSort}>
          Sort
        </button>
        <button type="button" className="text-button" data-testid="bulk-add" onClick={props.onBulk}>
          Bulk Add
        </button>
        <button type="button" className="text-button" data-testid="import-trips" onClick={() => fileInput.current?.click()}>
          Import
        </button>
        <button type="button" className="text-button" data-testid="export-trips" disabled={trips.length === 0} onClick={props.onExport}>
          Export
        </button>
        <button type="button" className="text-button text-danger" data-testid="clear-trips" disabled={trips.length === 0} onClick={props.onClear}>
          Clear
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) props.onImport(file)
            event.target.value = ""
          }}
        />
      </footer>
    </aside>
  )
}
