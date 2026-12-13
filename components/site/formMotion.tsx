/**
 * Form motion shared by the contact and partner forms (polish picks, 13 Dec 2026).
 * - shakeField: the partner form's 360 ms shake for a field that is empty or wrong. Nothing moves under Reduce Motion.
 * - SentTick: a tick that draws itself in under 500 ms above the "sent" words. Same words; the drawing is decorative.
 */
const SHAKE: Keyframe[] = [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }]

export function shakeField(el: Element | null | undefined) {
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.animate?.(SHAKE, { duration: 360, easing: 'ease-out' })
}

export function SentTick() {
  return <svg className="sent-tick" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="22" /><path d="M14 25l7 7 13-15" /></svg>
}
