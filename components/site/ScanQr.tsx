import QRCode from 'qrcode'

/**
 * Funnel dissection (Devon, 18 Dec 2026, "Build 1, 2 and 4"): 22 of 24 claim-link views were on a computer, where
 * "Get the Makan app" can only reach the homepage's QR code, and that code drops the claim. This draws a QR code of
 * the page's own link, so the owner scans it and the claim opens on their phone, where the install carries it.
 * Computers only (a fine pointer that can hover); a phone already has the button. Drawn on the server (qrSvg), in the
 * homepage QR's colours (scripts/generate-app-qr.mjs). The link never goes to analytics.
 */
export function qrSvg(link: string): Promise<string> {
  return QRCode.toString(link, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#2B1503', light: '#FFFFFF' } })
}

/** `svg` comes from qrSvg; a plain component, so the page draws it with the rest of its markup. */
export default function ScanQr({ svg, label }: { svg: string; label: string }) {
  return (
    <div className="mx-auto mt-7 hidden w-fit flex-col items-center gap-2 rounded-2xl bg-white p-4 ring-2 ring-[#FF9932] pointer-fine:flex">
      {/* The SVG is generated here from our own link, never from visitor text. */}
      <span role="img" aria-label={label} className="block h-44 w-44 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <span className="text-[1.0625rem] font-bold text-brand-ink">{label}</span>
    </div>
  )
}
