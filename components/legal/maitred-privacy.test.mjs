import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'

function load(file) {
  const exports = {}
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
  runInNewContext(code, { exports, require(id) {
    if (id === 'react/jsx-runtime') return jsx
    if (id === 'next/link') return { default: 'a' }
    if (id === '@/components/legal/MaitredPrivacyDisclosure') return load('components/legal/MaitredPrivacyDisclosure.tsx')
    if (id === '@/components/legal/PrivacyPolicyId') return load('components/legal/PrivacyPolicyId.tsx')
    if (id === '@/components/SiteSchema' || id === '@/components/Footer' || id === '@/components/PlayfulArrow') return { default: () => null }
    if (id === '@/components/utility.module.css') return { default: {} }
    if (id === '@/lib/site-metadata') return { createPageMetadata: value => value }
    throw new Error(`Unexpected dependency: ${id}`)
  } })
  return exports
}

for (const locale of ['en', 'id']) {
  test(`${locale}: complete policy renders the public-role disclosure and real controls`, async () => {
    const Page = load('app/[locale]/privacy-policy/page.tsx').default
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale }) }))
    assert.equal((html.match(/id="maitred-visibility"/g) || []).length, 1)
    assert.ok(html.includes('mailto:support@makanofficial.com'))
    const disclosure = html.slice(html.indexOf('id="maitred-visibility"'), html.indexOf('</div>', html.indexOf('id="maitred-visibility"')))
    for (const phrase of locale === 'en'
      ? ['without signing in', 'only when you publish', 'Friends-only meals can count', 'five minutes', 'staff recognise you is separate', 'while signed out', 'saved meals stay']
      : ['tanpa masuk ke akun', 'hanya muncul, di Aplikasi maupun di situs kami, saat kamu menerbitkannya', 'Makanan hanya-teman dapat dihitung', 'lima menit', 'staf restoran mengenalimu bersifat terpisah', 'Pemblokiran dalam aplikasi', 'makanan tersimpan tetap']) assert.ok(disclosure.includes(phrase), phrase)
    assert.match(html, locale === 'en' ? /Public Maître d’ cards \(section 5\)/ : /Kartu publik Maître d’ \(bagian 5\)/)
    assert.doesNotMatch(disclosure, /web-only switch|pengaturan khusus situs|immediately erase|langsung menghapus/)
    const faq = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')).MaitredPage.faqs[4]
    assert.match(faq.answer, locale === 'en' ? /only when you publish/ : /hanya muncul saat kamu menerbitkan/)
  })
}

// Section 5 holder box, first paragraph (EN and ID): the website shows a holder only as "A regular",
// without name or photo; people using the App see the name and photo. Approved word for word by Devon
// on 10 Dec 2026 ("Approve as written").
const approvedIntro = {
  en: 'Maître d’ is a public title at a restaurant. While you take part and hold the title, people using the App can see your Makan display name, profile photo if you have one, restaurant and title. On our website, anyone can see the title and restaurant without signing in, but you are shown only as “A regular”, without your name or photo. If you could be under 18, the App shows you only as “A regular” too, without your name or photo (section 12). Your usual order and any accompanying notes appear, in the App and on our website, only when you publish them. Holding a title does not publish an order for you.',
  id: 'Maître d’ adalah gelar publik di sebuah restoran. Selama kamu ikut serta dan memegang gelar, orang yang memakai Aplikasi dapat melihat nama tampilan Makan, foto profil jika ada, restoran, dan gelarmu. Di situs kami, siapa pun dapat melihat gelar dan restorannya tanpa masuk ke akun, tetapi kamu hanya ditampilkan sebagai “Pelanggan tetap”, tanpa nama atau foto. Jika kamu mungkin belum berusia 18 tahun, Aplikasi juga hanya menampilkanmu sebagai “Pelanggan tetap”, tanpa nama atau foto (bagian 12). Pesanan andalan dan catatan pendamping hanya muncul, di Aplikasi maupun di situs kami, saat kamu menerbitkannya. Memegang gelar tidak otomatis menerbitkan pesanan.',
}

for (const locale of ['en', 'id']) {
  test(`${locale}: holder box says the website shows a holder only as a regular, without name or photo (Devon, 10 Dec 2026)`, () => {
    const Box = load('components/legal/MaitredPrivacyDisclosure.tsx').default
    const html = renderToStaticMarkup(Box({ locale }))
    const intro = html.split('<p>')[1].split('</p>')[0]
    assert.equal(intro, renderToStaticMarkup(jsx.jsx('p', { children: approvedIntro[locale] })).slice(3, -4))
    assert.doesNotMatch(html, locale === 'en'
      ? /anyone can see your Makan display name/
      : /siapa pun dapat melihat nama tampilan Makan/)
  })
}

// /maitre-d FAQ "Who can see my profile and usual order?" (EN and ID): the website shows a holder only as
// "A regular", without name or photo; people using the App see the name, photo and title. Approved word for
// word by Devon on 11 Dec 2026 ("Approve as written"); the under-18 sentence on 24 Dec 2026 ("Accept all four").
const approvedFaq = {
  en: 'People using the App can see your Makan name, photo and title. On our website, anyone can see your title and restaurant, but you are shown only as “A regular”, without your name or photo. If you could be under 18, the App shows you only as “A regular” too. Your usual order appears only when you publish it. Meal history and visit counts stay off the card. Turn participation off in Makan to withdraw your title and order; your diary stays.',
  id: 'Orang yang memakai Aplikasi dapat melihat nama Makan, foto, dan gelarmu. Di situs kami, siapa pun dapat melihat gelar dan restoranmu, tetapi kamu hanya ditampilkan sebagai “Pelanggan tetap”, tanpa nama atau foto. Jika kamu mungkin belum berusia 18 tahun, Aplikasi juga hanya menampilkanmu sebagai “Pelanggan tetap”. Pesanan andalan hanya muncul saat kamu menerbitkannya. Riwayat makanan dan jumlah kunjungan tidak tampil di kartu. Matikan keikutsertaan Maître d’ di Makan untuk menarik gelar dan pesanan; diarimu tetap ada.',
}

for (const locale of ['en', 'id']) {
  test(`${locale}: Maître d’ FAQ says the website shows a holder only as a regular, without name or photo (Devon, 11 Dec 2026)`, () => {
    const faqs = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')).MaitredPage.faqs
    assert.equal(faqs[4].answer, approvedFaq[locale])
    for (const faq of faqs) assert.doesNotMatch(faq.answer, locale === 'en'
      ? /Anyone can see a current holder/
      : /Siapa pun dapat melihat nama Makan, foto/)
  })
}
