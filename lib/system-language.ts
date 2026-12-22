import { INDONESIAN_PREFIXES, INDONESIAN_ROUTES } from "@/i18n/availability"
import { LANG_COOKIE } from "@/i18n/routing"

/**
 * The language rule again, in the visitor's browser, for English pages that come from the shared cache.
 *
 * proxy.ts sends an Indonesian browser from /partner to /id/partner, but only when the request reaches our server.
 * The hosting CDN keeps one copy of /partner under its address alone, so once an English visitor had filled the cache
 * everyone got English for up to an hour (found 22 Dec 2026). `Vary: Accept-Language` is not the fix: Next drops it
 * from cached pages, and Cloud CDN does not cache a response that carries it, so every view would run the server.
 *
 * So the cached English page checks for itself. This script runs before the page is drawn and moves the visitor to the
 * same address in Bahasa when their pick (LANG_COOKIE), or without a pick their browser's language, says so. It never
 * looks at location or IP (Devon, 28 Nov 2026), stores nothing, and does nothing on a page without a Bahasa version.
 * It only ever goes from English to /id, never back, so it cannot loop: an /id address always shows Bahasa.
 */

/**
 * System languages next-intl's matcher answers in Bahasa: Indonesian (and its old code "in"), Malay and the regional
 * languages of Indonesia. The browser must agree with the server, so scripts/system-language.test.mjs compares both.
 */
export const BAHASA_LANGUAGES = ["id", "in", "ms", "zsm", "jv", "jw", "su", "mad", "min", "ban", "bug", "ace", "bjn", "bbc", "btx", "mak", "sas"]

const routes = JSON.stringify([...INDONESIAN_ROUTES].filter((route) => !route.endsWith("-image")))
const prefixes = JSON.stringify(INDONESIAN_PREFIXES)

/** Inline script for the <head> of English pages. SiteHeader calls window.makanLanguage again after a client navigation. */
export const SYSTEM_LANGUAGE_SCRIPT = `(function(){
var routes=${routes},prefixes=${prefixes},bahasa=${JSON.stringify(BAHASA_LANGUAGES)};
function wantsBahasa(){
var pick=/(?:^|; )${LANG_COOKIE}=(en|id)(?:;|$)/.exec(document.cookie);
if(pick)return pick[1]==="id";
var tags=(navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||""]).map(function(tag){return tag.toLowerCase().split("-")[0]});
for(var i=0;i<tags.length;i++){if(tags[i]==="en")return false;if(tags[i]==="id"||tags[i]==="in")return true}
return tags.some(function(tag){return bahasa.indexOf(tag)>-1});
}
window.makanLanguage=function(){
try{
var path=location.pathname.replace(/(.)\\/$/,"$1");
if(path==="/id"||path.indexOf("/id/")===0)return;
if(routes.indexOf(path)<0&&!prefixes.some(function(prefix){return path.indexOf(prefix)===0}))return;
if(wantsBahasa())location.replace("/id"+(path==="/"?"":path)+location.search+location.hash);
}catch(e){}
};
window.makanLanguage();
})()`

declare global {
  interface Window { makanLanguage?: () => void }
}
