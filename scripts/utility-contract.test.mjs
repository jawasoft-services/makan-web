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
// Terms of Use: the section 6 sentence for owners who add a menu and the section 7 "Menus on restaurant pages" paragraph
// (English), approved by Devon on 22 Dec 2026 ("Approve both (Recommended)", RM21300).
// Privacy policy (English only so far): menus in sections 2.8, 4.2, 5, 6, 10.5, 13 and 15, approved by Devon on 22 Dec 2026
// ("Approve wording (Recommended)", RM21300). The Indonesian twin waits for an Indonesian speaker's check.
// A future authorized policy edit must deliberately update its prose fingerprint.
const expected = {
  "app/[locale]/privacy-policy/page.tsx": "5fd8f3e9a54cd7ba22f5fba311f71365db9a95de90b8cd7de0abd2a381a3020a",
  "components/legal/PrivacyPolicyId.tsx": "6a86ff9b99b4a2c66cb9d13252881a6150b2bde98c246ae1a13282109fea418e",
  "app/[locale]/tos/page.tsx": "998591aa08b8e43004bde3ee31e09084c850f9f28e32f755423e00a01f706613"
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
