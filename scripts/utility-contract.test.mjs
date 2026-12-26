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
// Section 7 own-count sentence (EN and ID) names the ad a visit came from, and the 26 Dec date, approved by Devon on
// 26 Dec 2026 ("Yes, add it", makan-web#214).
// Section 2.4 Nearby widget passage (EN and ID) for Makan 2.0.2, approved by Devon on 26 Dec 2026 ("Approve the
// words"). The date is the day it goes live.
// A future authorized policy edit must deliberately update its prose fingerprint.
const expected = {
  "app/[locale]/privacy-policy/page.tsx": "76a27fda24f096cf40a73b564066acfc717c7fd26fd296d0c30590e4539baac6",
  "components/legal/PrivacyPolicyId.tsx": "dc1dba92e12fc12135e5b952092cb8c07bd049897a95a09ede9eb775dd89d067",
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
