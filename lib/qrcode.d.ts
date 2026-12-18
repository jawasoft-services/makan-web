// The one call of the qrcode package that the site's pages make (scripts/*.mjs use it untyped).
declare module "qrcode" {
  interface QrOptions { type?: "svg" | "utf8" | "terminal"; margin?: number; errorCorrectionLevel?: "L" | "M" | "Q" | "H"; color?: { dark?: string; light?: string } }
  const QRCode: { toString(text: string, options?: QrOptions): Promise<string> }
  export default QRCode
}
