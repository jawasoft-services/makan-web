import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const compile=file=>ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText
const webEvent={},analyticsUrl={},clicks={}
runInNewContext(compile('lib/web-event.ts'),{exports:webEvent,URL,URLSearchParams})
runInNewContext(compile('lib/analytics-url.ts'),{exports:analyticsUrl,URL})
runInNewContext(compile('lib/click-analytics.ts'),{exports:clicks,URL,require(name){assert.equal(name,'./analytics-url');return analyticsUrl}})

const PHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148'
function lane({id='G-TEST123',fixtures='0',dnt,privacy=false,path='/app?email=private#secret',referrer='',cookies=[],ua=PHONE,webdriver=false}={}) {
 const exports={},location=new URL('https://www.makanofficial.com'+path),beacons=[]
 const navigator={doNotTrack:dnt,globalPrivacyControl:privacy,userAgent:ua,webdriver,sendBeacon:(url,blob)=>{beacons.push({url,blob});return true}}
 const win={location,navigator},jar=[...cookies],writes=[],scripts=[]
 const document={referrer,documentElement:{lang:'id'},get cookie(){return jar.join('; ')},set cookie(value){writes.push(value)},
  getElementById:id=>scripts.find(script=>script.id===id)??null,createElement:tagName=>({tagName}),head:{append:el=>scripts.push(el)}}
 Object.defineProperty(win,'localStorage',{get(){throw new Error('Analytics must not read browser storage')}})
 runInNewContext(compile('lib/website-analytics.ts'),{exports,window:win,navigator,document,URL,URLSearchParams,Blob,JSON,fetch:()=>Promise.resolve(),
  process:{env:{NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID:id,NEXT_PUBLIC_MAKAN_WEBSITE_FIXTURES:fixtures}},require(name){
  if(name==='./web-event')return webEvent
  if(name==='./click-analytics')return clicks
  assert.equal(name,'./analytics-url');return analyticsUrl
 }})
 const sent=()=>Promise.all(beacons.map(async({url,blob})=>{assert.equal(url,'/api/m');return JSON.parse(await blob.text())}))
 return {api:exports,win,beacons,sent,writes,scripts,commands:()=>Array.from(win.dataLayer??[],args=>Array.from(args))}
}
const el=(tagName,attrs={},text='')=>({tagName,textContent:text,getAttribute:name=>attrs[name]??null})

test('unconfigured, fixture and browser privacy visits cannot start measurement',()=>{
 for(const options of [{id:''},{id:'invalid'},{fixtures:'1'},{dnt:'1'},{privacy:true}]){
  const run=lane(options);assert.equal(run.api.startWebsiteAnalytics(true),false,JSON.stringify(options))
  run.api.trackPageView();run.api.track('store_cta_clicked',{platform:'ios'})
  assert.equal(run.commands().length,0);assert.equal(run.scripts.length,0);assert.equal(run.beacons.length,0)
 }
})

// Devon, 10 Dec 2026: Google stays off the share and handoff pages; our own count runs there, path redacted.
test('share and handoff pages never load Google, even after Allow, and are counted on our own server with the redacted path',async()=>{
 const pages=[['/invite/AbCdEf123?s=secret#s=secret','/invite/redacted','invite'],['/id/invite/AbCdEf123','/id/invite/redacted','invite'],
  ['/claim/TOKEN123','/claim/redacted','claim'],['/id/claim/TOKEN123','/id/claim/redacted','claim'],
  ['/taste/AbCdEf123/SECRETKEY','/taste/redacted/redacted','taste'],['/id/taste/AbCdEf123/SECRETKEY','/id/taste/redacted/redacted','taste'],
  ['/u/dewi-lestari-k3f9q2x7','/u/redacted','profile'],['/m/AbCdEf123','/m/redacted','meal'],
  ['/p/ChIJknownplace01','/p/ChIJknownplace01','place'],['/p/ChIJknownplace01/d_0123456789abcdef0123','/p/ChIJknownplace01/d_0123456789abcdef0123','dish']]
 for(const [path,redacted,kind] of pages){
  const run=lane({path});assert.equal(run.api.startWebsiteAnalytics(true),true,path)
  assert.equal(run.api.analyticsAllowed(),false,path);assert.equal(run.win['ga-disable-G-TEST123'],true,path)
  run.api.trackPageView();run.api.setAnalyticsStorage(true)
  run.api.track('claim_link_get_app_clicked');run.api.trackClick(el('BUTTON',{},'Open Dewi Lestari table'))
  assert.equal(run.scripts.length,0,path);assert.equal(run.commands().length,0,path);assert.equal(run.win.gtag,undefined,path)
  const sent=await run.sent()
  assert.deepEqual(sent.map(body=>body.e),['page_view','share_landing_viewed','claim_link_get_app_clicked','element_clicked'],path)
  for(const body of sent){assert.equal(body.p,redacted,path);assert.equal(body.device,'phone')}
  assert.equal(sent[1].link_kind,kind,path)
  assert.equal(sent[3].label,undefined,'a press on a handoff page keeps no label: the page can name a person')
  for(const secret of ['secret','SECRETKEY','TOKEN123','AbCdEf123','dewi'])assert.ok(!JSON.stringify(sent).includes(secret),`${path} leaked ${secret}`)
 }
})

// Basic consent mode (Devon, 10 Dec 2026: "GA loads only after Allow").
test('before an answer Google gets nothing: no gtag.js script, no config, no events',()=>{
 const run=lane();assert.equal(run.api.startWebsiteAnalytics(),true)
 run.api.trackPageView();run.api.track('store_cta_clicked',{platform:'ios',surface:'hero',locale:'en'})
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

test('only named snake_case events and bounded nonpersonal fields reach the tag; the old Title Case names are refused',async()=>{
 const run=lane();run.api.startWebsiteAnalytics(true);const before=run.commands().length
 run.api.track('store_cta_clicked',{platform:'ios',surface:'hero',locale:'id',email:'private@example.com',url:'https://private',step:Infinity,section:'person@example.com',source:'evil',outcome:'maybe'})
 const command=run.commands().at(-1)
 assert.equal(command[1],'store_cta_clicked')
 assert.deepEqual({...command[2],send_to:undefined},{platform:'ios',surface:'hero',locale:'id',send_to:undefined,page_location:'https://www.makanofficial.com/app',page_referrer:'',page_title:'Makan'})
 for(const name of ['arbitrary user text','App Store CTA Clicked','Google Play CTA Clicked','Store CTA Clicked','Element Clicked','Place Link Open Clicked','Maitre d Demo Step Selected'])run.api.track(name,{locale:'en'})
 assert.equal(run.commands().length,before+1);assert.equal(run.beacons.length,1)
 run.win.location=new URL('https://www.makanofficial.com/id/claim/secret')
 assert.equal(run.api.startWebsiteAnalytics(true),true);assert.equal(run.win['ga-disable-G-TEST123'],true)
 run.api.track('claim_link_get_app_clicked');assert.equal(run.commands().length,before+1)
 assert.equal((await run.sent()).at(-1).p,'/id/claim/redacted')
})

test('every allowed event is counted on our own server without consent, with the same filtered fields and the browser device',async()=>{
 const run=lane({path:'/partner?utm_source=ig_story&email=x#y',referrer:'https://l.instagram.com/?u=private'});run.api.startWebsiteAnalytics()
 run.api.trackPageView();run.api.track('page_view')
 run.api.track('element_clicked',{kind:'button',label:'Send to Devon',email:'private@example.com'})
 const sent=await run.sent()
 assert.deepEqual(sent[0],{e:'page_view',p:'/partner',device:'phone',ref:'l.instagram.com',utm:'ig_story'})
 assert.deepEqual(sent[1],{e:'page_view',p:'/partner',device:'phone'})
 assert.deepEqual(sent[2],{kind:'button',label:'Send to Devon',e:'element_clicked',p:'/partner',device:'phone'})
 assert.equal(sent.length,3,'a page that is not a shared link sends no share_landing_viewed')
 for(const body of sent)assert.deepEqual(JSON.parse(JSON.stringify(webEvent.cleanWebEvent(body))),body)
 assert.equal(run.commands().length,0);assert.equal(run.scripts.length,0)
})

// W1: App Hosting hands /api/m "Google" as every user agent, so the browser names its own device and a crawler sends nothing.
test('the browser sends its own device class; crawlers, headless and automated browsers send nothing',async()=>{
 for(const [ua,device] of [[PHONE,'phone'],['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)','tablet'],['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140','computer']]){
  const run=lane({ua});run.api.startWebsiteAnalytics();run.api.trackPageView()
  assert.equal((await run.sent())[0].device,device,ua)
 }
 for(const options of [{ua:'Mozilla/5.0 (compatible; Googlebot/2.1)'},{ua:'Mozilla/5.0 HeadlessChrome/140'},{ua:'Chrome-Lighthouse'},{ua:''},{webdriver:true}]){
  const run=lane(options);run.api.startWebsiteAnalytics();run.api.trackPageView()
  run.api.trackClick(el('BUTTON',{},'Send'));run.api.track('store_cta_clicked',{platform:'ios'})
  assert.equal(run.beacons.length,0,JSON.stringify(options))
 }
})

// Devon, 11 Dec 2026: real loading speed of the landing page, one line, own count only.
test('page speed is one page_speed line for the landing page, sent once when hidden, numbers only',async()=>{
 const run=lane({path:'/claim/secret-token?email=x'});run.api.startWebsiteAnalytics()
 run.api.recordPageSpeed('TTFB',412.6);run.api.recordPageSpeed('FCP',1203.2);run.api.recordPageSpeed('LCP',2650.9)
 run.api.recordPageSpeed('CLS',0.04567);run.api.recordPageSpeed('INP',96);run.api.recordPageSpeed('FID',5);run.api.recordPageSpeed('LCP',Number.NaN)
 run.api.sendPageSpeed();run.api.sendPageSpeed();run.api.recordPageSpeed('INP',400);run.api.sendPageSpeed()
 const sent=await run.sent()
 assert.equal(sent.length,1)
 assert.deepEqual(sent[0],{ttfb:413,fcp:1203,lcp:2651,cls:0.046,inp:96,e:'page_speed',p:'/claim/redacted',device:'phone'})
 assert.deepEqual(JSON.parse(JSON.stringify(webEvent.cleanWebEvent(sent[0]))),sent[0])
 assert.equal(run.commands().length,0,'Google never gets page speed')
})

test('page speed sends nothing with no numbers, or where measurement may not start',()=>{
 const empty=lane();empty.api.startWebsiteAnalytics();empty.api.sendPageSpeed();assert.equal(empty.beacons.length,0)
 for(const options of [{dnt:'1'},{privacy:true},{fixtures:'1'},{webdriver:true}]){
  const run=lane(options);run.api.recordPageSpeed('LCP',1000);run.api.sendPageSpeed();assert.equal(run.beacons.length,0,JSON.stringify(options))
 }
})

test('no beacon when measurement may not start',()=>{
 for(const options of [{id:''},{dnt:'1'},{privacy:true},{fixtures:'1'}]){
  const run=lane(options);run.api.trackPageView();run.api.track('page_view');assert.equal(run.beacons.length,0,JSON.stringify(options))
 }
})

// W3: the app's src= tag (share, place, table, crown; email, whatsapp, qr planned) is kept; anything else is dropped.
test('the src= tag is sent as source on the page view and every later event of that page load; junk is dropped',async()=>{
 const run=lane({path:'/places/warung-bu-sri-abc123?src=crown&utm_source=x&uid=private'});run.api.startWebsiteAnalytics(true)
 run.api.trackPageView()
 run.win.location=new URL('https://www.makanofficial.com/partner')
 run.api.trackPageView();run.api.track('store_cta_clicked',{platform:'android',surface:'menu',locale:'en'})
 const sent=await run.sent()
 assert.deepEqual(sent.map(body=>[body.e,body.source,body.link_kind]),[['page_view','crown',undefined],['share_landing_viewed','crown','place'],['page_view','crown',undefined],['store_cta_clicked','crown',undefined]])
 assert.equal(sent[0].p,'/places/warung-bu-sri-abc123')
 assert.ok(!JSON.stringify(sent).includes('private'))
 const google=run.commands().filter(command=>command[0]==='event')
 assert.deepEqual(google.map(command=>[command[1],command[2].source]),[['page_view','crown'],['share_landing_viewed','crown'],['page_view','crown'],['store_cta_clicked','crown']])
 for(const src of ['evil','Share','share%20x','https://x.example','','share,qr']){
  const other=lane({path:`/places/warung-bu-sri-abc123?src=${src}`});other.api.startWebsiteAnalytics();other.api.trackPageView();other.api.track('element_clicked',{kind:'link'})
  const bodies=await other.sent()
  assert.deepEqual(bodies.map(body=>body.e),['page_view','element_clicked'],src)
  for(const body of bodies)assert.equal(body.source,undefined,src)
 }
 for(const src of ['share','place','table','crown','email','whatsapp','qr']){
  const ok=lane({path:`/meal/AbCdEf123?src=${src}`});ok.api.startWebsiteAnalytics();ok.api.trackPageView()
  assert.deepEqual((await ok.sent()).map(body=>body.source),[src,src],src)
 }
})

test('share_landing_viewed is sent once per page load, only for a shared link, and names the kind of link only',async()=>{
 const cases=[['/meal/AbCdEf123','meal',undefined],['/id/meal/AbCdEf123?src=share','meal','share'],['/u/dewi-k3f9q2x7?src=share','profile','share'],
  ['/places/warung-abc123?src=table','table_card','table'],['/places/warung-abc123?src=place','place','place'],['/r/warung-bu-sri','table_card',undefined],
  ['/places/warung-abc123',null],['/places?src=share',null],['/places/city/bali?src=share',null],['/partner?src=share',null],['/',null],['/invite',null]]
 for(const [path,kind,source] of cases){
  const run=lane({path});run.api.startWebsiteAnalytics();run.api.trackPageView()
  const landings=(await run.sent()).filter(body=>body.e==='share_landing_viewed')
  assert.deepEqual(landings.map(body=>[body.link_kind,body.source]),kind?[[kind,source]]:[],path)
  for(const body of landings){
   assert.deepEqual(Object.keys(body).filter(key=>!['e','p','device','link_kind','source'].includes(key)),[],path)
   assert.ok(!JSON.stringify(body).match(/AbCdEf123|dewi|k3f9q2x7/),path)
  }
 }
 const run=lane({path:'/meal/AbCdEf123?src=share'});run.api.startWebsiteAnalytics()
 run.api.trackPageView();run.api.trackPageView()
 run.win.location=new URL('https://www.makanofficial.com/u/dewi-k3f9q2x7');run.api.trackPageView()
 assert.deepEqual((await run.sent()).map(body=>body.e),['page_view','share_landing_viewed','page_view','page_view'])
})

test('a press is counted once: store links as store_cta_clicked, self-reporting controls by their own event, the rest as element_clicked',async()=>{
 const run=lane({path:'/partner'});run.api.startWebsiteAnalytics()
 run.api.trackClick(el('A',{href:'https://apps.apple.com/app/id6756131450','data-surface':'hero'},'Download'))
 run.api.trackClick(el('A',{href:'https://play.google.com/store/apps/details?id=com.makanofficial.makanapp&referrer=utm_source%3Dweb','data-surface':'menu'}))
 run.api.trackClick(el('A',{href:'https://play.google.com/store/apps/details?id=com.makanofficial.makanapp'}))
 run.api.trackClick(el('A',{href:'/app','data-analytics-named':''},'Get Makan'))
 run.api.trackClick(el('BUTTON',{'data-analytics-named':''},'Open in Makan'))
 run.api.trackClick(el('BUTTON',{},'Send to Devon'))
 assert.deepEqual(await run.sent(),[
  {platform:'ios',surface:'hero',locale:'id',e:'store_cta_clicked',p:'/partner',device:'phone'},
  {platform:'android',surface:'menu',locale:'id',e:'store_cta_clicked',p:'/partner',device:'phone'},
  {platform:'android',surface:'other',locale:'id',e:'store_cta_clicked',p:'/partner',device:'phone'},
  {kind:'button',label:'Send to Devon',e:'element_clicked',p:'/partner',device:'phone'},
 ])
})

// Devon, 26 Dec 2026: a store press says which ad or app the visit came from, on our own count only.
test('the landing page view and every store press carry where the visit came from; other presses and Google do not',async()=>{
 const run=lane({path:'/id?utm_source=tiktok&utm_medium=paid&utm_campaign=parkir_id_202612&ttclid=private',referrer:'https://www.tiktok.com/x?private'})
 run.api.startWebsiteAnalytics(true);run.api.trackPageView()
 run.win.location=new URL('https://www.makanofficial.com/id/places')
 run.api.trackPageView();run.api.trackClick(el('BUTTON',{},'Tutup'))
 run.api.trackClick(el('A',{href:'https://apps.apple.com/app/id6756131450','data-surface':'home-popup'},'Download gratis'))
 const origin={ref:'www.tiktok.com',utm:'tiktok',medium:'paid',campaign:'parkir_id_202612'}
 assert.deepEqual(await run.sent(),[
  {e:'page_view',p:'/id',device:'phone',...origin},
  {e:'page_view',p:'/id/places',device:'phone'},
  {kind:'button',label:'Tutup',e:'element_clicked',p:'/id/places',device:'phone'},
  {platform:'ios',surface:'home-popup',locale:'id',e:'store_cta_clicked',p:'/id/places',device:'phone',...origin},
 ])
 assert.ok(!JSON.stringify(run.commands()).match(/tiktok|parkir|private/),'Google never gets the origin')
})

// Cookie banner, version f (Devon, 9 Dec 2026).
test('a saved Allow starts with analytics storage granted and ad storage still denied',()=>{
 const run=lane();assert.equal(run.api.startWebsiteAnalytics(true),true)
 assert.deepEqual({...run.commands()[0][2]},{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
})

const pageViews=run=>run.commands().filter(command=>command[0]==='event'&&command[1]==='page_view')

test('Allow in the banner loads gtag.js and sends exactly one page view, to Google only',()=>{
 const run=lane();run.api.startWebsiteAnalytics();run.api.trackPageView();assert.equal(run.beacons.length,1)
 run.api.setAnalyticsStorage(true)
 assert.equal(run.scripts.length,1);assert.equal(run.win['ga-disable-G-TEST123'],false)
 assert.deepEqual({...run.commands()[0][2]},{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
 const views=pageViews(run);assert.equal(views.length,1)
 assert.equal(views[0][2].page_location,'https://www.makanofficial.com/app')
 assert.equal(run.beacons.length,1)
 run.api.setAnalyticsStorage(true);assert.equal(pageViews(run).length,1);assert.equal(run.scripts.length,1)
 run.win.location=new URL('https://www.makanofficial.com/partner')
 run.api.startWebsiteAnalytics(true);run.api.trackPageView()
 assert.equal(pageViews(run).length,2);assert.equal(run.beacons.length,2)
})

test('No thanks with Google never loaded sends Google nothing, ever, and our own count continues',()=>{
 const run=lane();run.api.startWebsiteAnalytics();run.api.setAnalyticsStorage(false)
 run.api.trackPageView();run.api.track('store_cta_clicked',{platform:'ios',locale:'en'})
 assert.equal(run.scripts.length,0);assert.equal(run.commands().length,0);assert.equal(run.beacons.length,2)
})

test('No thanks after Allow stops Google, denies storage and deletes Google Analytics cookies only',()=>{
 const run=lane({cookies:['_ga=GA1.1.1','_ga_TEST123=GS1.1','NEXT_LOCALE=id']});run.api.startWebsiteAnalytics(true)
 const before=run.commands().length;run.api.setAnalyticsStorage(false)
 assert.deepEqual({...run.commands().at(-1)[2]},{analytics_storage:'denied'});assert.equal(run.commands().length,before+1)
 assert.equal(run.win['ga-disable-G-TEST123'],true)
 run.api.startWebsiteAnalytics(false);run.api.trackPageView();run.api.track('store_cta_clicked',{platform:'ios',locale:'en'})
 assert.equal(run.commands().length,before+1);assert.equal(run.beacons.length,2)
 assert.ok(run.writes.length>0)
 for(const write of run.writes){assert.match(write,/^_ga(_TEST123)?=; Max-Age=0; Path=\//)}
 assert.ok(run.writes.some(write=>write.endsWith('Domain=.makanofficial.com')))
})

test('the banner answer changes nothing where Google may not run',()=>{
 for(const options of [{dnt:'1'},{privacy:true},{path:'/claim/secret'},{path:'/p/ChIJknownplace01'}]){
  const run=lane(options);run.api.startWebsiteAnalytics(true);run.api.setAnalyticsStorage(true)
  assert.equal(run.commands().length,0,JSON.stringify(options));assert.equal(run.scripts.length,0,JSON.stringify(options))
 }
})
