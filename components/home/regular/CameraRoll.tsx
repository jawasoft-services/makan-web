import { getTranslations } from 'next-intl/server'
import StoryPhone from './StoryPhone'

// Beat 3: James picks the prawns from Recent, tags Kendal Street Kitchen and
// finds the meal in his diary. The same photo travels through all three.
export default async function CameraRoll({locale}: {locale: string}) {
  const t = await getTranslations({locale})
  const lang = locale === 'id' ? 'id' : 'en'
  const art = (part: string) => '/regular/roll/' + part + '-' + lang + '.webp'
  return <StoryPhone id="roll" label={t('Agr.ch.savedMeal')} caption={t('Agr.cr.example') + ' · James'}
    stops={[
      {art: art('pick'), name: t('Agr.ch.recent'), next: t('Agr.ch.continue')},
      {art: art('compose'), name: t('Agr.ch.newMeal'), next: t('Agr.ch.save')},
      {art: art('diary'), name: t('Agr.ch.saved'), next: t('Agr.ch.recent')},
    ]}
    move={{art: '/regular/roll/prawns.webp', part: 'prawns', width: 720, height: 720}}
    slots={[[0,104,428,0],[20,108,388,16],[72,232,60,12]]}
    extras={[{art: art('change'), part: 'change', stop: 1, box: [215,438,178,44]}]}
    back={{stop: 1, to: 0, name: t('Agr.ch.recent'), box: [214,407,175,74]}} />
}
