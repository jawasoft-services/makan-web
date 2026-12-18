import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import SiteSchema from '@/components/SiteSchema'
import NativeIcon from '@/components/home/regular/NativeIcon'
import { previewPath } from '@/i18n/preview-paths'
import { localizePath } from '@/i18n/paths'
import OwnerEntry from './OwnerEntry'
import { operatorWords } from './operator-words'
import styles from './OperatorJourney.module.css'
import '@/app/[locale]/partner/owners.css'

const study = 'https://www.nber.org/system/files/working_papers/w13516/w13516.pdf'

// No customer records, messages, billing or entitlement checks power this illustration.
function ThankYou({ locale, example, label, queue }: {
  locale: string
  example: string
  label: string
  queue: string
}) {
  const words = operatorWords(locale)
  const messages = [[words.queue, queue], [words.coffee, words.coffeeBody], [words.personal, words.personalBody]]
  return <fieldset className={styles.messages} data-nosnippet="">
    <legend>{label} · {example}</legend>
    <div className={styles.choices}>
      {messages.map(([choice, message], i) => (
        <div key={choice} className={styles.choice}>
          <input type="radio" name="thanks" id={'thanks-' + i} defaultChecked={i === 0} aria-describedby={'thanks-message-' + i} />
          <label htmlFor={'thanks-' + i}>{choice}</label>
          <blockquote id={'thanks-message-' + i}>
            <p className={styles.byline}>Sample Kitchen James</p>
            “{message}”
          </blockquote>
        </div>
      ))}
    </div>
  </fieldset>
}

export default async function OperatorJourney({ locale, pro = false }: { locale: string; pro?: boolean }) {
  const t = await getTranslations({ locale })
  const words = operatorWords(locale)
  const example = t('Agr.cr.example')
  const steps = t.raw('PartnerRedesign.getting_started') as [string, string][]
  const faqs = t.raw('PartnerRedesign.faqs') as [string, string][]
  const thanks = <ThankYou locale={locale} example={example}
    label={t('PartnerRedesign.regulars_card_label')} queue={t('PartnerRedesign.regulars_card_body')} />
  const heading = words.send.split(locale === 'id' ? 'dengan' : 'glad')
  const tools = t.raw('PartnerRedesign.tools') as { title: string }[]

  return <main id="main-content" className={'sx ' + styles.page}>
    <SiteSchema locale={locale} />
    <div className={styles.wrap}>
      {pro ? <>
        <section id="top" className={styles.hero}>
          <div>
            <Link className={styles.link} href={localizePath(locale, '/partner')}>{t('Nav.restaurants')}</Link>
            <h1>Makan <em>Pro</em></h1>
            <p className={styles.lead}>“{words.greeting}”</p>
            <p>{words.introduction}</p>
          </div>
          {thanks}
        </section>
        <section className={styles.row} id="insights" data-nosnippet="">
          <div>
            <p className={styles.byline}>Sample Kitchen · {example}</p>
            <h2>{tools[2].title}</h2>
            <p className={styles.note}>{t('PartnerRedesign.tools_caption')}</p>
          </div>
          <div>
            <details name="insights" open>
              <summary>{words.choices}<NativeIcon name="chevron-down" /></summary>
              <p><b>{t('Agr.ch.chip1')}</b></p>
              <dl className={styles.comparison}>
                <div><dt>Sample Kitchen</dt><dd>{words.localPick}</dd></div>
                <div><dt>{words.nearby}</dt><dd>{words.nearbyPick}</dd></div>
              </dl>
            </details>
            <details name="insights">
              <summary>{words.returns}<NativeIcon name="chevron-down" /></summary>
              <p className={styles.figure}>{words.returning}</p>
            </details>
            <details name="insights">
              <summary>{words.afterwards}<NativeIcon name="chevron-down" /></summary>
              <p className={styles.figure}>{words.recipients}</p>
              <p className={styles.note}>{words.caution}</p>
            </details>
          </div>
        </section>
        <section className={styles.row} id="pricing" data-nosnippet="">
          <div>
            <p className={styles.byline}>{words.price}</p>
            <h2>£29.99</h2>
          </div>
          <div>
            <p>{words.value}</p>
            <p><b>{words.trial}</b></p>
            <p>{t('PartnerRedesign.regulars_note')}</p>
            <a className={styles.primary} href="#find">{words.founding}</a>
          </div>
        </section>
        <OwnerEntry founding={words.founding} notice={words.preview} availability={words.availability} />
      </> : <>
        <section id="top" className={styles.hero}>
          <div>
            <p className={styles.byline}>{t('PartnerRedesign.eyebrow')}</p>
            <h1>{heading[0]}<em>{locale === 'id' ? 'dengan' : 'glad'}{heading[1]}</em></h1>
          </div>
          <div>
            <p className={styles.lead}>{words.question}</p>
            <p>{t('PartnerRedesign.proof_body')}</p>
            <a className={styles.primary} href="#find">{t('Partner.findTitle')}</a>
          </div>
        </section>
        <section className={styles.row} id="partner-maitred">
          <div>
            <h2>{words.first}</h2>
            <p>{words.earned}</p>
            <Link className={styles.link} href={previewPath(locale, '/maitre-d')}>{t('PartnerRedesign.how')}</Link>
          </div>
          <div>
            <p className={styles.lead}>{words.study}</p>
            <a className={styles.link} href={study} rel="noopener" target="_blank">{words.source}</a>
          </div>
        </section>
        <OwnerEntry notice={words.preview} availability={words.availability}>
          <section id="getting-started" className={styles.row}>
            <div>
              <h2>{words.regulars}</h2>
              <Link className={styles.link} href={previewPath(locale, '/how-it-works')}>{t('Nav.howItWorks')}</Link>
            </div>
            <ol className={styles.steps}>
              {steps.map(([title, body], i) => <li key={title}>
                <b>{title}</b>
                <p>{body}</p>
                {i === 2 && <details data-nosnippet="">
                  <summary>{words.guest}<NativeIcon name="chevron-down" /></summary>
                  <p className={styles.byline}>{example} · Kendal Street Kitchen</p>
                  <p><b>{t('Agr.ch.chip1')}</b></p>
                  <p>Maya · {t('Agr.c3b.maitred')}</p>
                </details>}
              </li>)}
            </ol>
          </section>
          <section className={styles.row} id="pro">
            <div>
              <h2>Makan Pro</h2>
              <p>{words.introduction}</p>
              <Link className={styles.link} href={previewPath(locale, '/makan-pro')}>{t('PartnerRedesign.explore_tools')}</Link>
            </div>
            <div>{thanks}<p className={styles.note}>{words.trial}</p></div>
          </section>
          <section className={styles.row}>
            <h2>{t('PartnerRedesign.faq_title')}</h2>
            <div>{faqs.map(([question, answer]) => <details name="operator-faq" key={question}>
              <summary>{question}<NativeIcon name="chevron-down" /></summary><p>{answer}</p>
            </details>)}</div>
          </section>
        </OwnerEntry>
        <section className={styles.close}>
          <h2>{words.close}</h2>
          <a className={styles.link} href="#find">{t('Partner.findTitle')}</a>
        </section>
      </>}
    </div>
  </main>
}
