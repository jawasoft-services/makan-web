import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import test from 'node:test'

// Baseline wording plus the authorised Maître d’ disclosure, 7 Nov Firebase provider draft,
// 1 Dec business-contacts section, 2 Dec "buttons and links pressed" analytics line and own-server count,
// the sections 5 (meal audiences) and 12 (children and age) approved by Devon on 2 Dec, and the section 13
// photo safety check paragraph and 6 Dec date approved by Devon on 6 Dec.
// Terms of Use: the section 5 zero-tolerance sentence (English) approved by Devon on 6 Dec 2026.
// Privacy policy (EN and ID): section 2.4 photo-location sentence and section 6 Google Places location wording
// (makan-web#134), merged and published on Devon's word on 9 Dec 2026.
// Decorative navigation arrows are excluded from the prose fingerprint.
// Section 7 Google Analytics consent sentence (EN and ID): counsel correction 1, approved by Devon on 10 Dec 2026.
// Section 7 own-count sentence (EN and ID) names the kind of Makan link: counsel correction 2, approved by Devon on 10 Dec 2026.
// A future authorized policy edit must deliberately update its prose fingerprint.
const expected = {
  "app/[locale]/privacy-policy/page.tsx": "ce977d2fee3c5a88ebe9d9b2bc7b38a26167252301475a26838c7e40d87bd8b7",
  "components/legal/PrivacyPolicyId.tsx": "821c5041bf2bf8079c7658d16b8d3c0005f01cfcaf8f29682d822a60999759bf",
  "app/[locale]/tos/page.tsx": "619c98f6996516b7da6b18ccf2aa8ba16255080c1ec37ea8c20897e1a31ce0cf"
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
