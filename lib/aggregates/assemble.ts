import { CITY_FLOOR, EVIDENCE_FLOOR, MIN_CITY_ROWS, type CityStanding, type EatStandings, type StandingRow } from './types'
import { slugify } from '@/lib/slug'

// The app's Makan Picks order (functions/eatEvidence/domain.js
// compareRankingCandidates): Eat rate compared exactly by cross-multiplying,
// then more matchups, then more Eats, then the earlier first meal.
const byEatRate = (x: StandingRow, y: StandingRow) =>
  y.eats * x.matchups - x.eats * y.matchups ||
  y.matchups - x.matchups ||
  y.eats - x.eats ||
  (x.since ?? '').localeCompare(y.since ?? '')

/** Rebuild every ranking view after visibility filtering without mutating a cached snapshot. */
export function assembleEatStandings(candidates: StandingRow[], matchups: number, computedAt: string): EatStandings {
  const all = candidates.filter(row => row.matchups > 0).map(row => ({ ...row, rank: null, cityRank: null } as StandingRow)).sort(byEatRate)
  // Ranked by Eat rate, as the app ranks Makan Picks (Devon, 31 Oct 2026).
  const rows = all.filter((r) => r.matchups >= EVIDENCE_FLOOR)
  rows.forEach((r, i) => (r.rank = i + 1))

  // City pages: the same ranking inside one city, from the city floor.
  const cityMap = new Map<string, CityStanding>()
  for (const r of all) {
    if (!r.where || r.matchups < CITY_FLOOR) continue
    const slug = slugify(r.where.city)
    const c: CityStanding = cityMap.get(slug) ?? { slug, city: r.where.city, country: r.where.country, rows: [] }
    c.rows.push(r)
    cityMap.set(slug, c)
  }
  const cities = [...cityMap.values()]
    .filter((c) => c.rows.length >= MIN_CITY_ROWS)
    .sort((x, y) => y.rows.length - x.rows.length || x.city.localeCompare(y.city))
  for (const c of cities) c.rows.forEach((r, i) => (r.cityRank = i + 1))

  const countries = new Set(rows.map((r) => r.where?.country).filter(Boolean)).size

  // The supplied total counts distinct comparisons. A filtered set of venue
  // endpoints cannot reconstruct it, so retain the recorded evidence total.
  return { rows, all, cities, belowFloor: all.length - rows.length, matchups, countries, computedAt }
}
