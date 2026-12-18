/**
 * The app screens on the For restaurants page (Devon, 16 Dec 2026: plan and words approved,
 * analysis/website-positioning-20261215/partner-pro-20261216). Every word on a screen is the app's own, copied from
 * munchies-rn localization/resources/{en,id}.json (`team.*` and `ownerDashboard.*`), so the page shows what an owner
 * sees in Makan. The data is a sample: "Sample Kitchen" and sample names, never a real venue with invented activity,
 * and every picture carries "Illustration. Sample names." The UK page shows UK dishes; the Bahasa page and the
 * English Bali page show an Indonesian sample with no pork.
 */

export type AppWords = {
  sayThanksTitle: string; cameBack: string; from: string; limitLine: string; send: string
  sentTitle: string; sentBody: string; done: string; saysThanks: string; seeRestaurant: string; turnOff: string; neverAte: string
  planPro: string; planFree: string; periods: [string, string, string]; people: string; heroThisMonth: string; changeUp: string
  thisMonth: string; regulars: string; newRegulars: string; cameBackRow: string; eatOrYeet: string; fromPicks: string; inTen: string
  sayThanks: string; regularsTitle: string; visits: string; newThisWeek: string; dishesTitle: string; posts: string
  saves: string; cravings: string; countUp: string
}

export const APP_WORDS: Record<'en' | 'id', AppWords> = {
  en: {
    sayThanksTitle: 'Say thanks to {name}', cameBack: '{name} came back this week.', from: 'From {name} at {place}',
    limitLine: 'One thank-you a month for each regular. Never for a review or a save.', send: 'Send',
    sentTitle: 'Sent to {name}', sentBody: '{name} will see it in Makan.', done: 'Done', saysThanks: '{name} says thanks',
    seeRestaurant: 'See the restaurant', turnOff: 'Turn off messages from {place}', neverAte: 'I haven’t eaten here',
    planPro: 'Pro', planFree: 'Free', periods: ['This month', 'Last month', '3 months'], people: '{count} people',
    heroThisMonth: 'on Makan ate here this month', changeUp: '+{count} vs last month', thisMonth: 'This month',
    regulars: 'Regulars', newRegulars: '{count} new', cameBackRow: 'Came back after you said thanks', eatOrYeet: 'Eat or Yeet',
    fromPicks: 'from {count} picks', inTen: '{count} in 10', sayThanks: 'Say thanks to {name}', regularsTitle: 'YOUR REGULARS',
    visits: '@{username} · {count} visits', newThisWeek: 'new this week', dishesTitle: 'YOUR DISHES', posts: '{count} posts',
    saves: 'Saves to Want to try', cravings: 'Cravings for your dishes', countUp: '+{count}',
  },
  id: {
    sayThanksTitle: 'Ucapkan terima kasih ke {name}', cameBack: '{name} datang lagi minggu ini.', from: 'Dari {name} di {place}',
    limitLine: 'Satu ucapan terima kasih sebulan untuk tiap pelanggan tetap. Bukan imbalan ulasan atau karena tempatmu disimpan.',
    send: 'Kirim', sentTitle: 'Terkirim ke {name}', sentBody: '{name} akan melihatnya di Makan.', done: 'Selesai',
    saysThanks: '{name} berterima kasih', seeRestaurant: 'Lihat restoran', turnOff: 'Matikan pesan dari {place}',
    neverAte: 'Aku belum pernah makan di sini', planPro: 'Pro', planFree: 'Gratis', periods: ['Bulan ini', 'Bulan lalu', '3 bulan'],
    people: '{count} orang', heroThisMonth: 'pengguna Makan makan di sini bulan ini', changeUp: '+{count} vs bulan lalu',
    thisMonth: 'Bulan ini', regulars: 'Pelanggan tetap', newRegulars: '{count} baru', cameBackRow: 'Kembali setelah kamu berterima kasih',
    eatOrYeet: 'Eat or Yeet', fromPicks: 'dari {count} pilihan', inTen: '{count} dari 10', sayThanks: 'Ucapkan terima kasih ke {name}',
    regularsTitle: 'PELANGGAN TETAPMU', visits: '@{username} · {count} kunjungan', newThisWeek: 'baru minggu ini',
    dishesTitle: 'HIDANGANMU', posts: '{count} postingan', saves: 'Disimpan ke Ingin Dicoba', cravings: 'Cravings hidanganmu',
    countUp: '+{count}',
  },
}

export type Sample = {
  place: string; owner: string; regular: string
  /** What the owner typed: the approved boards' note (own-k1), in English on both boards. */
  note: string
  regulars: { name: string; username: string; visits: number; isNew?: boolean }[]
  dishes: { name: string; posts: number; score: number }[]
}

// Devon, 17 Dec 2026: the sample note sells recognition and status, never a free dish ("we know your name, skip the
// queue, come say hi at the bar, ask for Ellie"). English on the UK and Bali pages; Bahasa on the Bahasa page.
const NOTE = (name: string, owner: string) => `We know your name now, ${name}. Next time, skip the queue and come say hi at the bar. Ask for ${owner}.`
const NOTE_ID = (name: string, owner: string) => `Kami sudah hafal namamu, ${name}. Lain kali nggak usah antre, langsung sapa kami di bar ya. Cari ${owner}.`

/** UK: the approved mockup (mock/index.html). */
const UK: Sample = {
  place: 'Sample Kitchen', owner: 'Ellie', regular: 'Priya', note: NOTE('Priya', 'Ellie'),
  regulars: [{ name: 'Hannah', username: 'hannah', visits: 4 }, { name: 'Tom', username: 'tom', visits: 2 }, { name: 'Priya', username: 'priya', visits: 2, isNew: true }],
  dishes: [{ name: 'Sunday roast', posts: 18, score: 7 }, { name: 'Fish and chips', posts: 12, score: 6 }, { name: 'Sticky toffee pudding', posts: 9, score: 5 }, { name: 'Steak and ale pie', posts: 6, score: 4 }],
}

/** Indonesia: the Bahasa boards' names (own-k1, dash-pro: Sari, Komang, Dewi, Rina) at Sample Kitchen, no pork. */
const INDONESIA: Sample = {
  place: 'Sample Kitchen', owner: 'Komang', regular: 'Sari', note: NOTE('Sari', 'Komang'),
  regulars: [{ name: 'Dewi', username: 'dewi', visits: 4 }, { name: 'Rina', username: 'rina', visits: 2 }, { name: 'Sari', username: 'sari', visits: 2, isNew: true }],
  dishes: [{ name: 'Nasi goreng udang', posts: 18, score: 7 }, { name: 'Sate ayam', posts: 12, score: 6 }, { name: 'Bubur ayam', posts: 9, score: 5 }, { name: 'Mie goreng', posts: 6, score: 4 }],
}

export const sampleFor = (region: 'london' | 'jakarta' | 'bali'): Sample =>
  region === 'london' ? UK : region === 'jakarta' ? { ...INDONESIA, note: NOTE_ID('Sari', 'Komang') } : INDONESIA

/** Fills `{key}` placeholders. */
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''))
