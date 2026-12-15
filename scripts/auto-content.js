/* SocialBoost GTA VI Auto Content — metadata only. */
(() => {
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const load=async name=>{const r=await fetch('/api/'+name+'?v=1',{headers:{Accept:'application/json'}});if(!r.ok)throw Error('Feed unavailable');const d=await r.json();return Array.isArray(d)?d:(d.items||[]);};
 const safeHttps=value=>{try{const u=new URL(String(value||''));return u.protocol==='https:'?u.href:'';}catch{return '';};};
 const labels={'Glitches':'Glitches & Clips','Cheats':'Cheats','GTA Online':'GTA Online','Patches':'Patches','GTA VI News':'GTA VI News'};
 let clips=[],news=[];
 const card=x=>{
  const source=x.sourceType==='Official'?'Official':(x.channelName||x.source||'Community');
  const date=x.publishedAt?new Date(x.publishedAt).toLocaleDateString('nl-NL'):'';
  const sourceUrl=safeHttps(x.sourceUrl);
  const video=x.videoId?'<div class="sb-auto-player" data-video="'+esc(x.videoId)+'"><button type="button" class="sb-auto-load-video">Video laden</button><small>Externe YouTube-video · '+esc(source)+'</small></div>':(sourceUrl?'<a class="sb-auto-source" href="'+esc(sourceUrl)+'" target="_blank" rel="noopener noreferrer">Lees bij de bron ↗</a>':'');
  return '<article class="sb-auto-card"><div class="sb-auto-meta"><span>'+esc(labels[x.category]||x.category||'Update')+'</span><span>'+esc(source)+'</span></div><h3>'+esc(x.title)+'</h3><time>'+esc(date)+'</time><p>'+esc(x.summary||'')+'</p>'+video+'</article>';
 };
 function bindVideo(el){const b=el.querySelector('button');if(!b)return;b.addEventListener('click',()=>{const id=el.dataset.video;if(!/^[A-Za-z0-9_-]{11}$/.test(id))return;const f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(id);f.title='YouTube video';f.loading='lazy';f.referrerPolicy='strict-origin-when-cross-origin';f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';f.allowFullscreen=true;el.replaceChildren(f);},{once:true});}
 const all=()=>[...clips,...news].sort((a,b)=>String(b.publishedAt||'').localeCompare(String(a.publishedAt||'')));
 let activeView=null, activeParams=new URLSearchParams();
 function render(view,params=new URLSearchParams()){
  activeView=view; activeParams=new URLSearchParams(params);
  const filter=params.get('filter')||'Alles';
  const rows=all().filter(x=>filter==='Alles'||(filter==='Glitches & Clips'?(!!x.videoId||x.category==='Glitches'):x.category===filter));
  view.innerHTML='<main class="sb-auto-page"><header><span class="sb-auto-kicker">SOCIALBOOST / INTEL & MEDIA</span><h1>Laatste Glitches, Cheats & Online Updates</h1><p>Een automatisch bijgewerkte selectie met zichtbare bronnen. Communitytips zijn niet officieel door Rockstar bevestigd.</p></header><nav class="sb-auto-filters" aria-label="Content filter">'+['Alles','Glitches & Clips','Cheats','GTA Online','Patches','GTA VI News'].map(x=>'<a href="#/glitches?filter='+encodeURIComponent(x)+'" class="'+(filter===x?'active':'')+'">'+esc(x)+'</a>').join('')+'</nav><section class="sb-auto-grid">'+(rows.map(card).join('')||'<p class="sb-auto-empty">Nog geen updates gevonden. De feed wordt automatisch bijgewerkt.</p>')+'</section></main>';
  view.querySelectorAll('.sb-auto-player').forEach(bindVideo);
 }
 function homeStrip(){return '<section class="sb-auto-home" id="sb-auto-content-home"><div><span class="sb-auto-kicker">INTEL / VERS VAN DE PERS</span><h2>Laatste Glitches, Cheats & Online Updates</h2><p>Nieuwe clips en updates, met duidelijke bronvermelding.</p></div><a href="#/glitches">Bekijk alle updates ↗</a></section>';}
 Promise.all([load('auto_clips.json'),load('auto_news.json')]).then(([c,n])=>{clips=c;news=n;document.dispatchEvent(new CustomEvent('sb-auto-content-ready'));if(activeView&&location.hash.startsWith('#/glitches'))render(activeView,activeParams);}).catch(()=>{});
 window.SocialBoostAutoContent={render,homeStrip};
})();