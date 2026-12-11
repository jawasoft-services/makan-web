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
// Privacy policy (EN and ID): section 5 "every post public" and "Restaurants you eat at often", the matching
// edits in sections 2.2, 3, 4.1, 4.2 and 12, and the 10 Dec date, approved by Devon on 10 Dec 2026.
// Decorative navigation arrows are excluded from the prose fingerprint.
// Section 7 Google Analytics consent sentence (EN and ID): counsel correction 1, approved by Devon on 10 Dec 2026.
// Section 7 own-count sentence (EN and ID) names the kind of Makan link: counsel correction 2, approved by Devon on 10 Dec 2026.
// Section 7 app usage analytics: the before-sign-in sentence (EN and ID), approved by Devon on 10 Dec 2026 (card 5).
// Section 12 young accounts and the section 5 regulars sentence (EN and ID): R1, approved by Devon on 10 Dec 2026
// ("Approve, incl. 2008 (Rec.)"); publish only once the young-accounts rule is live. The Taste Match clause
// (surface 5) is dropped because that surface is not built (Devon, 10 Dec, "Drop it for now (Rec.)"). The Maître d’ board
// clause follows Devon’s "Yes, anonymise (Rec.)"; its exact words were approved by Devon on 10 Dec ("Approve as written (Rec.)").
// Section 12 own-card sharing clause (EN and ID): Devon "Approve the new words (Rec.)", 11 Dec 2026 (counsel section 12).
// Section 7 app usage analytics: the before-sign-in sentence names buttons, the username check and password reset
// (EN and ID), counsel section 9, approved by Devon on 11 Dec 2026 (makan-web#155).
// Section 7 own-count sentence (EN and ID): the landing page's load timings and layout shift (page_speed),
// counsel's corrected wording, approved by Devon on 11 Dec 2026 ("Corrected sentence (Rec.)", makan-web#154).
// Section 12 table-invite exception (EN and ID): Devon "Approve the words (Rec.)", 11 Dec 2026 (counsel section 12b).
// Both hashes below cover R1 (#148), #155 and #154 together.
// A future authorized policy edit must deliberately update its prose fingerprint.
const expected = {
  "app/[locale]/privacy-policy/page.tsx": "3fb046dfca518bc9c42b70987f19496bc246aeba5695a5e20d9d5121e13940cb",
  "components/legal/PrivacyPolicyId.tsx": "4e32f38a2d7757bc056b12fee45bb8e693428e401f85033b43b0ed0b612abfb2",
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
