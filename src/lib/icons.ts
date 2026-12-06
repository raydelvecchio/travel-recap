import {
  Bike,
  Bus,
  Car,
  ChevronDown,
  ChevronUp,
  Download,
  Footprints,
  PanelLeft,
  Pause,
  Pencil,
  Plane,
  Play,
  RotateCcw,
  Ship,
  TrainFront,
  Trash2,
  Upload,
  type IconNode,
} from "lucide"
import type { Mode } from "./types"

export const MODE_ICONS: Record<Mode, IconNode> = {
  plane: Plane,
  train: TrainFront,
  car: Car,
  boat: Ship,
  bus: Bus,
  bike: Bike,
  walk: Footprints,
}

export const MODE_LABELS: Record<Mode, string> = {
  plane: "Plane",
  train: "Train",
  car: "Car",
  boat: "Boat",
  bus: "Bus",
  bike: "Bike",
  walk: "Walk",
}

export const UI_ICONS = {
  play: Play,
  pause: Pause,
  restart: RotateCcw,
  remove: Trash2,
  edit: Pencil,
  up: ChevronUp,
  down: ChevronDown,
  panel: PanelLeft,
  download: Download,
  upload: Upload,
} satisfies Record<string, IconNode>

/// The plane glyph is drawn nose to the top right. This is the turn that points it straight up.
export const PLANE_GLYPH_HEADING = Math.PI / 4

const number = (value: string | number | undefined) => Number(value ?? 0)

/// Strokes an icon on a canvas in its own 24 unit box, centred on the origin.
export function strokeIcon(context: CanvasRenderingContext2D, icon: IconNode) {
  context.save()
  context.translate(-12, -12)
  for (const [tag, attrs] of icon) {
    if (tag === "path") {
      context.stroke(new Path2D(String(attrs.d)))
    } else if (tag === "circle") {
      context.beginPath()
      context.arc(number(attrs.cx), number(attrs.cy), number(attrs.r), 0, Math.PI * 2)
      context.stroke()
    } else if (tag === "rect") {
      context.beginPath()
      context.roundRect(number(attrs.x), number(attrs.y), number(attrs.width), number(attrs.height), number(attrs.rx))
      context.stroke()
    } else if (tag === "line") {
      context.beginPath()
      context.moveTo(number(attrs.x1), number(attrs.y1))
      context.lineTo(number(attrs.x2), number(attrs.y2))
      context.stroke()
    }
  }
  context.restore()
}
