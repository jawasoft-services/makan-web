import { parseCardFile, type CardKind } from '@/lib/photo'
import { cardPhotoSource } from '@/lib/photo-source'
import { serveCard } from '@/lib/photo-serve'

export const runtime = 'nodejs'

/**
 * /api/photo/card/<meal|place|profile>/<id>/<en|id|story>.jpg — a share card: the stored link-preview card of a
 * meal, a place or a profile in one language, or a meal's story card (lib/photo.ts). The address names the
 * subject; the server finds the file and checks the subject may be shown (lib/photo-source.ts). Never a redirect
 * to the stored file.
 */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string; file: string }> }) {
  const { kind, id, file } = await params
  const card = parseCardFile(kind, file)
  return serveCard(request, card ? (mayRead) => cardPhotoSource(kind as CardKind, id, card, mayRead) : null)
}
