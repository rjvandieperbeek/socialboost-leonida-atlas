/* SocialBoost GTA VI Auto Content — metadata only. */
(() => {
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const load=async name=>{const r=await fetch('/api/'+name+'?v=1',{headers:{Accept:'application/json'}});if(!r.ok)throw Error('Feed unavailable');const d=await r.json();return Array.isArray(d)?d:(d.items||[]);};
 const safeHttps=value=>{try{const u=new URL(String(value||''));return u.protocol==='https:'?u.href:'';}catch{return '';};};
 const labels={'Glitches':'Glitches & Clips','Cheats':'Cheats','GTA Online':'GTA Online','Patches':'Patches','GTA VI News':'GTA VI News'};
 let clips=[],news=[];
 const card=x=>{
  const source=x.sourceType==='Official'?'Rockstar / Official':(x.channelName||x.source||'Community');
  const date=x.publishedAt?new Date(x.publishedAt).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'}):'';
  const sourceUrl=safeHttps(x.sourceUrl);
  const thumb=x.videoId&&/^[A-Za-z0-9_-]{11}$/.test(x.videoId)?'<div class="sb-auto-thumb"><img src="https://i.ytimg.com/vi/'+encodeURIComponent(x.videoId)+'/hqdefault.jpg" alt="" loading="lazy"><span>VIDEO</span></div>':'';
  const video=x.videoId?'<div class="sb-auto-player" data-video="'+esc(x.videoId)+'"><button type="button" class="sb-auto-load-video">▶ Video bekijken</button><small>Wordt via YouTube geladen na je klik</small></div>':(sourceUrl?'<a class="sb-auto-source" href="'+esc(sourceUrl)+'" target="_blank" rel="noopener noreferrer">Bekijk oorspronkelijke bron ↗</a>':'');
  return '<article class="sb-auto-card">'+thumb+'<div class="sb-auto-card-body"><div class="sb-auto-meta"><span class="sb-auto-category">'+esc(labels[x.category]||x.category||'Update')+'</span><time>'+esc(date)+'</time></div><h3>'+esc(x.title)+'</h3><p class="sb-auto-byline">'+esc(source)+'</p>'+(x.summary?'<p class="sb-auto-summary">'+esc(x.summary)+'</p>':'')+video+'</div></article>';
 };
 function bindVideo(el){const b=el.querySelector('button');if(!b)return;b.addEventListener('click',()=>{const id=el.dataset.video;if(!/^[A-Za-z0-9_-]{11}$/.test(id))return;const f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(id);f.title='YouTube video';f.loading='lazy';f.referrerPolicy='strict-origin-when-cross-origin';f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';f.allowFullscreen=true;el.replaceChildren(f);},{once:true});}
 const all=()=>[...clips,...news].sort((a,b)=>String(b.publishedAt||'').localeCompare(String(a.publishedAt||'')));
 let activeView=null, activeParams=new URLSearchParams();
 function render(view,params=new URLSearchParams()){
  activeView=view; activeParams=new URLSearchParams(params);
  const filter=params.get('filter')||'Alles';
  const rows=all().filter(x=>filter==='Alles'||(filter==='Glitches & Clips'?(!!x.videoId||x.category==='Glitches'):x.category===filter));
  view.innerHTML='<main class="sb-auto-page"><header class="sb-auto-hero"><div><span class="sb-auto-kicker">LEONIDA ATLAS / INTEL & MEDIA</span><h1>De nieuwste GTA VI ontdekkingen.</h1><p>Glitches, geheimen, video’s en updates — automatisch verzameld, met duidelijke bronvermelding.</p><div class="sb-auto-hero-note"><span class="sb-auto-live-dot"></span> Communitytips en officiële bronnen duidelijk gescheiden</div></div><div class="sb-auto-hero-mark" aria-hidden="true">VI</div></header><nav class="sb-auto-filters" aria-label="Content filter">'+['Alles','Glitches & Clips','Cheats','GTA Online','Patches','GTA VI News'].map(x=>'<a href="#/glitches?filter='+encodeURIComponent(x)+'" class="'+(filter===x?'active':'')+'">'+esc(x)+'</a>').join('')+'</nav><div class="sb-auto-results"><strong>'+rows.length+' updates</strong><span>Nieuwste eerst</span></div><section class="sb-auto-grid">'+(rows.map(card).join('')||'<div class="sb-auto-empty"><strong>De intel-feed wordt opgebouwd.</strong><p>Zodra de eerste automatische verzameling is afgerond, verschijnen hier nieuwe clips en updates.</p></div>')+'</section><p class="sb-auto-disclaimer">Community-informatie is niet automatisch door Rockstar Games bevestigd. Video’s worden pas na jouw klik bij YouTube geladen.</p></main>';
  view.querySelectorAll('.sb-auto-player').forEach(bindVideo);
 }
 function homeStrip(){return '<section class="sb-auto-home" id="sb-auto-content-home"><div><span class="sb-auto-kicker">INTEL / NIEUW BINNEN</span><h2>Nieuwe ontdekkingen in Leonida</h2><p>Glitches, video’s en updates uit de GTA-community.</p></div><a href="#/glitches">Bekijk alle intel <span aria-hidden="true">↗</span></a></section>';}
 Promise.all([load('auto_clips.json'),load('auto_news.json')]).then(([c,n])=>{clips=c;news=n;document.dispatchEvent(new CustomEvent('sb-auto-content-ready'));if(activeView&&location.hash.startsWith('#/glitches'))render(activeView,activeParams);}).catch(()=>{});
 window.SocialBoostAutoContent={render,homeStrip};
})();