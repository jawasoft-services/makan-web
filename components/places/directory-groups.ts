import { normalize } from '@/lib/claim-search'

/** A–Z by the name's first letter once accents are folded away; anything else (a digit, another script) goes under "#". */
export function letterOf(name: string): string {
  const first = normalize(name).charAt(0).toUpperCase()
  return /^[A-Z]$/.test(first) ? first : '#'
}

/** Rows grouped under their letter band, in the order given. Shared by the directory and the city pages. */
export function groupByLetter<T extends { name: string }>(rows: readonly T[]): { letter: string; rows: T[] }[] {
  const groups: { letter: string; rows: T[] }[] = []
  for (const row of rows) {
    const letter = letterOf(row.name)
    const group = groups.find(g => g.letter === letter)
    if (group) group.rows.push(row)
    else groups.push({ letter, rows: [row] })
  }
  return groups
}
