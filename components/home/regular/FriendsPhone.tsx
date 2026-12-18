import { getTranslations } from 'next-intl/server'
import StoryPhone from './StoryPhone'

// Beat 4: James's post mentions Maya, he opens Friends, then Maya's profile.
// Maya's face travels between her three real avatar slots on Studio screens.
// "Feed" is the app's own tab name in both languages (journal.tabFeed).
export default async function FriendsPhone({locale}: {locale: string}) {
  const t = await getTranslations({locale})
  const lang = locale === 'id' ? 'id' : 'en'
  const art = (part: string) => '/regular/friends/' + part + '-' + lang + '.webp'
  const friends = t('Home.Showcase.friendsLabel')
  return <StoryPhone id="friends" label={t('Home.Showcase.friendsTitle')} caption={t('Agr.cr.example') + ' · James'}
    stops={[
      {art: art('feed'), name: 'Feed', next: friends},
      {art: art('friends'), name: friends, next: 'Maya Patel'},
      {art: art('maya'), name: 'Maya Patel', next: 'Feed'},
    ]}
    move={{art: '/regular/friends/maya.webp', part: 'face', width: 192, height: 192}}
    slots={[[18,652,32,16],[20,171,36,18],[166,114,96,48]]} />
}
