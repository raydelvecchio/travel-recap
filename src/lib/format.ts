const DATE_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })

export function formatDate(date: string) {
  return DATE_FORMAT.format(new Date(`${date}T00:00:00Z`))
}

export function formatSpeed(speed: number) {
  return `${Number(speed.toFixed(2))}×`
}
