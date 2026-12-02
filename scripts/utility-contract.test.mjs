import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import test from 'node:test'

// Baseline wording plus the authorised Maître d’ disclosure, 7 Nov Firebase provider draft,
// 1 Dec business-contacts section and 2 Dec "buttons and links pressed" analytics line.
// Decorative navigation arrows are excluded from the prose fingerprint.
// A future authorized policy edit must deliberately update its prose fingerprint.
const expected = {
  "app/[locale]/privacy-policy/page.tsx": "e6c7d7409d0c52b1e470b727202643dd1759ea65b2de4c483f33035c0f9df157",
  "components/legal/PrivacyPolicyId.tsx": "3797b4d243d1957546f5588e5c2697e45dbcab782f47a1bd2a8a46996972fcf6",
  "app/[locale]/tos/page.tsx": "b8d48ad02dcce507342798fc6ec4b2b10096ea6fa4ef4ebbaeb2a1df7bf083c2"
}
for (const [file, hash] of Object.entries(expected)) {
  test(`${file}: preserves the full existing legal prose`, () => {
    const source=readFileSync(file,'utf8')
    const body=source.split('data-policy-copy>')[1]?.split('</article>')[0]
    assert.ok(body, 'The complete policy body must remain identifiable.')
    const text=body.replace(/\{\/\*[\s\S]*?\*\/\}/g,'').replace(/<[^>]+>/g,'').replace(/&larr;/g,'').replace(/\s+/g,' ').trim()
    assert.equal(createHash('sha256').update(text).digest('hex'),hash)
  })
}
