import { useEffect, useId, useRef, useState } from "react"
import { searchPlaces, type PlaceMatch } from "../lib/geocode"
import type { Place } from "../lib/types"

type PlaceInputProps = {
  label: string
  testId: string
  text: string
  place: Place | null
  invalid: boolean
  onChange: (text: string, place: Place | null) => void
}

const SEARCH_DELAY_MS = 220
const MIN_QUERY_LENGTH = 2

export function PlaceInput({ label, testId, text, place, invalid, onChange }: PlaceInputProps) {
  const id = useId()
  const [matches, setMatches] = useState<PlaceMatch[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [failed, setFailed] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (place || text.trim().length < MIN_QUERY_LENGTH) {
      setMatches([])
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchPlaces(text, controller.signal)
        .then((found) => {
          setMatches(found)
          setActive(0)
          setFailed(false)
        })
        .catch((cause: unknown) => {
          if (cause instanceof DOMException && cause.name === "AbortError") return
          setMatches([])
          setFailed(true)
        })
    }, SEARCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [text, place])

  const choose = (match: PlaceMatch) => {
    onChange(match.name, { name: match.name, lat: match.lat, lng: match.lng })
    setOpen(false)
  }

  const showList = open && !place && (matches.length > 0 || failed)

  return (
    <div
      ref={wrapper}
      className="field"
      onBlur={(event) => {
        if (!wrapper.current?.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        data-testid={testId}
        className="input"
        type="text"
        autoComplete="off"
        spellCheck={false}
        placeholder="City, or latitude, longitude"
        aria-invalid={invalid || undefined}
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          onChange(event.target.value, null)
          setOpen(true)
        }}
        onKeyDown={(event) => {
          if (!showList || matches.length === 0) return
          if (event.key === "ArrowDown") {
            event.preventDefault()
            setActive((active + 1) % matches.length)
          } else if (event.key === "ArrowUp") {
            event.preventDefault()
            setActive((active - 1 + matches.length) % matches.length)
          } else if (event.key === "Enter") {
            event.preventDefault()
            choose(matches[active])
          } else if (event.key === "Escape") {
            setOpen(false)
          }
        }}
      />
      {showList && (
        <ul id={`${id}-list`} className="menu" role="listbox">
          {failed && <li className="menu-note">Place search is offline. Type coordinates instead</li>}
          {matches.map((match, index) => (
            <li key={`${match.lat},${match.lng}`} role="option" aria-selected={index === active}>
              <button
                type="button"
                className="menu-row"
                data-active={index === active || undefined}
                data-testid={`${testId}-option`}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(match)}
              >
                <span className="menu-name">{match.name}</span>
                <span className="menu-detail">{match.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
