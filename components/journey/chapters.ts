import { getTranslations } from 'next-intl/server'
import { previewPath } from '@/i18n/preview-paths'
import { createPageMetadata } from '@/lib/site-metadata'

export const episodes = ['discover', 'maitre-d', 'save-a-meal', 'shared-tables', 'diary', 'eat-or-yeet'] as const
export type Episode = typeof episodes[number]
export const pathOf = (key: Episode) => key === 'maitre-d' ? '/maitre-d' : '/how-it-works/' + key

const story: Record<Episode, string> = {
  'discover': 'James is going to Kendal Street Kitchen for the first time.',
  'maitre-d': 'Maya’s been here before. She knows what to order.',
  'save-a-meal': 'James saves the harissa prawns and the place he had them.',
  'shared-tables': 'Maya and James keep the meal they shared.',
  'diary': 'A month later, James finds the prawns in his diary.',
  'eat-or-yeet': 'Which meal would James go back for?',
}

export async function chapters(locale: string) {
  const t = await getTranslations({ locale })
  const names = [
    t('Redesign.chapters.0'), t('Agr.c3b.maitred'), t('MaitredPage.demo.steps.0.title').replace(/\.$/, ''),
    locale === 'id' ? t('Home.Showcase.friendsLabel') : 'Friends and shared tables',
    t('Home.Showcase.diaryLabel'), t('Agr.c5.label'),
  ]
  const descriptions = [
    t('Agr.home.app2Sub'), t('Redesign.body.3'), t('Agr.ch.cap2'),
    t('Home.How.step2Body'), t('Redesign.body.1'), t('Redesign.body.2'),
  ]
  return episodes.map((key, index) => ({
    key, name: names[index], description: descriptions[index], href: previewPath(locale, pathOf(key)),
    story: locale === 'en' ? story[key] : undefined,
  }))
}

export async function journeyMetadata(locale: string, key: Episode | 'hub' | 'get') {
  const t = await getTranslations({locale})
  const current = (await chapters(locale)).find(chapter => chapter.key === key)
  return createPageMetadata({
    locale,
    title: (current?.name ?? (key === 'get' ? t('Redesign.app') : t('Nav.howItWorks'))) + ' · Makan',
    description: current?.description ?? t('Agr.home.sub'),
    path: current?.href ?? previewPath(locale, key === 'get' ? '/get-makan' : '/how-it-works'),
  })
}
