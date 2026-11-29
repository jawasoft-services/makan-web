/**
 * schema.org addressCountry: search engines prefer the two-letter ISO 3166-1 code to a country
 * name. Place labels carry Google's English country name, shortened for readers to UK, USA or
 * UAE (lib/place-city.ts), so this maps a label back to its code. An unknown name is returned
 * unchanged rather than guessed.
 */
const SHORT_LABELS: Record<string, string> = { UK: "GB", USA: "US", UAE: "AE" }

let byName: Map<string, string> | null = null

function nameIndex(): Map<string, string> {
  if (byName) return byName
  const names = new Intl.DisplayNames(["en"], { type: "region" })
  byName = new Map()
  const A = "A".charCodeAt(0)
  for (let i = 0; i < 26; i++) {
    for (let j = 0; j < 26; j++) {
      const code = String.fromCharCode(A + i, A + j)
      const name = names.of(code)
      // Intl echoes an unknown code back; only real regions have a different name. The first code for a
      // name wins, so the reserved alias UK never displaces the ISO code GB for "United Kingdom".
      if (name && name !== code && !byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), code)
    }
  }
  return byName
}

export function countryCode(country: string): string {
  const trimmed = country.trim()
  if (SHORT_LABELS[trimmed]) return SHORT_LABELS[trimmed]
  if (/^[A-Z]{2}$/.test(trimmed)) return trimmed
  return nameIndex().get(trimmed.toLowerCase()) ?? trimmed
}
