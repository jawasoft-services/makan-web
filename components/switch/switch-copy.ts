import { SUPPORT_EMAIL } from '@/lib/support'

/**
 * Pages for people looking for a replacement for another app (Devon, 22 Dec 2026: "Build the pages").
 * Rules for this copy:
 * - Say what Makan does and does not do. About another app, state only what its own listing or a linked news report says.
 *   No complaints about it, no comparison table: comparative advertising needs a lawyer first (counsel, 15 Dec 2026).
 * - Never suggest a partnership. Every page ends with its trade mark line; Beli's is the approved W6 wording.
 * - CHECKED is the day a person last checked every claim. Change it only after checking again.
 *
 * LOCATION is true of the app today. When the app lets people start without sharing their location (munchies-rn PR 623)
 * and that version is live, change it here and in the privacy policy's section 13.
 */
export const CHECKED = '2026-12-22'

const LOCATION = {
  en: 'For now, it needs your location before you can start.',
  id: 'Untuk sekarang, Makan perlu akses lokasi sebelum kamu bisa mulai.',
}

export type SwitchSection = { h: string; p?: readonly string[]; list?: readonly string[]; link?: { before: string; text: string; href: string; after: string } }
export type SwitchCopy = { metaTitle: string; metaDescription: string; title: string; lede: string; sections: readonly SwitchSection[]; checked: string; mark: string }

export const beliAlternative: SwitchCopy = {
  metaTitle: 'Beli alternative: a free food diary, no invites needed | Makan',
  metaDescription: 'Makan is a free food diary for iPhone and Android. You don’t have to invite anyone. See what it does, and when Beli suits you better.',
  title: 'Looking for a Beli alternative?',
  lede: 'Makan is a free food diary. You don’t have to invite anyone to use it.',
  sections: [
    {
      h: 'Which one suits you',
      p: [
        'We make Makan, so read this with that in mind.',
        'Beli’s App Store line is “Your top restaurants, ranked”. If your friends are on it and you like ranking places, stay there. It’s much bigger than Makan.',
        'Makan is for remembering the meal. You save a photo with the dish and the restaurant, and it goes in a diary sorted by month.',
      ],
    },
    {
      h: 'What Makan asks you for',
      list: [
        'It needs an account, with your name, a username and the year you were born.',
        LOCATION.en,
        'It doesn’t ask for your phone number or your contacts.',
      ],
    },
    {
      h: 'How you find your favourites',
      p: ['Once you’ve saved a few meals, Makan shows you two of them and asks which you’d eat again first. Your answers put your own dishes in order. There’s no score out of ten.'],
    },
    {
      h: 'Where Makan falls short',
      p: ['We’re small. Most restaurants on Makan have only a few meals, and many don’t have a suggested dish yet. If you want lots of reviews before you book, use something bigger.'],
    },
    {
      h: 'Can I bring my Beli list?',
      p: ['Not today. You can add meals from photos already on your phone, as long as they’re less than a year old.'],
    },
  ],
  checked: `Written by the Makan team. Last checked on {date}. If something here is wrong, email ${SUPPORT_EMAIL}.`,
  mark: 'Beli is a trademark of Beli Technologies, Inc. Makan is not affiliated with, endorsed by or sponsored by Beli.',
}

export const letterboxdForFood: SwitchCopy = {
  metaTitle: 'A Letterboxd for food? Try a food diary | Makan',
  metaDescription: 'Makan is a free diary for the meals you eat out. Save a photo, the dish and the restaurant, then find it again by month. No star ratings.',
  title: 'Is there a Letterboxd for food?',
  lede: 'Makan is a free diary for meals, the way other apps are a diary for films.',
  sections: [
    {
      h: 'Why keep one',
      p: [
        'You had something good and you took a photo. Three months later you can’t remember what it was called.',
        'Makan keeps the photo with the dish and the restaurant, sorted by month. Next time you’re there, you can look up what you had.',
      ],
    },
    {
      h: 'No stars',
      p: ['Makan shows you two of your own meals and asks which you’d eat again first. Keep answering and you get your top dishes, in order.'],
    },
    {
      h: 'Before you download it',
      list: [
        'It’s free, on iPhone and Android.',
        LOCATION.en,
        'We’re small. Come for your own diary first, because most restaurants have only a few meals from other people.',
      ],
    },
    {
      h: 'If you’d rather rank restaurants',
      link: { before: 'Beli does that. We’ve written down ', text: 'when Beli suits you better, and when Makan does', href: '/beli-alternative', after: '.' },
    },
  ],
  checked: `Written by the Makan team. Last checked on {date}. If something here is wrong, email ${SUPPORT_EMAIL}.`,
  mark: 'Letterboxd is a trademark of its owner. Makan is not affiliated with, endorsed by or sponsored by Letterboxd.',
}

/** The Bahasa Indonesia is a draft until a fluent reader has checked it (Devon, 22 Dec 2026). */
export const zomatoIndonesia: Record<'en' | 'id', SwitchCopy> = {
  en: {
    metaTitle: 'Zomato closed in Indonesia. Keep your meals on Makan',
    metaDescription: 'Zomato has closed in Indonesia. Makan is a free app for keeping photos of what you ate, with the dish and the restaurant. iPhone and Android.',
    title: 'Did you use Zomato in Indonesia?',
    lede: 'Zomato closed here in early 2023. If you used it to remember where you’d eaten, you can start again on Makan.',
    sections: [
      {
        h: 'How it works',
        p: ['Take a photo, write the dish and pick the restaurant. Your meals are kept by month, so next month you still know which soto was the good one.'],
      },
      {
        h: 'What Makan doesn’t do',
        list: [
          'It doesn’t deliver food or book tables.',
          'It can’t bring over your old Zomato reviews.',
          'It has few restaurants in Jakarta and Bali so far. To find somewhere new, Google Maps still has more.',
        ],
      },
      {
        h: 'Before you download it',
        list: ['It’s free, on iPhone and Android.', LOCATION.en, 'Restaurants can’t pay to have a dish suggested.'],
      },
      {
        h: 'When did Zomato close?',
        link: { before: 'Indonesian news sites reported it in early 2023. You can read ', text: 'detikFinance’s report, in Indonesian', href: 'https://finance.detik.com/berita-ekonomi-bisnis/d-6561477/zomato-tutup-di-indonesia', after: '.' },
      },
    ],
    checked: `Written by the Makan team. Last checked on {date}. If something here is wrong, email ${SUPPORT_EMAIL}.`,
    mark: 'Zomato is a trademark of its owner. Makan is not affiliated with, endorsed by or sponsored by Zomato.',
  },
  id: {
    metaTitle: 'Pengganti Zomato di Indonesia untuk mencatat makanan | Makan',
    metaDescription: 'Zomato sudah tutup di Indonesia. Makan adalah aplikasi untuk menyimpan foto makananmu, lengkap dengan nama menu dan restorannya. iPhone dan Android.',
    title: 'Dulu pakai Zomato?',
    lede: 'Zomato tutup di Indonesia pada awal 2023. Kalau dulu kamu memakainya untuk mengingat tempat makan, sekarang kamu bisa mulai lagi di Makan.',
    sections: [
      {
        h: 'Caranya',
        p: ['Foto makananmu, tulis nama menunya, lalu pilih restorannya. Semuanya tersimpan per bulan. Bulan depan kamu masih tahu soto mana yang enak itu.'],
      },
      {
        h: 'Yang belum bisa di Makan',
        list: [
          'Makan tidak mengantar makanan dan tidak menerima pesanan meja.',
          'Ulasan lamamu di Zomato tidak bisa dipindahkan ke sini.',
          'Restoran di Jakarta dan Bali masih sedikit. Untuk mencari tempat baru, Google Maps masih lebih lengkap.',
        ],
      },
      {
        h: 'Sebelum mengunduh',
        list: ['Aplikasinya gratis, untuk iPhone dan Android.', LOCATION.id, 'Restoran tidak bisa membayar supaya menunya disarankan.'],
      },
      {
        h: 'Kapan Zomato tutup?',
        link: { before: 'Beritanya muncul pada awal 2023. Kamu bisa membaca ', text: 'laporan detikFinance', href: 'https://finance.detik.com/berita-ekonomi-bisnis/d-6561477/zomato-tutup-di-indonesia', after: '.' },
      },
    ],
    checked: `Ditulis oleh tim Makan. Terakhir dicek pada {date}. Kalau ada yang keliru, email ${SUPPORT_EMAIL}.`,
    mark: 'Zomato adalah merek dagang milik pemiliknya. Makan tidak berafiliasi dengan, tidak didukung oleh, dan tidak disponsori oleh Zomato.',
  },
}
