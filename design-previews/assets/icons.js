/* Minimal icon set (stroke icons). <i data-i="name"></i> is replaced by inline SVG. */
(function(){
var P={
home:'<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
book:'<path d="M4 5a2 2 0 012-2h6v17H6a2 2 0 00-2 2z"/><path d="M20 5a2 2 0 00-2-2h-6v17h6a2 2 0 012 2z"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
bell:'<path d="M6 16V11a6 6 0 1112 0v5l2 2H4z"/><path d="M10 21h4"/>',
pin:'<path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/>',
bino:'<circle cx="6.5" cy="16" r="3.5"/><circle cx="17.5" cy="16" r="3.5"/><path d="M6.5 12.5L9 5h2v7M17.5 12.5L15 5h-2v7M10 14h4"/>',
trophy:'<path d="M8 4h8v6a4 4 0 01-8 0z"/><path d="M8 6H4v1a4 4 0 004 4M16 6h4v1a4 4 0 01-4 4M12 14v4M8 21h8M10 18h4"/>',
flag:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
rocket:'<path d="M5 15c-1.5 1-2 4-2 6 2 0 5-.5 6-2M14 4c3-2 6-1.5 6-1.5S20.5 6 18.5 9L12 15.5 8.5 12z"/><circle cx="15" cy="9" r="1.5"/><path d="M8 12.5L5 12l2-3 3.5-.5M12 16l.5 3.5 3-2 .5-3"/>',
arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
chev:'<path d="M9 5l7 7-7 7"/>',
flame:'<path d="M12 22c4 0 7-2.8 7-7 0-3-1.8-5-3.2-6.6-.8 1.7-1.7 2.4-2.8 2.6C13 7.5 12 4.6 9.5 2 9 6 5 8.5 5 15c0 4.2 3 7 7 7z"/>',
star:'<path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.8 6.4 20l1.3-6.2L3 9.5l6.3-.7z"/>',
lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
check:'<path d="M5 12.5l4.5 4.5L19 7"/>',
gamepad:'<path d="M7 8h10a4 4 0 014 4l1 5a2.5 2.5 0 01-4.2 2L15 17H9l-2.8 2A2.5 2.5 0 012 17l1-5a4 4 0 014-4z"/><path d="M8 11v3M6.5 12.5h3M15.5 11.5h.01M17.5 13.5h.01"/>',
menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3h0a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8v0a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
heart:'<path d="M12 21s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 6-8 11-8 11z"/>',
car:'<path d="M5 16V11l2-5h10l2 5v5M3 16h18v3H3zM7 13h.01M17 13h.01"/>',
news:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
play:'<circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/>',
layers:'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
gift:'<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M12 9v12M3 13h18M12 9c-3 0-5-1-5-3s3-3 5 0c2-3 5-2 5 0s-2 3-5 3z"/>',
bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'
};
function run(r){(r||document).querySelectorAll('i[data-i]').forEach(function(e){if(e.firstChild)return;var p=P[e.dataset.i];if(p)e.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>';e.setAttribute('aria-hidden','true')})}
window.sbIcons=run;if(document.readyState!=='loading')run();else document.addEventListener('DOMContentLoaded',function(){run()});
})();
