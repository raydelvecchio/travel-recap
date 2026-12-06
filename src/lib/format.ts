const DATE_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })

const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

export function isCalendarDate(text: string) {
  if (!CALENDAR_DATE_REGEX.test(text)) return false
  const parsed = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text
}

export function formatDate(date: string) {
  return isCalendarDate(date) ? DATE_FORMAT.format(new Date(`${date}T00:00:00Z`)) : date
}

export function formatSpeed(speed: number) {
  return `${Number(speed.toFixed(2))}×`
}
