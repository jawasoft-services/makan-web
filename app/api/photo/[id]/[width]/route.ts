import { mealPhotoSource } from '@/lib/photo-source'
import { servePhoto } from '@/lib/photo-serve'

export const runtime = 'nodejs'

/**
 * /api/photo/<mealId>/<width> — a diner's meal photo, resized (lib/photo-serve.ts). The address names
 * the meal, never the file: the server finds the file and checks the meal may be shown
 * (lib/photo-source.ts). Never a redirect to the original.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; width: string }> }) {
  const { id, width } = await params
  return servePhoto(request, width, (size, mayRead) => mealPhotoSource(id, size, mayRead))
}
