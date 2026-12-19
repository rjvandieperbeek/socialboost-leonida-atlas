/* global window, document, fetch, URL, URLSearchParams, MutationObserver, CustomEvent, location */
/* SocialBoost Leonida — curated automatic GTA VI intel. */
(() => {
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={Glitches:'Glitches & Clips',Cheats:'Cheats & secrets','GTA Online':'GTA Online',Patches:'Patches','Rare Vehicles':'Rare vehicles','Rare Items':'Rare items','GTA VI News':'GTA VI News'};
 const filters=[['Alles','Alles'],['Glitches & Clips','Glitches'],['Cheats','Cheats'],['Zeldzame voertuigen','Rare Vehicles'],['Zeldzame items','Rare Items'],['GTA VI Nieuws','GTA VI News'],['GTA Online','GTA Online'],['Patches','Patches']];
 const validVideo=id=>/^[A-Za-z0-9_-]{11}$/.test(String(id||''));
 const safeUrl=v=>{try{const u=new URL(String(v||''));return u.protocol==='https:'&&/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)?u.href:'';}catch{return '';}};
 const rowsOf=d=>Array.isArray(d)?d:(Array.isArray(d?.items)?d.items:[]);
 async function load(name){
  try{const r=await fetch('./data/'+name,{headers:{Accept:'application/json'},cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);return rowsOf(await r.json());}
  catch(_){try{const r=await fetch('./api/'+name,{headers:{Accept:'application/json'}});if(!r.ok)throw Error();return rowsOf(await r.json());}catch{return [];}}
 }
 let clips=[],news=[],ready=false,activeView=null,activeParams=new URLSearchParams();
 const all=()=>{
  const rows=[...clips,...news].filter(x=>x&&x.title).sort((a,b)=>String(b.publishedAt||'').localeCompare(String(a.publishedAt||''))||(a.sourceType==='Official'?-1:1));
  const seen=new Set();
  return rows.filter(x=>{const key=String(x.videoId||x.sourceUrl||x.id||x.title);if(seen.has(key))return false;seen.add(key);return true;});
 };
 function card(x){
  const id=validVideo(x.videoId)?x.videoId:'', url=safeUrl(x.sourceUrl)|| (id?'https://www.youtube.com/watch?v='+id:'');
  const source=x.sourceType==='Official'?'Officiële Rockstar-bron':(x.channelName||x.source||'Community');
  const date=x.publishedAt?new Date(x.publishedAt).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'}):'';
  const thumb=''; // No third-party thumbnail request before the visitor chooses to load a video.
  const embed=id?'<div class="sb-auto-player" data-video="'+id+'" data-title="'+esc(x.title)+'" data-source="'+esc(source)+'"><div class="sb-auto-placeholder"><strong>'+esc(x.title)+'</strong><small>'+esc(source)+' · externe video</small><button type="button" class="sb-auto-load-video">▶ Video laden via privacyvriendelijke YouTube-player</button><a href="https://www.youtube.com/watch?v='+id+'" target="_blank" rel="noopener noreferrer">Openen op YouTube ↗</a></div></div>':(url?'<a class="sb-auto-source" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Bekijk oorspronkelijke bron ↗</a>':'');
  const status=x.sourceType==='Official'?'Officiële bron':'Community • niet geverifieerd';
  const mode=String(x.gameMode||'').startsWith('GTA Online')||x.gameMode==='Online'?'GTA Online (nog niet beschikbaar voor GTA VI)':(x.gameMode==='Story Mode'?'Story Mode':'Modus niet bevestigd');
  const summary=x.summary||'Bekijk de oorspronkelijke video en controleer de methode zelf. Community-informatie is niet door Rockstar bevestigd.';
  return '<article class="sb-auto-card">'+thumb+'<div class="sb-auto-card-body"><div class="sb-auto-meta"><span class="sb-auto-category">'+esc(labels[x.category]||x.category||'Update')+'</span><time>'+esc(date)+'</time></div><div class="sb-auto-tags"><span>'+esc(mode)+'</span><span>'+esc(x.topic||'Ontdekking')+'</span><span class="sb-auto-verification">'+status+'</span></div><h3>'+esc(x.title)+'</h3><p class="sb-auto-byline">'+esc(source)+'</p><p class="sb-auto-summary">'+esc(summary)+'</p>'+embed+'</div></article>';
 }
 function bindVideos(root){root.querySelectorAll('.sb-auto-player').forEach(el=>{const b=el.querySelector('button');if(!b)return;b.addEventListener('click',()=>{const id=el.dataset.video;if(!validVideo(id))return;const f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+id;f.title=el.dataset.title||'YouTube video';f.loading='lazy';f.referrerPolicy='strict-origin-when-cross-origin';f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';f.allowFullscreen=true;el.replaceChildren(f);},{once:true});});}
 function selectedItems(filter){
  const items=all();
  if(filter==='Alles')return items;
  if(filter==='Glitches')return items.filter(x=>['Glitches','Glitches & Clips','Rare Vehicles','Rare Items'].includes(x.category));
  if(filter==='GTA Online')return []; // GTA Online is not released for GTA VI.
  return items.filter(x=>x.category===filter);
 }
 function render(view,params=new URLSearchParams()){
  activeView=view;activeParams=new URLSearchParams(params);
  const filter=params.get('filter')||'Alles', rows=selectedItems(filter);
  const onlineNotice=filter==='GTA Online'?'<section class="sb-auto-notice"><strong>GTA Online voor GTA VI is nog niet beschikbaar.</strong><p>Daarom tonen we hier geen GTA V- of onbevestigde GTA VI-Online-methodes als speelbare content.</p></section>':'';
  const cards=rows.map(card).join('')||'<div class="sb-auto-empty"><strong>'+(ready?'Nog geen passende updates gevonden.':'De intel-feed wordt geladen.')+'</strong><p>'+(ready?'De automatische verzameling heeft nog geen items voor deze categorie opgeleverd.':'De pagina blijft beschikbaar; probeer het filter later opnieuw.')+'</p></div>';
  const pills=filters.map(([label,value])=>'<a href="#/glitches?filter='+encodeURIComponent(value)+'" class="'+(filter===value?'active':'')+'"'+(filter===value?' aria-current="page"':'')+'>'+label+'</a>').join('');
  view.innerHTML='<main class="sb-auto-page"><nav class="sb-auto-breadcrumb"><a class="back-more" href="#/">← Terug naar Home</a><span>/</span><strong>Glitches & Updates</strong></nav><header class="sb-auto-hero"><div><span class="sb-auto-kicker">GTA VI HQ / GLITCHES & UPDATES</span><h1>Glitches & Updates</h1><p>Recente GTA VI-glitches, zeldzame voertuigen, geheimen en officiële updates. Elke communitytip blijft herkenbaar als onbevestigd.</p><div class="sb-auto-hero-note"><span class="sb-auto-live-dot"></span> Automatisch bijgewerkt · bronnen zichtbaar · geen video-tracking vóór jouw klik</div></div><div class="sb-auto-hero-mark" aria-hidden="true">VI</div></header><nav class="sb-auto-filters" aria-label="Content filter">'+pills+'</nav>'+onlineNotice+'<div class="sb-auto-results"><strong>'+rows.length+' items</strong><span>Nieuwste eerst</span></div><section class="sb-auto-grid">'+cards+'</section><p class="sb-auto-disclaimer">Alle communityvideo’s zijn niet geverifieerd. Een YouTube-player wordt uitsluitend na jouw klik geladen via youtube-nocookie.com. Deze GTA VI-feed staat los van de SocialBoost Intel Content Hub; lezen of bewaren levert geen XP op. GTA Online-methodes worden niet als GTA VI-content gepresenteerd.</p></main>';
  bindVideos(view);
 }
 function homeStrip(){
  const top=all().filter(x=>x.category!=='GTA Online').slice(0,4);
  return '<section class="sb-auto-home" id="sb-auto-content-home"><div class="sb-auto-home-heading"><span class="sb-auto-kicker">GTA VI HQ / NIEUW BINNEN</span><h2>Glitches, Cheats & Updates</h2><p>'+(ready?top.length+' recente updates uit de aparte GTA VI-homepagefeed. Dit staat los van SocialBoost Intel; lezen of bewaren levert geen XP op.':'Nieuwe updates uit de aparte GTA VI-homepagefeed verschijnen hier automatisch. Dit staat los van SocialBoost Intel; lezen of bewaren levert geen XP op.')+'</p></div><div class="sb-auto-home-items">'+(top.length?top.map(x=>'<a href="#/glitches?filter='+encodeURIComponent(x.category==='Cheats'?'Cheats':x.category==='Patches'?'Patches':'Glitches')+'"><strong>'+esc(x.title)+'</strong><small>'+esc(labels[x.category]||x.category||'Update')+' · '+esc(x.channelName||x.source||'Community')+'</small></a>').join(''):'<p class="sb-auto-home-empty">De nieuwste ontdekkingen verschijnen hier automatisch.</p>')+'</div><a class="sb-auto-home-all" href="#/glitches">Bekijk alles →</a></section>';
 }
 function initHome(){
  const run=()=>{const host=document.querySelector('#home-auto-content-slot,[data-sb-auto-home-slot]');if(host){const html=homeStrip();if(host.innerHTML!==html)host.innerHTML=html;}};
  run();document.addEventListener('sb-auto-content-ready',run);
  if(!window.__sbAutoHomeObserver){
   window.__sbAutoHomeObserver=new MutationObserver(records=>{
    const host=document.querySelector('#home-auto-content-slot,[data-sb-auto-home-slot]');
    // Ignore mutations produced inside the injected slot itself. Only rerun when
    // the upstream shell changes/replaces the slot, preventing observer feedback.
    if(host&&records.every(record=>record.target===host||host.contains(record.target)))return;
    run();
   });
   window.__sbAutoHomeObserver.observe(document.body,{childList:true,subtree:true});
  }
 }
 Promise.all([load('auto_clips.json'),load('auto_news.json')]).then(([c,n])=>{clips=c;news=n;ready=true;document.dispatchEvent(new CustomEvent('sb-auto-content-ready'));if(activeView&&location.hash.startsWith('#/glitches'))render(activeView,activeParams);initHome();}).catch(()=>{ready=true;initHome();});
 window.SocialBoostGta6Content={render,homeStrip};
 // app.js may finish its initial async boot before this deferred asset executes.
 // Hydrate a directly opened #/glitches route once this module is available.
 if(location.hash.startsWith('#/glitches')){
  const host=document.querySelector('#view,[data-view],main#content')||document.querySelector('main');
  if(host)render(host,new URLSearchParams(location.hash.split('?')[1]||''));
 }
 initHome();
})();