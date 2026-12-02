import { SUBJECT_PHOTO_KINDS, type SubjectPhotoKind } from '@/lib/photo'
import { subjectPhotoSource } from '@/lib/photo-source'
import { servePhoto } from '@/lib/photo-serve'

export const runtime = 'nodejs'

/**
 * /api/photo/x/<kind>/<id>/<width> — a photo that is not found by a meal id: a Maître d' holder's
 * profile photo, their venue's photo, a shared place link's photo (lib/photo-source.ts lists the kinds).
 * The address names the subject; the server finds the file. Never a redirect to the original.
 */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string; width: string }> }) {
  const { kind, id, width } = await params
  const known = SUBJECT_PHOTO_KINDS.includes(kind as SubjectPhotoKind)
  return servePhoto(request, width, async (_size, mayRead) => (known ? subjectPhotoSource(kind as SubjectPhotoKind, id, mayRead) : null))
}
