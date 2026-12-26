// RM20320 — the privacy policy matches what Makan now does with the taste picture, in both languages.
// Run: node --test components/legal/privacy-policy.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const english = readFileSync(new URL('../../app/[locale]/privacy-policy/page.tsx', import.meta.url), 'utf8')
const indonesian = readFileSync(new URL('./PrivacyPolicyId.tsx', import.meta.url), 'utf8')

const sectionNumbers = (source) => [...source.matchAll(/(?:<h2[^>]*>|Section title=")(\d{1,2})\. /g)].map((match) => Number(match[1]))
const page = (source) => source.replace(/\s+/g, ' ')

test('both languages have the same fifteen numbered sections', () => {
  const expected = Array.from({ length: 15 }, (_, index) => index + 1)
  assert.deepEqual(sectionNumbers(english), expected)
  assert.deepEqual(sectionNumbers(indonesian), expected)
})

test('the page serves the Indonesian text at /id and English everywhere else', () => {
  assert.match(english, /import PrivacyPolicyId from '@\/components\/legal\/PrivacyPolicyId'/)
  assert.match(english, /if \(locale === 'id'\) return <><PrivacyPolicyId \/>\{schema\}<\/>/)
  assert.match(english, /path: '\/id\/privacy-policy'/)
})

test('both carry the same date and the same update notes', () => {
  assert.match(english, /Last updated: 16 December 2026/)
  assert.match(indonesian, /Terakhir diperbarui: 16 Desember 2026/)
  for (const date of ['4 November 2026', '30 Agustus 2026', '6 September 2026']) assert.ok(indonesian.includes(date), date)
  for (const date of ['4 November 2026', '30 August 2026', '6 September 2026']) assert.ok(english.includes(date), date)
})

test('the taste picture is no longer described as private to the person alone, or as something to object to or switch off', () => {
  const en = page(english)
  assert.doesNotMatch(en, /shown only to you/i)
  assert.doesNotMatch(en, /shown to nobody but you/i)
  assert.doesNotMatch(en, /object to us building it/i)
  assert.doesNotMatch(en, /private picture of your taste \(section 2\.7\)\.\*\*/i)
  const id = page(indonesian)
  assert.doesNotMatch(id, /hanya ditampilkan kepadamu|hanya kepadamu/i)
  assert.doesNotMatch(id, /menolak kami menyusunnya/i)
})

test('both say what friends and the public can see, and that there is no setting', () => {
  const en = page(english)
  assert.match(en, /You agree on 4 of 6 dishes/)
  assert.match(en, /taste match with your friends/)
  assert.match(en, /public rankings/)
  assert.match(en, /no setting to switch it off/)
  assert.match(en, /Share my taste/)
  const id = page(indonesian)
  assert.match(id, /Kalian sepakat soal 4 dari 6 hidangan/)
  assert.match(id, /kecocokan selera dengan temanmu/)
  assert.match(id, /peringkat publik/)
  assert.match(id, /tidak ada pengaturan untuk mematikannya/)
  assert.match(id, /Bagikan seleraku/)
})

test('the taste picture rests on contract, not legitimate interests, in both languages', () => {
  const en = page(english)
  assert.match(en, /contract<\/strong> covers your account, the core features and the picture of your taste/)
  assert.doesNotMatch(en, /legitimate interests<\/strong> covers the private taste picture/)
  assert.doesNotMatch(en, /The private picture of your taste \(section 2\.7\)\.<\/strong>\{' '\} We rely on legitimate interests/)
  const id = page(indonesian)
  assert.match(id, /kontrak<\/strong> mencakup akunmu, fitur inti, serta gambaran seleramu/)
})

test('the Indonesian page is a translation, not a copy: no English policy sentences left in it', () => {
  const id = page(indonesian)
  for (const sentence of ['We do not sell personal data', 'Data controller', 'You must be at least 13', 'Your Rights', 'Privacy Policy']) {
    assert.ok(!id.includes(sentence), sentence)
  }
})

test('access, export and deletion rights stay in both languages', () => {
  assert.match(page(english), /ask for a copy of it/)
  assert.match(page(english), /deleted when you delete your account/)
  assert.match(page(indonesian), /meminta salinannya/)
  assert.match(page(indonesian), /dihapus saat kamu menghapus akunmu/)
})

// Grok j208669 P1: the Indonesian page must be reachable. proxy.ts sends every /id path that is not an
// Indonesian route to the English path, so the route has to be declared, and every link must follow it.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('/id/privacy-policy is a declared Indonesian route, not an English-only one', () => {
  assert.match(read('../../i18n/availability.ts'), /"\/privacy-policy",/)
  const check = read('../../scripts/check-i18n.mjs')
  assert.match(check, /'"\/privacy-policy"',\n  '"\/story"',/)
  assert.doesNotMatch(check.slice(check.indexOf('for (const englishOnlyPath')), /privacy-policy/)
})

test('every privacy link and the sitemap follow the language', () => {
  const localizedPolicyHref = /href=\{[^}]*localizePath\(locale, (['"])\/privacy-policy\1\)[^}]*\}/
  for (const path of [
    '../DeletionRequestPage.tsx',
    '../../app/[locale]/contact/ContactForm.tsx', '../../app/[locale]/support/page.tsx',
  ]) assert.match(read(path), localizedPolicyHref, path)
  // RM20773: the site footer builds every link with siteHref, which localizes through localizePath.
  assert.match(read('../site/SiteFooter.tsx'), /\[t\('privacy'\), '\/privacy-policy'\]/)
  assert.match(read('../site/SiteFooter.tsx'), /href=\{siteHref\(locale, path\)\}/)
  assert.match(read('../site/routes.ts'), /: localizePath\(locale, path\)/)
  assert.match(read('../../app/sitemap.ts'), /localized\("\/privacy-policy"/)
  assert.doesNotMatch(read('../../scripts/check-site-navigation.mjs'), /\['\/blog', '\/privacy-policy'/)
})

test('the Indonesian page links home to /id, and both name the counted meals', () => {
  const homeLink = indonesian.match(/<Link\s+href=(['"])\/id\1[^>]*>([\s\S]*?)<\/Link>/)?.[2]
  assert.equal(homeLink?.replace(/<[^>]+>/g, "").trim(), "Kembali ke beranda")
  assert.match(page(english), /counts only your public and friends-only meals/)
  assert.match(page(indonesian), /yang publik dan yang hanya-teman/)
})

test('the routing code (the one proxy.ts uses) accepts /id/privacy-policy', async () => {
  const { isIndonesianRoute } = await import('../../i18n/availability.ts')
  assert.equal(isIndonesianRoute('/id/privacy-policy'), true)
  assert.equal(isIndonesianRoute('/privacy-policy'), true)
  assert.equal(isIndonesianRoute('/id/tos'), false)
})

// Grok j208684: the sitemap helper must accept "yearly" (tsc and next build), the partner page links to the
// localized policy, and both languages say drinks are left out of the match.
test('the sitemap helper types "yearly", and the partner form links to the localized policy', () => {
  assert.match(read('../../app/sitemap.ts'), /changeFrequency: "weekly" \| "monthly" \| "yearly"/)
  const partner = read('../../app/[locale]/partner/PartnerForm.tsx')
  assert.match(partner, /href=\{localizePath\(locale, '\/privacy-policy'\)\}/)
  assert.doesNotMatch(partner, /href="\/privacy-policy"/)
  assert.match(partner, /href="\/tos"/)
})

test('both languages say drinks are left out of the match', () => {
  assert.match(page(english), /leaves out drinks/)
  assert.match(page(indonesian), /minuman tidak ikut/)
})

// Hosting/provider disclosure must follow the actual Firebase deployment.
test('both disclose Firebase hosting and conditional cookieless measurement without claiming no personal processing', () => {
 for (const source of [english, indonesian]) {
  assert.match(source, /Firebase App Hosting/)
  assert.match(source, /Google Analytics/)
  assert.match(source, /Do Not Track.*Global Privacy Control/s)
  assert.doesNotMatch(source, /Vercel Inc\.|Vercel Web Analytics/)
 }
})

// Cookie banner (Devon approved version f, 9 Dec 2026): the policy must match it.
test('both languages describe the cookie banner, the 12-month answer and how to change it', () => {
  assert.match(english, /we use them only\s+if you choose Allow/)
  assert.match(english, /Cookie settings at the bottom of every page/)
  assert.doesNotMatch(english, /we do not use analytics cookies/)
  assert.match(indonesian, /hanya memakainya bila kamu memilih Izinkan/)
  assert.match(indonesian, /Pengaturan cookie di bagian bawah setiap halaman/)
  assert.doesNotMatch(indonesian, /kami tidak memakai cookie analitik/)
})

// Business contacts: how Makan handles restaurant and hospitality prospects for partnership outreach (Devon, 1 Dec 2026).
test('both languages explain business-contact outreach, its basis, retention and the opt-out', () => {
  const en = page(english)
  assert.match(en, /<h2 id="legal-section-14">14\. Business Contacts<\/h2>/)
  assert.match(en, /public sources such as company websites, professional profiles and business filings/)
  assert.match(en, /Our legitimate interest is finding relevant restaurant partners/)
  assert.match(en, /delete inactive prospect records 90 days after our last contact/)
  assert.match(en, /object to direct marketing at any time/)
  const id = page(indonesian)
  assert.match(id, /<Section title="14\. Kontak Bisnis">/)
  assert.match(id, /sumber publik seperti situs web perusahaan/)
  assert.match(id, /Kepentingan yang sah kami adalah menemukan mitra restoran/)
  assert.match(id, /tidak aktif 90 hari setelah kontak terakhir kami/)
  assert.match(id, /menolak pemasaran langsung kapan saja/)
  for (const source of [english, indonesian]) assert.match(source, /href="https:\/\/ico\.org\.uk\/make-a-complaint\/"/)
})

test('both say a chosen photo\'s saved location can suggest the place, and that it goes to Google for place search', () => {
  const en = page(english)
  assert.match(en, /location saved in that photo to suggest the place where you ate/)
  assert.match(en, /your device&apos;s location, or the location saved in a photo you choose to post, are sent to Google/)
  assert.doesNotMatch(en, /your approximate location are sent to Google/)
  const id = page(indonesian)
  assert.match(id, /lokasi yang tersimpan di foto itu untuk menyarankan tempat kamu makan/)
  assert.match(id, /lokasi perangkatmu, atau lokasi yang tersimpan di foto yang kamu pilih untuk diposting, dikirim ke Google/)
  assert.doesNotMatch(id, /perkiraan lokasimu dikirim ke Google/)
})

test('every new post is public; older friends-only first meals keep their audience (Devon, 10 Dec 2026)', () => {
  const en = page(english)
  assert.match(en, /Every meal you post on Makan is public\. Other people/)
  assert.match(en, /A meal shared that way keeps that audience/)
  assert.doesNotMatch(en, /one exception/i)
  assert.doesNotMatch(en, /audience you cho/i)
  assert.doesNotMatch(en, /chosen audience/i)
  const id = page(indonesian)
  assert.match(id, /Setiap makanan yang kamu posting di Makan bersifat publik\. Orang lain/)
  assert.match(id, /tetap pada audiens tersebut/)
  assert.doesNotMatch(id, /pengecualian yang dijelaskan/i)
  assert.doesNotMatch(id, /audiens (yang kamu pilih|pilihanmu)/i)
})

test('both describe what restaurants see of their regulars, its basis and the off switch (Devon, 10 Dec 2026)', () => {
  const en = page(english)
  assert.match(en, /<h3>Restaurants you eat at often<\/h3>/)
  assert.match(en, /Showing regulars to restaurants \(section 5\)/)
  assert.match(en, /can also arrive as a phone notification, which waits until your quiet hours end/)
  assert.doesNotMatch(en, /not sent as phone alerts/)
  assert.match(en, /Let venues see my profile/)
  const id = page(indonesian)
  assert.match(id, /<h3>Restoran yang sering kamu kunjungi<\/h3>/)
  assert.match(id, /Menampilkan pelanggan tetap kepada restoran \(bagian 5\)/)
  assert.match(id, /yang menunggu sampai jam tenangmu selesai/)
  assert.match(id, /Izinkan tempat melihat profilku/)
})

test('app analytics before sign-in is described without the word anonymous (Devon, 10 Dec 2026, card 5)', () => {
  const en = page(english)
  assert.match(en, /Before you sign in, the App counts which welcome, sign-up, sign-in and password-reset screens are opened/)
  assert.match(en, /not linked to an account, name, email or advertising ID/)
  assert.doesNotMatch(en, /on by default on this device once you are signed in/)
  assert.doesNotMatch(en, /anonymous/i)
  const id = page(indonesian)
  assert.match(id, /Sebelum kamu masuk, Aplikasi menghitung layar sambutan, daftar, masuk, dan atur ulang kata sandi/)
  assert.match(id, /tidak dikaitkan dengan akun, nama, email, atau ID iklan/)
  assert.doesNotMatch(id, /anonim(?!kan)/i)
})

test('people who could be under 18 are kept out of regulars, messages, the website and share cards, and unnamed on the Maître d’ board (Devon, 10 Dec 2026, R1)', () => {
  const en = page(english)
  assert.match(en, /Most of Makan works the same for everyone\. If a year you give means you could be under 18, some things are different, in every country: restaurants/)
  assert.match(en, /restaurants never see your profile in their list of regulars and cannot send you messages/)
  assert.match(en, /your profile does not appear on Makan&apos;s website/)
  // Maître d' board clause: Devon "Yes, anonymise (Rec.)", exact words "Approve as written (Rec.)", 10 Dec 2026.
  // Own-card sharing clause: Devon "Approve the new words (Rec.)", 11 Dec 2026 (counsel section 12).
  assert.match(en, /your meals and name are used on cards made for sharing outside the App only when you share them yourself; and where the App shows a restaurant&apos;s Maître d’ and regulars, you appear as &ldquo;A regular&rdquo;, without your name or photo\. Everything else this policy says/)
  // Surface 5 (a friend's Taste Match card) is not built, so its clause was dropped before publishing.
  assert.doesNotMatch(en, /Taste Match card does not show your name/)
  assert.match(en, /Restaurants never see people who could be under 18 in their list of regulars \(section 12\)\./)
  assert.doesNotMatch(en, /From 13, everyone gets the same Makan/)
  assert.doesNotMatch(en, /We do not treat people aged 13 to 17 differently/)
  const id = page(indonesian)
  assert.match(id, /Sebagian besar fitur Makan berfungsi dengan cara yang sama untuk semua orang\. Jika tahun lahir yang kamu berikan berarti kamu mungkin belum berusia 18 tahun, ada beberapa hal yang berbeda, di negara mana pun: restoran/)
  assert.match(id, /restoran tidak pernah melihat profilmu di daftar pelanggan tetapnya dan tidak bisa mengirimimu pesan/)
  assert.match(id, /profilmu tidak muncul di situs web Makan/)
  assert.match(id, /makanan serta namamu hanya dipakai di kartu yang dibuat untuk dibagikan ke luar Aplikasi jika kamu sendiri yang membagikannya; dan di bagian Aplikasi yang menampilkan Maître d’ dan pelanggan tetap sebuah restoran, kamu tampil sebagai &ldquo;Pelanggan tetap&rdquo;, tanpa nama atau foto\. Semua hal lain yang dijelaskan/)
  assert.doesNotMatch(id, /kartu Taste Match milik temanmu tidak menampilkan namamu/)
  assert.match(id, /Restoran tidak pernah melihat pengguna yang mungkin belum berusia 18 tahun di daftar pelanggan tetapnya \(bagian 12\)\./)
  assert.doesNotMatch(id, /semua orang mendapatkan Makan yang sama/)
  assert.doesNotMatch(en, /your meals and name are not used on cards/)
  assert.doesNotMatch(id, /namamu tidak dipakai di kartu/)
})

test('before-sign-in counts name every kind of event the App sends (counsel section 9, Devon, 11 Dec 2026; first-run screens and sign-in problems, counsel and Devon, 16 Dec 2026)', () => {
  const en = page(english).replace(/\s+/g, ' ')
  assert.ok(en.includes('Before you sign in, the App counts which welcome, sign-up, sign-in and password-reset screens are opened, and which first-run screens are opened: &ldquo;Where are you eating?&rdquo;, the &ldquo;Which would you order?&rdquo; rounds and the dish it suggests to you. It also counts which of their main buttons are pressed, whether the username check could not run, whether sign-up finishes and, if a sign-in does not work, the kind of problem, such as a wrong code, no connection or a cancelled sign-in. These counts never include your email address, any code, which dishes you were shown or picked, or your location. They use the app-instance identifier and are not linked to an account, name, email or advertising ID.'))
  const id = page(indonesian).replace(/\s+/g, ' ')
  assert.ok(id.includes('Sebelum kamu masuk, Aplikasi menghitung layar sambutan, daftar, masuk, dan atur ulang kata sandi mana yang dibuka, serta layar awal mana yang dibuka: &ldquo;Kamu makan di mana?&rdquo;, ronde &ldquo;Mana yang mau kamu pesan?&rdquo;, dan hidangan yang disarankan untukmu. Aplikasi juga menghitung tombol utama mana yang ditekan, apakah pemeriksaan nama pengguna gagal berjalan, apakah pendaftaran selesai, dan, jika masuk tidak berhasil, jenis masalahnya, misalnya kode salah, tidak ada koneksi, atau masuk dibatalkan. Hitungan ini tidak pernah menyertakan alamat emailmu, kode apa pun, hidangan mana yang ditampilkan atau kamu pilih, atau lokasimu. Hitungan ini memakai pengenal instans aplikasi dan tidak dikaitkan dengan akun, nama, email, atau ID iklan.'))
})

test('section 2.4 discloses the saved camera location and the first-visit Maître d’ check (counsel section 16, Devon, 18 Dec 2026)', () => {
  const en = page(english)
  assert.ok(en.includes('We use your location to provide these features at the time you use them. When you take a meal photo with the App&apos;s camera and tag a restaurant, we also save your device&apos;s location at that moment with the meal. No other user can see it. We use it to place the restaurant correctly on the map and, before a Maître d’ title is given after a first visit, to check that the photo was taken there; that check uses only a yes or no. It is deleted with the meal or with your account. We do not use it to track where you go.'))
  assert.doesNotMatch(en, /do not build a history of your movements/)
  const id = page(indonesian)
  assert.ok(id.includes('Kami memakai lokasimu untuk menyediakan fitur ini pada saat kamu menggunakannya. Saat kamu memotret makanan dengan kamera Aplikasi dan menandai restoran, kami juga menyimpan lokasi perangkatmu saat itu bersama makanan tersebut. Pengguna lain tidak bisa melihatnya. Kami memakainya untuk menempatkan restoran dengan tepat di peta dan, sebelum gelar Maître d’ diberikan setelah kunjungan pertama, untuk memastikan foto itu diambil di sana; pemeriksaan itu hanya memakai jawaban ya atau tidak. Lokasi ini dihapus bersama makanannya atau bersama akunmu. Kami tidak memakainya untuk melacak ke mana kamu pergi.'))
  assert.doesNotMatch(id, /tidak menyusun riwayat perjalananmu/)
})

test('under-18 website line names the table-invite exception (counsel section 12b, Devon, 11 Dec 2026)', () => {
  const en = page(english)
  assert.ok(en.includes("your profile does not appear on Makan&apos;s website, except your name and photo on a table invite you share yourself, and your meals and name are used on cards made for sharing outside the App only when you share them yourself;"))
  const id = page(indonesian)
  assert.ok(id.includes('profilmu tidak muncul di situs web Makan, kecuali nama dan fotomu di undangan meja yang kamu bagikan sendiri, dan makanan serta namamu hanya dipakai di kartu yang dibuat untuk dibagikan ke luar Aplikasi jika kamu sendiri yang membagikannya;'))
})

test('18+ in Indonesia, 13+ elsewhere, in both languages and in the terms (Devon, 22 and 24 Dec 2026)', () => {
  const en = page(english).replace(/\s+/g, ' ')
  for (const line of [
    'Makan is for people aged 13 and over. In Indonesia, it is for people aged 18 and over.',
    'In Indonesia, we accept you from the year you turn 19, because a year alone does not show that you are already 18.',
    'We use the Indonesian rule if your phone&apos;s region is Indonesia or its clock is set to an Indonesian time zone.',
    'In Indonesia, we count how many times a day we turn someone away. The count has no name, account or birth year in it.',
    'If the account belongs to someone under 13, or to someone under 18 in Indonesia, we will delete it.',
    'If you already have an account and your phone&apos;s region is Indonesia, we ask for your year of birth again. We keep the first year you gave, your latest answer, and the answer that makes you youngest.',
  ]) assert.ok(en.includes(line), line)
  assert.doesNotMatch(en, /You cannot make an account if you are under 13/)
  const id = page(indonesian).replace(/\s+/g, ' ')
  for (const line of [
    'Di Indonesia, Makan untuk orang berusia 18 tahun ke atas.',
    'Di Indonesia, kami menerimamu mulai tahun kamu berulang tahun ke-19',
    'Kami memakai aturan Indonesia jika wilayah ponselmu adalah Indonesia atau jamnya memakai zona waktu Indonesia.',
    'Hitungan itu tidak berisi nama, akun, atau tahun lahir.',
    'atau di bawah 18 tahun di Indonesia, kami akan menghapusnya.',
    'Jika kamu sudah punya akun dan wilayah ponselmu adalah Indonesia, kami menanyakan tahun lahirmu lagi. Kami menyimpan tahun yang pertama kamu berikan, jawaban terbarumu, dan jawaban yang berarti usiamu paling muda.',
  ]) assert.ok(id.includes(line), line)
  const terms = readFileSync(new URL('../../app/[locale]/tos/page.tsx', import.meta.url), 'utf8').replace(/\s+/g, ' ')
  assert.ok(terms.includes('You must be at least 13 years old to use the Services. In Indonesia, you must be at least 18.'))
  assert.ok(terms.includes('Kamu harus berusia minimal 13 tahun untuk menggunakan Layanan. Di Indonesia, kamu harus berusia minimal 18 tahun.'))
})
