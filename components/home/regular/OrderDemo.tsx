/* eslint-disable @next/next/no-img-element -- these are pre-rendered, transparent Three.js planes */
import { getTranslations } from 'next-intl/server'
import StudioScene from './StudioScene'
import styles from './OrderDemo.module.css'

const base = '/regular/kendal/'
const width = 428
const height = 926

export default async function OrderDemo({ locale }: { locale: string }) {
  const t = await getTranslations({ locale })
  const lang = locale === 'id' ? 'id' : 'en'
  const dish = t('Agr.ch.chip1')
  const holder = t('Agr.c3b.rival3')
  const example = t('Agr.cr.example') + ' · Kendal Street Kitchen'
  const order = t('Agr.c3b.whatToOrder')
  const quote = lang === 'id'
    ? <>Pesan <em>harissa prawns</em>. Rotinya enak buat mencocol sausnya.</>
    : <>Get the <em>harissa prawns</em>. You’ll want the bread for the sauce.</>

  // Coordinates are iOS points. All three stops share one 428 × 926 camera.
  // Leave the hardware in its original aspect ratio, including the camera cutout.
  function plane(part: string, x: number, y: number, w: number, h: number, local = false) {
    const src = base + part + (local ? '-' + lang : '') + '.webp'
    return <img data-part={part} src={src} alt="" width={w} height={h}
      fetchPriority={part === 'map' ? 'high' : ['rest', 'search', 'filters', 'status'].includes(part) ? 'auto' : 'low'}
      style={{ left: x / width * 100 + '%', top: y / height * 100 + '%', width: w / width * 100 + '%' }} />
  }

  return (
    <figure id="order" className={styles.demo} data-nosnippet="" aria-label={example}>
      <StudioScene>
        <label className={styles.device}>
          {/* Put the frame before the offscreen sheet in the browser request queue. */}
          <img className={styles.hardware} src={base + 'iphone.webp'} width="1066" height="2198" alt="" fetchPriority="high" />
          <input type="checkbox" aria-label={t('Home.Showcase.mapLabel') + ' · ' + example} aria-describedby="order-info" />
          <span className={styles.screen} data-part="screen" aria-hidden="true">
            {plane('map', 0, 0, 428, 740)}
            {plane('rest', 124, 299, 80, 86)}
            {plane('active', 124, 299, 80, 86)}
            {plane('search', 16, 56, 396, 48, true)}
            {plane('selected', 16, 56, 396, 48, true)}
            {plane('filters', 16, 112, 412, 32, true)}
            {plane('locate', 364, 562, 48, 48)}
            <span data-part="credit" className={styles.credit}>© Apple Maps</span>
            {plane('tray', 0, 620, 428, 306, true)}
            <span className={styles.sheet} data-part="sheet">
              <span className={styles.content} data-part="content">
                {plane('photo', 0, 0, 428, 280)}
                {plane('title', 0, 160, 428, 146, true)}
                {plane('body', 0, 306, 428, 628, true)}
                {plane('save', 20, 340, 190, 44, true)}
                {plane('call', 218, 340, 190, 44, true)}
                {plane('site', 20, 392, 388, 44, true)}
                {plane('order', 20, 448, 388, 156, true)}
                {plane('harissa', 38, 482, 118, 40)}
                {plane('prawns', 147.54, 482, 124, 40)}
                {plane('crown', 44, 521, 24, 24)}
              </span>
            </span>
            {plane('tabs', 16, 826, 396, 72, true)}
            {plane('status', 0, 0, 428, 48)}
          </span>
        </label>
        <span id="order-info" className={styles.description}>{[example, order, dish, holder, t('Agr.c3b.maitred')].join('. ')}</span>
        <blockquote className={styles.tip} data-part="tip">“{quote}”</blockquote>
      </StudioScene>
    </figure>
  )
}
