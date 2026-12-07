import { useEffect, useState } from "react"
import agentPrompt from "../../docs/agent-prompt.md?raw"
import { parseBulk } from "../lib/bulk"
import type { Trip } from "../lib/types"

type BulkImportProps = {
  trips: Trip[]
  onAdd: (trips: Trip[]) => void
  onClose: () => void
}

const PLACEHOLDER = `{
  "places": {
    "SFO": { "name": "San Francisco", "lat": 37.7749, "lng": -122.4194 },
    "WAS": { "name": "Washington, D.C.", "lat": 38.9072, "lng": -77.0369 }
  },
  "legs": [
    { "date": "2026-05-05", "from": "SFO", "to": "WAS", "mode": "plane" }
  ]
}`

const buildPrompt = () =>
  agentPrompt
    .slice(agentPrompt.indexOf("---") + 3)
    .trim()
    .replaceAll("{{YEAR}}", String(new Date().getFullYear()))

export function BulkImport({ trips, onAdd, onClose }: BulkImportProps) {
  const [text, setText] = useState("")
  const [problems, setProblems] = useState<string[]>([])
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const submit = () => {
    const result = parseBulk(text, trips)
    setProblems(result.problems)
    if (result.problems.length > 0) return
    if (result.trips.length > 0) onAdd(result.trips)
    onClose()
  }

  return (
    <div className="scrim" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="bulk-title" data-testid="bulk-dialog">
        <div>
          <h2 id="bulk-title">Bulk add</h2>
          <p className="dialog-copy">
            Copy Agent Prompt, paste it into an AI agent that can read your email and calendar, then paste the JSON it
            replies with here. Legs already on your list are skipped
          </p>
        </div>
        <textarea
          className="textarea"
          data-testid="bulk-text"
          autoFocus
          spellCheck={false}
          placeholder={PLACEHOLDER}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {problems.length > 0 && (
          <ul className="problems" data-testid="bulk-problems">
            <li>Nothing was added. Fix these and add again</li>
            {problems.map((problem, index) => (
              <li key={index}>
                <strong>{problem}</strong>
              </li>
            ))}
          </ul>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="button button-secondary"
            data-testid="copy-prompt"
            onClick={async () => {
              await navigator.clipboard.writeText(buildPrompt())
              setCopied(true)
            }}
          >
            {copied ? "Copied" : "Copy Agent Prompt"}
          </button>
          <span className="spacer" />
          <button type="button" className="button button-secondary" data-testid="bulk-cancel" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-primary"
            data-testid="bulk-submit"
            disabled={text.trim() === ""}
            onClick={submit}
          >
            Add Legs
          </button>
        </div>
      </div>
    </div>
  )
}
