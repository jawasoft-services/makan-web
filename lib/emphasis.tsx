import { cloneElement, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'
import './emphasis.css'

/**
 * Word emphasis (Devon, 16 Dec 2026: "optimise font size with the eye tracking model to emphasise points … find beats
 * and words worth emphasising, make them orange as well"). The words were picked by a 20-persona read
 * (analysis/website-positioning-20261215/attention-20261216/PERSONA-EMPHASIS.md); the copy itself is unchanged.
 * `emph` wraps the first exact match of `phrase` in an <em>; a phrase that is not in the text leaves it as it is,
 * so a changed translation never breaks the page. `big` is for headline sizes (Makan Orange #FF9932); without it the
 * phrase is body emphasis in the deeper #A84B00, because orange on cream is about 2:1 and only holds at large sizes.
 */
export type Picks = Record<string, { en: string; id: string; big?: boolean }>

export function emphText(text: string, phrase: string | undefined, big = true): ReactNode {
  if (!phrase) return text
  const at = text.indexOf(phrase)
  if (at < 0) return text
  // A phrase that ends its sentence takes the full stop with it, so the stop is orange too (Devon, 16 Dec 2026).
  let end = at + phrase.length
  while (end < text.length && '.?!'.includes(text[end])) end++
  return <>{text.slice(0, at)}<em className={big ? 'mk-em' : 'mk-em-s'}>{text.slice(at, end)}</em>{text.slice(end)}</>
}

/** The same, through rich text (t.rich output): strings are searched, elements are searched inside, first match only. */
export function emphNode(node: ReactNode, phrase: string | undefined, big = true): ReactNode {
  if (!phrase) return node
  let done = false
  const walk = (n: ReactNode): ReactNode => {
    if (done) return n
    if (typeof n === 'string') {
      if (!n.includes(phrase)) return n
      done = true
      return emphText(n, phrase, big)
    }
    if (Array.isArray(n)) return n.map((c, i) => <Fragment key={i}>{walk(c)}</Fragment>)
    if (isValidElement(n)) {
      const el = n as ReactElement<{ children?: ReactNode }>
      return el.props.children === undefined ? el : cloneElement(el, undefined, walk(el.props.children))
    }
    return n
  }
  return walk(node)
}

/** The pick for a message key in this locale, as emphText's arguments. */
export function pick(picks: Picks, key: string, locale: string): [string | undefined, boolean] {
  const p = picks[key]
  return [p ? (locale === 'id' ? p.id : p.en) : undefined, p?.big !== false]
}
