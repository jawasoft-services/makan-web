import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { redactAnalyticsUrl } from './analytics-url.ts'

const webEvent={}
runInNewContext(ts.transpileModule(readFileSync('lib/web-event.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:webEvent})

function lane({id='G-TEST123',fixtures='0',dnt,privacy=false,path='/app?email=private#secret',referrer='',cookies=[]}={}) {
 const exports={},location=new URL('https://www.makanofficial.com'+path),beacons=[]
 const navigator={doNotTrack:dnt,globalPrivacyControl:privacy,sendBeacon:(url,blob)=>{beacons.push({url,blob});return true}}
 const win={location,navigator},jar=[...cookies],writes=[],scripts=[]
 const document={referrer,get cookie(){return jar.join('; ')},set cookie(value){writes.push(value)},
  getElementById:id=>scripts.find(script=>script.id===id)??null,createElement:tagName=>({tagName}),head:{append:el=>scripts.push(el)}}
 Object.defineProperty(win,'localStorage',{get(){throw new Error('Analytics must not read browser storage')}})
 const code=ts.transpileModule(readFileSync('lib/website-analytics.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText
 runInNewContext(code,{exports,window:win,navigator,document,URL,URLSearchParams,Blob,JSON,fetch:()=>Promise.resolve(),
  process:{env:{NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID:id,NEXT_PUBLIC_MAKAN_WEBSITE_FIXTURES:fixtures}},require(name){
  if(name==='./web-event')return webEvent
  assert.equal(name,'./analytics-url');return {redactAnalyticsUrl}
 }})
 return {api:exports,win,beacons,writes,scripts,commands:()=>Array.from(win.dataLayer??[],args=>Array.from(args))}
}

test('unconfigured, fixture, browser privacy and protected-route visits cannot start measurement',()=>{
 for(const options of [{id:''},{id:'invalid'},{fixtures:'1'},{dnt:'1'},{privacy:true},
  ...['/invite/secret','/id/invite/secret','/claim/secret','/id/claim/secret','/taste/person/secret','/id/taste/person/secret','/u/person','/p/place'].map(path=>({path}))]){
  const run=lane(options);assert.equal(run.api.startWebsiteAnalytics(),false,JSON.stringify(options))
  run.api.track('App Store CTA Clicked');assert.equal(run.commands().length,0)
 }
})

// Basic consent mode (Devon, 10 Dec 2026: "GA loads only after Allow").
test('before an answer Google gets nothing: no gtag.js script, no config, no events',()=>{
 const run=lane();assert.equal(run.api.startWebsiteAnalytics(),true)
 run.api.track('page_view');run.api.track('App Store CTA Clicked',{locale:'en'})
 assert.equal(run.scripts.length,0);assert.equal(run.commands().length,0);assert.equal(run.win.gtag,undefined)
 assert.equal(run.win['ga-disable-G-TEST123'],true)
})

test('a saved Allow loads gtag.js once, ad storage denied, automatic pageviews off, initialization shared',()=>{
 const run=lane();assert.equal(run.api.startWebsiteAnalytics(true),true)
 const commands=run.commands()
 assert.equal(commands[0][0],'consent');assert.equal(commands[0][1],'default')
 assert.equal(run.scripts.length,1);assert.equal(run.scripts[0].src,'https://www.googletagmanager.com/gtag/js?id=G-TEST123')
 const config=commands.find(command=>command[0]==='config')[2]
 assert.equal(config.send_page_view,false);assert.equal(config.allow_google_signals,false)
 assert.equal(config.allow_ad_personalization_signals,false)
 assert.equal(config.page_location,'https://www.makanofficial.com/app');assert.equal(config.page_referrer,'')
 run.api.startWebsiteAnalytics(true);assert.equal(run.commands().length,commands.length);assert.equal(run.scripts.length,1)
 assert.equal(commands.some(command=>command[1]==='page_view'),false)
})

test('only named aggregate events and bounded nonpersonal fields reach the tag',()=>{
 const run=lane();run.api.startWebsiteAnalytics(true);const before=run.commands().length
 run.api.track('App Store CTA Clicked',{locale:'id',location:'homepage',email:'private@example.com',url:'https://private',step:Infinity,section:'person@example.com'})
 const command=run.commands().at(-1)
 assert.equal(command[1],'app_store_cta_clicked')
 assert.equal(command[2].locale,'id');assert.equal(command[2].location,'homepage')
 assert.equal(command[2].page_location,'https://www.makanofficial.com/app')
 for(const key of ['email','url','step','section'])assert.equal(key in command[2],false)
 run.api.track('arbitrary user text',{locale:'en'});assert.equal(run.commands().length,before+1)
 run.win.location=new URL('https://www.makanofficial.com/id/claim/secret')
  assert.equal(run.api.startWebsiteAnalytics(true),false)
  assert.equal(run.win['ga-disable-G-TEST123'],true)
 run.api.track('Claim Link Get App Clicked');assert.equal(run.commands().length,before+1)
})

test('every allowed event is counted on our own server without consent, with the same filtered fields',async()=>{
 const run=lane({path:'/partner?utm_source=ig_story&email=x#y',referrer:'https://l.instagram.com/?u=private'});run.api.startWebsiteAnalytics()
 run.api.track('page_view');run.api.track('page_view')
 run.api.track('Element Clicked',{kind:'button',label:'Send to Devon',email:'private@example.com'})
 const sent=await Promise.all(run.beacons.map(async({url,blob})=>{assert.equal(url,'/api/m');return JSON.parse(await blob.text())}))
 assert.deepEqual(sent[0],{e:'page_view',p:'/partner',ref:'l.instagram.com',utm:'ig_story'})
 assert.deepEqual(sent[1],{e:'page_view',p:'/partner'})
 assert.deepEqual(sent[2],{kind:'button',label:'Send to Devon',e:'element_clicked',p:'/partner'})
 for(const body of sent)assert.deepEqual({...webEvent.cleanWebEvent(body)},body)
 assert.equal(run.commands().length,0);assert.equal(run.scripts.length,0)
})

test('no beacon when measurement may not start',()=>{
 for(const options of [{id:''},{dnt:'1'},{privacy:true},{path:'/u/person'}]){
  const run=lane(options);run.api.track('page_view');assert.equal(run.beacons.length,0,JSON.stringify(options))
 }
})

// Cookie banner, version f (Devon, 9 Dec 2026).
test('a saved Allow starts with analytics storage granted and ad storage still denied',()=>{
 const run=lane();assert.equal(run.api.startWebsiteAnalytics(true),true)
 assert.deepEqual({...run.commands()[0][2]},{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
})

const pageViews=run=>run.commands().filter(command=>command[0]==='event'&&command[1]==='page_view')

test('Allow in the banner loads gtag.js and sends exactly one page view, to Google only',()=>{
 const run=lane();run.api.startWebsiteAnalytics();run.api.track('page_view');assert.equal(run.beacons.length,1)
 run.api.setAnalyticsStorage(true)
 assert.equal(run.scripts.length,1);assert.equal(run.win['ga-disable-G-TEST123'],false)
 assert.deepEqual({...run.commands()[0][2]},{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
 const views=pageViews(run);assert.equal(views.length,1)
 assert.equal(views[0][2].page_location,'https://www.makanofficial.com/app')
 assert.equal(run.beacons.length,1)
 run.api.setAnalyticsStorage(true);assert.equal(pageViews(run).length,1);assert.equal(run.scripts.length,1)
 run.win.location=new URL('https://www.makanofficial.com/partner')
 run.api.startWebsiteAnalytics(true);run.api.track('page_view')
 assert.equal(pageViews(run).length,2);assert.equal(run.beacons.length,2)
})

test('No thanks with Google never loaded sends Google nothing, ever, and our own count continues',()=>{
 const run=lane();run.api.startWebsiteAnalytics();run.api.setAnalyticsStorage(false)
 run.api.track('page_view');run.api.track('App Store CTA Clicked',{locale:'en'})
 assert.equal(run.scripts.length,0);assert.equal(run.commands().length,0);assert.equal(run.beacons.length,2)
})

test('No thanks after Allow stops Google, denies storage and deletes Google Analytics cookies only',()=>{
 const run=lane({cookies:['_ga=GA1.1.1','_ga_TEST123=GS1.1','NEXT_LOCALE=id']});run.api.startWebsiteAnalytics(true)
 const before=run.commands().length;run.api.setAnalyticsStorage(false)
 assert.deepEqual({...run.commands().at(-1)[2]},{analytics_storage:'denied'});assert.equal(run.commands().length,before+1)
 assert.equal(run.win['ga-disable-G-TEST123'],true)
 run.api.startWebsiteAnalytics(false);run.api.track('page_view');run.api.track('App Store CTA Clicked',{locale:'en'})
 assert.equal(run.commands().length,before+1);assert.equal(run.beacons.length,2)
 assert.ok(run.writes.length>0)
 for(const write of run.writes){assert.match(write,/^_ga(_TEST123)?=; Max-Age=0; Path=\//)}
 assert.ok(run.writes.some(write=>write.endsWith('Domain=.makanofficial.com')))
})

test('the banner answer changes nothing where measurement may not run',()=>{
 for(const options of [{dnt:'1'},{privacy:true},{path:'/claim/secret'}]){
  const run=lane(options);run.api.startWebsiteAnalytics(true);run.api.setAnalyticsStorage(true)
  assert.equal(run.commands().length,0,JSON.stringify(options));assert.equal(run.scripts.length,0,JSON.stringify(options))
 }
})
