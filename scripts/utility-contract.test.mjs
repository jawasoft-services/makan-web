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
// Section 7 app usage analytics: the before-sign-in sentence names buttons, the username check and password reset
// (EN and ID), counsel section 9, approved by Devon on 11 Dec 2026 (makan-web#155).
// Section 7 own-count sentence (EN and ID): the landing page's load timings and layout shift (page_speed),
// counsel's corrected wording, approved by Devon on 11 Dec 2026 ("Corrected sentence (Rec.)", makan-web#154).
// Both hashes below cover #155 and #154 together.
// Section 7 app usage analytics: the before-sign-in sentences add the first-run screens and the kind of sign-in
// problem, and the 16 Dec date (EN and ID), counsel's wording of 16 Dec 2026, approved by Devon on 16 Dec 2026.
// Section 2.4 saved camera location and the first-visit Maître d’ check (EN and ID), counsel section 16, approved
// by Devon on 18 Dec 2026 ("Approve the new words (Rec.)").
// Section 12 young accounts, the section 5 regulars sentence and the table-invite exception (EN and ID): R1 and counsel
// sections 12 and 12b, approved by Devon on 10 and 11 Dec 2026 (from makan-web#148).
// Section 12 and Terms section 2, 18+ in Indonesia (EN and ID): plan of 22 Dec 2026; Devon approves the exact words on
// the pull request. Publish only when the 18+ rule is live in the app.
// Section 12, existing accounts in Indonesia asked again (EN and ID): approved by Devon on 24 Dec 2026 ("Add it").
// Section 12 under-18 protections "in every country" (EN and ID): approved by Devon on 24 Dec 2026 ("Approve both").
// A future authorized policy edit must deliberately update its prose fingerprint.
const expected = {
  "app/[locale]/privacy-policy/page.tsx": "0c9a9b08024d7ca8d48e7e4938d705cadcacf4ab5a426d0562f4968b720019fe",
  "components/legal/PrivacyPolicyId.tsx": "4e4be8b4eefddf925e6da6ba8c32998fc00788b0522bb8d93c88427312797e96",
  "app/[locale]/tos/page.tsx": "05ed1495427fc7ac44f3a18563a89190af97ad2c61a444cff5162a365cf9bf60"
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
