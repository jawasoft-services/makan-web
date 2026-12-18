import { normalize } from './claim-search'

export type DiscoveryPick = {
  name: string
  slug: string
  dish: string
  city: string
  area?: string[]
  cuisine?: string[]
  meal?: string
}

export type Destination = {
  label: string
  path: string
  kind: 'city' | 'area' | 'guide'
  terms?: string[]
}

export type DiscoveryIndex = {
  picks: DiscoveryPick[]
  destinations: Destination[]
  unavailable: boolean
}

// Instant suggestions and the full directory must agree. Only dish comes
// from a published order. Meal captions and article text are never orders.
export function discoveryMatches({ picks, destinations }: DiscoveryIndex, query: string) {
  const words = normalize(query).split(' ').filter(Boolean)
  if (!query.trim()) return { picks, destinations }
  const matches = (parts: string[]) => {
    const text = normalize(parts.join(' '))
    return words.length > 0 && words.every(word => text.includes(word))
  }
  return {
    picks: picks.filter(pick => matches([pick.name, pick.city, pick.dish, ...pick.area ?? [], ...pick.cuisine ?? []])),
    destinations: destinations.filter(item => matches([item.label, ...item.terms ?? []])),
  }
}

// A lone restaurant in an area is still an area search. Only a specific
// restaurant or a specific published order should skip the result list.
export function singleRestaurant(matches: ReturnType<typeof discoveryMatches>, query: string) {
  const term = normalize(query)
  const pick = matches.picks[0]
  if (!term || matches.picks.length !== 1 || matches.destinations.some(d => d.kind !== 'guide')) return null
  return normalize(pick.name).includes(term) || normalize(pick.dish).includes(term) ? pick : null
}

export function resultPath(path: string, query: string, map = false) {
  const params = new URLSearchParams()
  if (query.trim()) params.set('q', query)
  if (map) params.set('view', 'map')
  return params.size ? path + '?' + params.toString() : path
}
