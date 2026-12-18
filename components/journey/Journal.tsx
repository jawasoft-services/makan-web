import Link from 'next/link'
import StaticPicture from '@/components/StaticPicture'
import NativeIcon from '@/components/home/regular/NativeIcon'
import DiscoverySearch from '@/components/places/DiscoverySearch'
import { getAllReviews, type Review } from '@/lib/reviews'
import { getTranslations } from 'next-intl/server'
import { normalize } from '@/lib/claim-search'
import styles from './Journey.module.css'

function tags(review: Review) {
  const { locality, cuisine } = review.restaurant
  const place = review.quickFacts.find(item => item.label === 'Where')?.value
  return [locality, place, ...cuisine, ...review.meals.map(item => item.photo?.split('/').pop()?.split('.')[0].replaceAll('-', ' '))]
    .filter((tag): tag is string => !!tag)
}

export default async function Journal({topic}: {topic?: string}) {
  const t = await getTranslations({locale: 'en'})
  const reviews = getAllReviews()
  const topics = Array.from(new Set(reviews.flatMap(tags)))
  const filter = topics.find(tag => normalize(tag) === normalize(topic || ''))
  const entries = filter ? reviews.filter(review => tags(review).includes(filter)) : reviews
  return <div className={styles.wrap}>
    <div className={styles.journalTop}>
      <h1>The Makan <em>Journal</em></h1>
      <DiscoverySearch locale="en" />
    </div>
    {filter && <Link className={styles.back} href="/blog">{t('Redesign.blog')}</Link>}
    {entries.map((review, i) => {
      const photo = review.meals.find(meal => meal.photo)
      const href = '/blog/' + review.slug
      return <article key={review.slug} id={review.slug} className={styles.post}>
        {photo?.photo && <Link href={href} tabIndex={-1} aria-hidden prefetch={false}>
          <StaticPicture basePath={photo.photo.replace('/blog/', '/static-images/v1/blog/').replace(/\.[^.]+$/, '')}
            className={styles.food} widths={[480, 900, 1400]} width={960} height={960}
            sizes="(max-width: 820px) 90vw, 560px" alt={photo.alt}
            loading={i === 0 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : 'auto'} />
        </Link>}
        <div>
          <p className={styles.byline}>{review.restaurant.locality} · <time dateTime={review.datePublished}>
            {new Date(review.datePublished).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
          </time> · @ridorichard</p>
          <h2><Link href={href} prefetch={false}>{review.restaurant.name}</Link></h2>
          <p>{review.dek}</p>
          <Link href={href} className={styles.link}>Read the story</Link>
        </div>
      </article>
    })}
    <details className={styles.topics}>
      <summary>{t('PlaceDirectory.search')}<NativeIcon name="chevron-down" /></summary>
      <nav aria-label={t('Redesign.blog')}>{topics.map(tag =>
        <Link key={tag} href={'/blog?topic=' + encodeURIComponent(tag)} prefetch={false}
          aria-current={filter === tag ? 'page' : undefined}>{tag}</Link>
      )}</nav>
    </details>
    <div className={styles.pager}>
      <Link href="/story">{t('Redesign.story')}</Link>
      <Link href="/places">{t('Redesign.places')}</Link>
    </div>
  </div>
}
