/* JUSTEVIVO country-based currency display. Prices remain defined in XOF; this layer only localizes their display. */
(function(){
"use strict";
const PREF_KEY="jv_locale_preferences_v1";
const RATE_KEY="jv_xof_currency_rates_v1";
const CURRENCY_BY_COUNTRY={
 DZ:"DZD",BJ:"XOF",CI:"XOF",SN:"XOF",TG:"XOF",MA:"MAD",TN:"TND",
 FR:"EUR",CA:"CAD",US:"USD",GB:"GBP",BR:"BRL",PT:"EUR",ES:"EUR",DE:"EUR",
 CH:"CHF",BE:"EUR",CM:"XAF",CD:"CDF",NG:"NGN",GH:"GHS",KE:"KES",ZA:"ZAR"
};
const LOCALE_BY_LANGUAGE={fr:"fr-FR",en:"en-US",es:"es-ES",pt:"pt-BR",ar:"ar"};
let rates={XOF:1},activeCurrency="XOF",activeLanguage="fr",busy=false;
function preferences(){try{return JSON.parse(localStorage.getItem(PREF_KEY)||"null")||{}}catch(_){return {}}}
function parseXof(s){const m=String(s||"").match(/([\d\s.,\u00a0\u202f]+)\s*(?:FCFA|XOF)/i);if(!m)return null;const n=Number(m[1].replace(/[\s\u00a0\u202f]/g,"").replace(/[.,](?=\d{3}(?:\D|$))/g,""));return Number.isFinite(n)?n:null}
function number(value,currency){try{return new Intl.NumberFormat(LOCALE_BY_LANGUAGE[activeLanguage]||"fr-FR",{style:"currency",currency,maximumFractionDigits:0,minimumFractionDigits:0}).format(value)}catch(_){return Math.round(value).toLocaleString()+" "+currency}}
function setAmount(el,xof){if(!el||!Number.isFinite(xof))return;const value=xof*(rates[activeCurrency]||1);el.textContent=number(value,activeCurrency);el.setAttribute("dir","ltr");el.style.unicodeBidi="isolate";el.dataset.jvCurrencyRendered="1"}
function render(){
 const p=preferences();activeCurrency=CURRENCY_BY_COUNTRY[p.country]||"XOF";activeLanguage=p.language||"fr";
 document.querySelectorAll(".plan-old-price,.plan-current-price").forEach(el=>{
   let base=Number(el.dataset.jvBaseXof);
   if(!Number.isFinite(base)){base=parseXof(el.textContent);if(base!==null)el.dataset.jvBaseXof=String(base)}
   if(Number.isFinite(base))setAmount(el,base);
 });
 document.querySelectorAll(".plan-price").forEach(el=>{
   if(el.querySelector(".plan-old-price,.plan-current-price"))return;
   const base=parseXof(el.textContent);if(base===null)return;
   const small=el.querySelector("small"),suffix=small?small.outerHTML:"";
   busy=true;el.innerHTML='<span class="jv-localized-price" dir="ltr"></span> '+suffix;
   const amount=el.querySelector(".jv-localized-price");setAmount(amount,base);busy=false;
 });
}
async function loadRates(){
 const today=new Date().toISOString().slice(0,10);
 try{const saved=JSON.parse(localStorage.getItem(RATE_KEY)||"null");if(saved&&saved.date===today&&saved.rates){rates=saved.rates;return}}
 catch(_){}
 try{
  const response=await fetch("https://open.er-api.com/v6/latest/XOF",{cache:"no-store"});
  if(!response.ok)throw new Error("FX request failed");
  const data=await response.json();if(data.result!=="success"||!data.rates)throw new Error("FX data unavailable");
  rates={...data.rates,XOF:1};
  try{localStorage.setItem(RATE_KEY,JSON.stringify({date:today,rates}))}catch(_){}
 }catch(error){
  try{const saved=JSON.parse(localStorage.getItem(RATE_KEY)||"null");if(saved&&saved.rates)rates=saved.rates}catch(_){}
  console.warn("JUSTEVIVO: exchange rates unavailable; keeping XOF display when no cached rate exists.",error);
 }
 render();
}
function init(){render();loadRates();window.addEventListener("jv:locale-change",()=>{render();loadRates()});let queued=false;new MutationObserver(()=>{if(queued||busy)return;queued=true;requestAnimationFrame(()=>{queued=false;render()})}).observe(document.querySelector("#pricing")||document.body,{subtree:true,childList:true,characterData:true})}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();