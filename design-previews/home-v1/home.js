(function(){
  var P=window.SB_PROG,S=window.SB_PLAYER,$=function(i){return document.getElementById(i)};
  var nf=new Intl.NumberFormat('nl-NL');
  function level(xp){var L=P.levels,cur=L[0];for(var i=0;i<L.length;i++){if(xp>=L[i][2])cur=L[i]}var nx=L[cur[0]]||null;return{cur:cur,next:nx}}
  function render(mode){
    var guest=mode==='guest';
    $('sampleTag').style.display=guest?'none':'';
    if(guest){
      $('progTitle').textContent='Start jouw Leonida-reis';
      $('lvl').textContent='1';$('xpNow').textContent='0';$('xpNext').textContent=nf.format(P.levels[1][2]);$('xpBar').style.width='0%';
      $('xpHint').textContent='Maak een gratis account om XP te verdienen en je voortgang te bewaren.';
      $('sAch').textContent='0 / 30';$('sCol').textContent='0 / 100';$('sTot').textContent='0%';return;
    }
    var l=level(S.xp),pct=l.next?Math.round((S.xp-l.cur[2])/(l.next[2]-l.cur[2])*100):100;
    $('progTitle').textContent='Jouw voortgang';
    $('lvl').textContent=l.cur[0];$('xpNow').textContent=nf.format(S.xp);$('xpNext').textContent=nf.format(l.next?l.next[2]:S.xp);
    requestAnimationFrame(function(){$('xpBar').style.width=pct+'%'});
    var elite=P.levels[P.elite.level-1][2];
    $('xpHint').textContent=l.cur[1]+' · nog '+nf.format(l.next[2]-S.xp)+' XP naar level '+l.next[0];
    $('sAch').textContent=S.achievements[0]+' / '+S.achievements[1];$('sCol').textContent=S.collectibles[0]+' / '+S.collectibles[1];$('sTot').textContent=S.total+'%';
  }
  $('pvUser').onclick=function(){this.classList.add('on');$('pvGuest').classList.remove('on');render('user')};
  $('pvGuest').onclick=function(){this.classList.add('on');$('pvUser').classList.remove('on');render('guest')};
  render('user');
})();
