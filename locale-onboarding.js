/* JUSTEVIVO locale onboarding v1 — isolated from editor/auth/payment modules */
(function(){
  "use strict";
  const KEY="jv_locale_preferences_v1";
  const languages=[
    {code:"fr",label:"Français",native:"Français"},
    {code:"en",label:"English",native:"English"},
    {code:"es",label:"Español",native:"Español"},
    {code:"pt",label:"Português",native:"Português"},
    {code:"ar",label:"العربية",native:"العربية"}
  ];
  const countries=[
    ["DZ","Algérie"],["BJ","Bénin"],["CI","Côte d’Ivoire"],["SN","Sénégal"],["TG","Togo"],["MA","Maroc"],["TN","Tunisie"],["FR","France"],["CA","Canada"],["US","États-Unis"],["GB","Royaume-Uni"],["BR","Brésil"],["PT","Portugal"],["ES","Espagne"],["DE","Allemagne"],["CH","Suisse"],["BE","Belgique"],["CM","Cameroun"],["CD","RD Congo"],["NG","Nigeria"],["GH","Ghana"],["KE","Kenya"],["ZA","Afrique du Sud"],["OTHER","Autre pays"]
  ];
  const copy={
    fr:{kicker:"BIENVENUE DANS VOTRE STUDIO",title:"JUSTEVIVO, à votre façon.",desc:"Choisissez votre pays et la langue dans laquelle vous souhaitez utiliser JUSTEVIVO.",country:"Votre pays",language:"Votre langue",enter:"Entrer dans JUSTEVIVO",edit:"Pays & langue",required:"Choisissez votre pays et votre langue pour continuer."},
    en:{kicker:"WELCOME TO YOUR STUDIO",title:"JUSTEVIVO, your way.",desc:"Choose your country and the language you want to use on JUSTEVIVO.",country:"Your country",language:"Your language",enter:"Enter JUSTEVIVO",edit:"Country & language",required:"Choose your country and language to continue."},
    es:{kicker:"BIENVENIDO A TU ESTUDIO",title:"JUSTEVIVO, a tu manera.",desc:"Elige tu país y el idioma que deseas utilizar en JUSTEVIVO.",country:"Tu país",language:"Tu idioma",enter:"Entrar en JUSTEVIVO",edit:"País e idioma",required:"Elige tu país y tu idioma para continuar."},
    pt:{kicker:"BEM-VINDO AO SEU ESTÚDIO",title:"JUSTEVIVO, do seu jeito.",desc:"Escolha seu país e o idioma que deseja usar no JUSTEVIVO.",country:"Seu país",language:"Seu idioma",enter:"Entrar no JUSTEVIVO",edit:"País e idioma",required:"Escolha seu país e idioma para continuar."},
    ar:{kicker:"مرحباً بك في استوديوك",title:"JUSTEVIVO، بطريقتك.",desc:"اختر بلدك واللغة التي تريد استخدامها في JUSTEVIVO.",country:"بلدك",language:"لغتك",enter:"الدخول إلى JUSTEVIVO",edit:"البلد واللغة",required:"اختر بلدك ولغتك للمتابعة."}
  };
  function read(){try{return JSON.parse(localStorage.getItem(KEY)||"null")}catch(_){return null}}
  function save(p){try{localStorage.setItem(KEY,JSON.stringify(p))}catch(e){console.warn("JUSTEVIVO: preferences could not be saved",e)}}
  function apply(p){
    if(!p||!languages.some(x=>x.code===p.language))return;
    document.documentElement.lang=p.language;
    document.documentElement.dir=p.language==="ar"?"rtl":"ltr";
    document.documentElement.dataset.jvLanguage=p.language;
    document.documentElement.dataset.jvCountry=p.country||"";
    window.JV_LOCALE={country:p.country,language:p.language};
    window.dispatchEvent(new CustomEvent("jv:locale-change",{detail:window.JV_LOCALE}));
  }
  function start(){
    if(document.getElementById("jv-locale-overlay"))return;
    const saved=read();if(saved)apply(saved);
    const overlay=document.createElement("div");overlay.id="jv-locale-overlay";overlay.hidden=!!saved;overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-labelledby","jv-locale-title");
    overlay.innerHTML='<section class="jv-locale-card"><div class="jv-locale-brand"><img src="/icons/justevivo-monogram.svg?v=20261125-5" alt="JUSTEVIVO"></div><div class="jv-locale-kicker" id="jv-locale-kicker"></div><h1 id="jv-locale-title"></h1><p class="jv-locale-desc" id="jv-locale-desc"></p><label class="jv-locale-field"><span id="jv-locale-country-label"></span><select id="jv-locale-country" autocomplete="country"></select></label><label class="jv-locale-field"><span id="jv-locale-language-label"></span><select id="jv-locale-language"></select></label><button id="jv-locale-enter" type="button"></button></section>';
    document.body.appendChild(overlay);
    const country=overlay.querySelector("#jv-locale-country"),lang=overlay.querySelector("#jv-locale-language");
    country.innerHTML='<option value="">—</option>'+countries.map(x=>'<option value="'+x[0]+'">'+x[1]+'</option>').join("");
    lang.innerHTML=languages.map(x=>'<option value="'+x.code+'">'+x.native+'</option>').join("");
    const savedCountry=saved&&saved.country;
    country.value=savedCountry||"";
    lang.value=saved&&saved.language||"fr";
    function paint(){const t=copy[lang.value]||copy.fr;overlay.querySelector("#jv-locale-kicker").textContent=t.kicker;overlay.querySelector("#jv-locale-title").textContent=t.title;overlay.querySelector("#jv-locale-desc").textContent=t.desc;overlay.querySelector("#jv-locale-country-label").textContent=t.country;overlay.querySelector("#jv-locale-language-label").textContent=t.language;overlay.querySelector("#jv-locale-enter").textContent=t.enter;overlay.querySelector("#jv-locale-enter").setAttribute("aria-label",t.enter);overlay.querySelector(".jv-locale-card").dir=lang.value==="ar"?"rtl":"ltr"}
    lang.addEventListener("change",paint);paint();
    overlay.querySelector("#jv-locale-enter").addEventListener("click",function(){
      const t=copy[lang.value]||copy.fr;if(!country.value){country.setCustomValidity(t.required);country.reportValidity();return}country.setCustomValidity("");
      const p={country:country.value,language:lang.value,updatedAt:new Date().toISOString()};save(p);apply(p);overlay.hidden=true;showEdit();window.location.reload();
    });
    function showEdit(){
      let edit=document.getElementById("jv-locale-edit");if(edit)return;
      edit=document.createElement("button");edit.id="jv-locale-edit";edit.type="button";const current=read()||{};const currentLanguage=languages.find(x=>x.code===current.language)||languages[0];edit.textContent="🌐 "+currentLanguage.code.toUpperCase();edit.setAttribute("aria-label","Changer la langue");edit.title="Changer la langue";edit.addEventListener("click",function(){const p=read()||{};country.value=p.country||"";lang.value=p.language||"fr";paint();overlay.hidden=false;lang.focus()});const actions=document.querySelector(".topbar-actions");if(actions){actions.insertBefore(edit,actions.querySelector(".top-cta")||null)}else{document.body.appendChild(edit)}
    }
    if(saved)showEdit();else country.focus({preventScroll:true});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
