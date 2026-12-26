import { SUPPORT_EMAIL } from '@/lib/support'

/**
 * Pages for people looking for a replacement for another app (Devon, 22 Dec 2026: "Build the pages").
 * Rules for this copy:
 * - Persuade people to move, and never send them elsewhere (Devon, 22 Dec 2026: "we want to convince people to move to
 *   makan, not say stay there"). Every reason must hold for one person with one meal, so it never depends on how many
 *   people use Makan ("scaleproof").
 * - Limits a new person meets straight away (location, public meals, no import) stay, in one plain line each.
 * - About another app, state only what a linked news report says.
 *   No complaints about it, no comparison table: comparative advertising needs a lawyer first (counsel, 15 Dec 2026).
 * - Never suggest a partnership. Every page ends with its trade mark line; Beli's is the approved W6 wording.
 * - CHECKED is the day a person last checked every claim. Change it only after checking again.
 *
 * LOCATION is true of the app today. When the app lets people start without sharing their location (munchies-rn PR 623)
 * and that version is live, change it here and in the privacy policy's section 13.
 */
export const CHECKED = '2026-12-22'

const LOCATION = {
  en: 'Free on iPhone and Android. For now, you need to share your location to start.',
  id: 'Aplikasinya gratis, untuk iPhone dan Android. Untuk sekarang, kamu perlu membagikan lokasi untuk mulai.',
}
/** True of the app on 22 Dec 2026: the composer has no audience switch and every new meal is public. */
const PUBLIC = { en: 'Meals you save are public on Makan.', id: 'Makanan yang kamu simpan bisa dilihat orang lain di Makan.' }

export type SwitchPoint = { b: string; text: string }
export type SwitchCopy = {
  metaTitle: string; metaDescription: string; title: string; lede: string; under: string
  why: { h: string; points: readonly SwitchPoint[] }
  start: { h: string; steps: readonly string[]; limit: string }
  source?: { before: string; text: string; href: string; after: string }
  checked: string; mark: string
}

const START = { h: 'Start with photos you already have', steps: ['Get Makan and make an account.', 'Pick a food photo you took in the last 12 months.', 'Add the dish and the restaurant. That’s your first meal saved.'] }
const RANK: SwitchPoint = { b: 'Your favourite dishes, in order.', text: 'After a few meals, Makan shows you two and asks which you’d order again. Your answers build your list of top dishes.' }
const UNPAID: SwitchPoint = { b: 'No paid suggestions.', text: 'Restaurants can’t pay to have a dish suggested.' }
const CHECK = `Written by the Makan team. Last checked on {date}. If something here is wrong, email ${SUPPORT_EMAIL}.`

export const beliAlternative: SwitchCopy = {
  metaTitle: 'Beli alternative: start with one food photo | Makan',
  metaDescription: 'Switch to Makan, a free app that keeps the dish, the photo and the restaurant together. It works from your first meal, with no invites. iPhone and Android.',
  title: 'Switching from Beli? Start with one photo.',
  lede: 'Makan keeps the dish, the photo and the restaurant together.',
  under: LOCATION.en,
  why: {
    h: 'Why move to Makan',
    points: [
      { b: 'It remembers what you ordered.', text: 'Go back to a restaurant and look up the dish you liked last time.' },
      RANK,
      { b: 'It works on your own.', text: 'Your list is made from your own meals, so it’s useful wherever your friends are. You don’t have to invite anyone.' },
      { b: 'Your contacts stay yours.', text: 'Makan doesn’t ask for your contacts or your phone number to join.' },
      UNPAID,
    ],
  },
  start: { ...START, limit: `Beli lists can’t be imported, so begin with the meals you’d order again. ${PUBLIC.en}` },
  checked: CHECK,
  mark: 'Beli is a trademark of Beli Technologies, Inc. Makan is not affiliated with, endorsed by or sponsored by Beli.',
}

export const letterboxdForFood: SwitchCopy = {
  metaTitle: 'Want a Letterboxd for food? Try Makan',
  metaDescription: 'Log what you eat out on Makan: the photo, the dish and the restaurant. Find it again by month and see your top dishes in order. Free on iPhone and Android.',
  title: 'Want a Letterboxd for food? Try Makan.',
  lede: 'Log the dish, the photo and the restaurant in one place.',
  under: LOCATION.en,
  why: {
    h: 'Why log it on Makan',
    points: [
      { b: 'You’ll know what it was called.', text: 'The name of the dish stays with the photo, so you can order it again.' },
      { b: 'Every month has its meals.', text: 'Scroll back through what you ate, and where.' },
      { ...RANK, text: `${RANK.text} There are no stars to give.` },
      { b: 'It works from meal one.', text: 'Your log is made from your own meals. You don’t need anyone else on it.' },
    ],
  },
  start: { ...START, limit: PUBLIC.en },
  checked: CHECK,
  mark: 'Letterboxd is a trademark of its owner. Makan is not affiliated with, endorsed by or sponsored by Letterboxd.',
}

const DETIK = 'https://finance.detik.com/berita-ekonomi-bisnis/d-6561477/zomato-tutup-di-indonesia'

/** The Bahasa Indonesia is a draft until a fluent reader has checked it (Devon, 22 Dec 2026). */
export const zomatoIndonesia: Record<'en' | 'id', SwitchCopy> = {
  en: {
    metaTitle: 'Zomato closed in Indonesia. Keep your meals on Makan',
    metaDescription: 'Used Zomato in Indonesia? Keep the photo, the dish and the restaurant together on Makan, from your first meal. Free on iPhone and Android.',
    title: 'Used Zomato in Indonesia? Start again on Makan.',
    lede: 'Keep the dish, the photo and the restaurant together.',
    under: LOCATION.en,
    why: {
      h: 'Why start on Makan',
      points: [
        { b: 'You’ll remember which soto it was.', text: 'The name of the dish and the restaurant stay with your photo.' },
        RANK,
        { b: 'It works from meal one.', text: 'Your list is made from your own meals. You don’t have to invite anyone.' },
        UNPAID,
      ],
    },
    start: { ...START, limit: `Old Zomato reviews can’t be moved over, so your photos are the quickest way in. ${PUBLIC.en}` },
    source: { before: 'Zomato closed in Indonesia in early 2023, as ', text: 'detikFinance reported', href: DETIK, after: '.' },
    checked: CHECK,
    mark: 'Zomato is a trademark of its owner. Makan is not affiliated with, endorsed by or sponsored by Zomato.',
  },
  id: {
    metaTitle: 'Pengganti Zomato untuk mencatat makananmu | Makan',
    metaDescription: 'Dulu pakai Zomato? Simpan foto, nama menu, dan restorannya di Makan, mulai dari makanan pertamamu. Aplikasinya gratis, untuk iPhone dan Android.',
    title: 'Dulu pakai Zomato? Mulai lagi di Makan.',
    lede: 'Foto, nama menu, dan restorannya tersimpan jadi satu.',
    under: LOCATION.id,
    why: {
      h: 'Kenapa mulai di Makan',
      points: [
        { b: 'Kamu ingat soto yang mana.', text: 'Nama menu dan restorannya tersimpan bersama fotomu.' },
        { b: 'Menu favoritmu jadi berurutan.', text: 'Setelah beberapa makanan, Makan menunjukkan dua dan bertanya mana yang mau kamu pesan lagi. Jawabanmu membentuk daftar menu favoritmu.' },
        { b: 'Berguna sejak makanan pertama.', text: 'Daftarnya dari makananmu sendiri. Kamu nggak perlu undang siapa-siapa.' },
        { b: 'Saran nggak bisa dibeli.', text: 'Restoran nggak bisa membayar supaya menunya disarankan.' },
      ],
    },
    start: {
      h: 'Mulai dari foto yang sudah ada',
      steps: ['Unduh Makan dan buat akun.', 'Pilih foto makanan dari 12 bulan terakhir.', 'Tulis nama menunya dan pilih restorannya. Makanan pertamamu tersimpan.'],
      limit: `Ulasan lama dari Zomato nggak bisa dipindahkan, jadi paling cepat mulai dari fotomu. ${PUBLIC.id}`,
    },
    source: { before: 'Zomato tutup di Indonesia pada awal 2023, menurut ', text: 'laporan detikFinance', href: DETIK, after: '.' },
    checked: `Ditulis oleh tim Makan. Terakhir dicek pada {date}. Kalau ada yang keliru, email ${SUPPORT_EMAIL}.`,
    mark: 'Zomato adalah merek dagang milik pemiliknya. Makan tidak berafiliasi dengan, tidak didukung oleh, dan tidak disponsori oleh Zomato.',
  },
}
