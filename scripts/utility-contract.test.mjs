import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import test from 'node:test'

// Baseline wording plus the authorised Maître d’ disclosure, 7 Nov Firebase provider draft,
// 1 Dec business-contacts section, 2 Dec "buttons and links pressed" analytics line and own-server count,
// and the sections 5 (meal audiences) and 12 (children and age) approved by Devon on 2 Dec.
// Decorative navigation arrows are excluded from the prose fingerprint.
// A future authorized policy edit must deliberately update its prose fingerprint.
const expected = {
  "app/[locale]/privacy-policy/page.tsx": "dd439f9d0708dea83231379d6fb44b4b2fa1e15c553c7292d5754f853e84ddf1",
  "components/legal/PrivacyPolicyId.tsx": "6ff8e209a4a624bc49a74412a719d55946250b2fada8baee7a38d82321d32691",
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
