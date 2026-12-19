import { readFile } from "node:fs/promises"
import { join } from "node:path"

/**
 * The Makan app icon for the drawn link cards (Devon, 19 Dec 2026: "use our orange makan M logo not this one"). It is
 * the press kit's 256 px copy of the App Store icon (public/press/makan-app-icon-256.png, the same orange and cream as
 * munchies-rn assets/images/munchies-icon.png), never a redrawn M. 256 px stays crisp at the largest badge (96 px).
 * Read once per instance; a failed read is not cached, so the next card tries again.
 */
let icon: Promise<string> | null = null

export function appIconUri(): Promise<string> {
  icon ??= readFile(join(process.cwd(), "public", "press", "makan-app-icon-256.png"))
    .then((png) => `data:image/png;base64,${png.toString("base64")}`)
    .catch((error) => { icon = null; throw error })
  return icon
}

/** The icon's corner radius at a drawn size: the App Store's rounded square, about 22.5 % of its side. */
export const appIconRadius = (size: number): number => Math.round(size * 0.225)
