/**
 * The partner form's contact blank (Devon, 17 Dec 2026): an email everywhere, and on the Indonesian and Bali pages an
 * email or a WhatsApp number, because owners there run their business on WhatsApp. Shared by the form and
 * /api/partner so both accept the same values.
 */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** A phone number as people type it: optional +, digits with spaces, dots, dashes or brackets, 8 to 15 digits. */
const PHONE_RE = /^\+?[\d\s().-]{8,24}$/

export function isWhatsAppNumber(value: string): boolean {
  const v = value.trim()
  if (!PHONE_RE.test(v)) return false
  const digits = v.replace(/\D/g, '').length
  return digits >= 8 && digits <= 15
}

export function isPartnerContact(value: string, whatsapp = false): boolean {
  const v = value.trim()
  return EMAIL_RE.test(v) || (whatsapp && isWhatsAppNumber(v))
}
