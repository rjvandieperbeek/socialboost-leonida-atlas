/* global document, location, history, localStorage, navigator, URLSearchParams */
(function(){var d=document,h=d.documentElement;h.classList.add('js');var q=new URLSearchParams(location.search).get('lang'),s;try{s=localStorage.getItem('sb-legal-lang')}catch{/* storage is blocked: use the browser language */}
var l=q||s||((navigator.language||'nl').toLowerCase().indexOf('nl')===0?'nl':'en');if(l!=='en')l='nl';
function set(v,user){h.lang=v;d.querySelectorAll('[data-l]').forEach(function(e){e.classList.toggle('on',e.dataset.l===v)});d.querySelectorAll('.lang button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.set===v)});d.title=h.dataset[v];if(user){try{localStorage.setItem('sb-legal-lang',v)}catch{/* storage is blocked: use the browser language */}history.replaceState(null,'',location.pathname+'?lang='+v)}}
set(l);d.querySelectorAll('.lang button').forEach(function(b){b.onclick=function(){set(b.dataset.set,1)}})})();
