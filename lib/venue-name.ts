/**
 * A venue's name as the website shows it. Google names often carry the branch after a pipe
 * ("The Hart | Marylebone"); a "|" breaks the site's big serif headings and reads as markup, so the
 * website never shows one (Devon, 1 Dec 2026). Each pipe becomes a comma: "The Hart, Marylebone".
 *
 * Apply it where a name is read (the aggregate store's readers and every direct Firestore read), never
 * when building a slug: slugs drop punctuation already, and existing links must keep working.
 */
export function venueName(name: string): string {
  return name
    .replace(/\s*[|｜¦]+\s*/g, ', ')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .replace(/\s{2,}/g, ' ')
}
