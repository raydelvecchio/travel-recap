import { useEffect, useRef, useState } from "react"
import agentPrompt from "../../docs/agent-prompt.md?raw"
import formatGuide from "../../docs/import-format.md?raw"
import { parseBulk, resolveLegs, type LineProblem } from "../lib/bulk"
import type { Trip } from "../lib/types"

type BulkImportProps = {
  onAdd: (trips: Trip[]) => void
  onClose: () => void
}

const PLACEHOLDER = `2026-03-06 | San Francisco -> New York | plane
2026-03-10 | New York -> London, United Kingdom | plane
2026-03-14 | London, United Kingdom -> Paris | train`

const buildPrompt = () => {
  const body = agentPrompt.slice(agentPrompt.indexOf("---") + 3).trim()
  return `${body.replace("{{YEAR}}", String(new Date().getFullYear()))}\n\n${formatGuide}`
}

export function BulkImport({ onAdd, onClose }: BulkImportProps) {
  const [text, setText] = useState("")
  const [problems, setProblems] = useState<LineProblem[]>([])
  const [added, setAdded] = useState(0)
  const [working, setWorking] = useState(false)
  const [copied, setCopied] = useState(false)
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      request.current?.abort()
    }
  }, [onClose])

  const submit = async () => {
    const parsed = parseBulk(text)
    if (parsed.legs.length === 0 && parsed.problems.length === 0) return
    setWorking(true)
    request.current = new AbortController()
    try {
      const resolved = await resolveLegs(parsed.legs, request.current.signal)
      const remaining = [...parsed.problems, ...resolved.problems]
      if (resolved.trips.length > 0) onAdd(resolved.trips)
      if (remaining.length === 0) {
        onClose()
        return
      }
      setAdded(resolved.trips.length)
      setProblems(remaining)
      setText(remaining.map((problem) => problem.source).join("\n"))
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return
      setAdded(0)
      setProblems([{ source: "", reason: "Place search is offline. Add coordinates with @ lat, lng, or try again" }])
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="scrim" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="bulk-title" data-testid="bulk-dialog">
        <div>
          <h2 id="bulk-title">Bulk add</h2>
          <p className="dialog-copy">
            One leg per line as <code>DATE | FROM -&gt; TO | MODE</code>. Date and mode are optional. JSON works too. Copy
            Agent Prompt gives you a prompt that has an assistant pull the year from your email, calendar and notes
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
            {added > 0 && (
              <li>
                Added {added} {added === 1 ? "leg" : "legs"}. Fix the rest and add again
              </li>
            )}
            {problems.map((problem, index) => (
              <li key={index}>
                <strong>{problem.reason}</strong>
                <span>{problem.source}</span>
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
            disabled={working || text.trim() === ""}
            onClick={submit}
          >
            {working ? "Finding Places" : "Add Legs"}
          </button>
        </div>
      </div>
    </div>
  )
}
