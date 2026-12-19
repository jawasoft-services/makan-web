import ScanQr, { qrSvg } from '@/components/site/ScanQr'

/**
 * ScanQr of `link`, drawn on the server, for a page that hands over its own address (the shared meal page, Devon,
 * 18 Dec 2026, "Lift the pin and build those three"). Computers only, as ScanQr is. `link` is built by the page from
 * an id it has already checked, never from visitor text.
 */
export default async function LinkQr({ link, label }: { link: string; label: string }) {
  return <ScanQr svg={await qrSvg(link)} label={label} />
}
