(function(){
  var P=window.SB_PROG,S=window.SB_PLAYER,nf=new Intl.NumberFormat('nl-NL'),$=function(i){return document.getElementById(i)};
  var LABEL={discovery:'Locatie ontdekken',collectible:'Collectible afvinken',guide_step:'Gidsstap voltooien',trophy:'Trophy behalen',challenge:'Challenge voltooien',daily_login:'Dagelijks inloggen'};
  var ICON={discovery:'pin',collectible:'bino',guide_step:'book',trophy:'trophy',challenge:'flag',daily_login:'bolt'};
  var RICON={badge:'shield',profile_accent:'star',title:'user',profile_frame:'user',theme:'layers',bundle:'gift',collection_capacity:'layers'};
  var GARAGE=[6,50];
  var state='user';
  function level(xp){var L=P.levels,cur=L[0];for(var i=0;i<L.length;i++)if(xp>=L[i][2])cur=L[i];return{cur:cur,next:L[cur[0]]||null}}
  function ic(n){return '<i data-i="'+n+'"></i>'}
  function bar(p,c){return '<div class="bar '+(c||'')+'"><span style="width:'+p+'%"></span></div>'}
  function pct(a){return a[1]?Math.round(a[0]/a[1]*100):0}
  function data(){
    if(state==='guest')return{xp:0,streak:0,ach:[0,30],col:[0,100],dis:[0,200],tro:[0,20],cha:[0,40],gar:[0,50],tot:0,tag:'Gast'};
    return{xp:S.xp,streak:S.streak,ach:S.achievements,col:S.collectibles,dis:S.discoveries,tro:S.trophies,cha:S.challenges,gar:GARAGE,tot:S.total,tag:S.tag};
  }
  function render(){
    var d=data(),g=state==='guest',l=level(d.xp),cur=l.cur,next=l.next;
    var p=next?Math.round((d.xp-cur[2])/(next[2]-cur[2])*100):100;
    $('sampleTag').style.display=g?'none':'';$('guestBar').hidden=!g;$('streakBox').style.display=g?'none':'';
    $('tag').textContent=d.tag;$('pcTag').textContent=d.tag;$('idTag').textContent=d.tag;
    $('lvl').textContent=cur[0];$('rank').textContent=cur[1];$('xpLine').textContent=nf.format(d.xp)+' XP';
    $('nextName').textContent=next?next[1]:'';$('xpMeta').textContent=next?'nog '+nf.format(next[2]-d.xp)+' XP naar level '+next[0]:'Maximaal level';
    $('streak').textContent=d.streak;
    var eliteXp=P.levels[P.elite.level-1][2],ep=Math.min(100,Math.round(d.xp/eliteXp*100));
    $('eliteLbl').textContent='level '+P.elite.level+' · '+ep+'%';
    requestAnimationFrame(function(){$('xpBar').style.width=p+'%';$('eliteBar').style.width=ep+'%';$('ringArc').style.strokeDashoffset=276.46*(1-p/100)});
    var rk=cur[1]+' · level '+cur[0];$('pcRank').textContent=rk;$('idRank').textContent=rk;
    // missions (sample)
    var M=g?[]:[['Ontdek 2 locaties',1,2,10],['Vink 3 gidsstappen af',2,3,5],['Log in vandaag',1,1,5]];
    $('missions').innerHTML=g?'<li><span></span><div><b>Maak een account om dagelijkse uitdagingen te spelen.</b></div><span></span></li>':M.map(function(m){var done=m[1]>=m[2];return '<li class="'+(done?'done':'')+'"><span class="ck">'+ic('check')+'</span><div><b>'+m[0]+'</b><small>'+m[1]+' / '+m[2]+'</small>'+bar(Math.round(m[1]/m[2]*100),done?'te':'')+'</div><em class="xpc">+'+m[3]+' XP</em></li>'}).join('');
    // streak days
    var h='';for(var i=1;i<=7;i++){h+='<span class="'+(i<=d.streak?'f':(i===d.streak+1&&!g?'t':''))+'">'+i+'</span>'}$('days').innerHTML=h;
    $('streakNote').textContent=g?'Met een account bouw je een reeks op.':'Reeks van '+d.streak+' dagen. Kom morgen terug om hem te verlengen.';
    // earn
    $('earn').innerHTML=P.actions.map(function(a){return '<a href="#">'+ic(ICON[a[0]]||'star')+'<b>'+(LABEL[a[0]]||a[1])+'</b><small>'+(a[3]?'max. '+a[3]+' per dag':'geen daglimiet')+'</small><em class="xpc">+'+a[2]+' XP</em></a>'}).join('');
    // stat list
    var SL=[['trophy','Achievements',d.ach[0]+' / '+d.ach[1]],['bino','Collectibles',d.col[0]+' / '+d.col[1]],['pin','Ontdekkingen',d.dis[0]+' / '+d.dis[1]],['flag','Totale voortgang',d.tot+'%']];
    $('statlist').innerHTML=SL.map(function(s){return '<li>'+ic(s[0])+s[1]+'<span>'+s[2]+'</span>'+ic('chev')+'</li>'}).join('');
    // next reward
    var nr=P.rewards.filter(function(r){return r[0]>cur[0]})[0];
    $('nextReward').innerHTML=nr?'<div class="rw1"><span class="gi">'+ic(RICON[nr[2]]||'gift')+'</span><div><b>'+nr[1]+' · level '+nr[0]+'</b><small>'+nr[3]+'. Nog '+nf.format(P.levels[nr[0]-1][2]-d.xp)+' XP.</small></div></div>':'<p class="note">Alle rewards vrijgespeeld.</p>';
    // reis
    var C=[['Ontdekte locaties',d.dis],['Collectibles',d.col],['Achievements',d.ach],['Uitdagingen',d.cha],['Trophies',d.tro],['Garage en voertuigen',d.gar]];
    var unlocked=P.rewards.filter(function(r){return r[0]<=cur[0]}).length;
    C.push(['Level rewards',[unlocked,P.rewards.length]]);
    $('cats').innerHTML=C.map(function(c){return '<li><b>'+c[0]+'<span>'+c[1][0]+' / '+c[1][1]+'</span></b>'+bar(pct(c[1]),c[0]==='Collectibles'||c[0]==='Trophies'?'te':'')+'</li>'}).join('');
    $('mDisc').textContent=d.dis[0]+' / '+d.dis[1];$('mCol').textContent=d.col[0]+' / '+d.col[1];$('mTot').textContent=d.tot+'%';
    var MS=[['Eerste ontdekking',true,''],['Level 5 bereikt',cur[0]>=5,''],['10 collectibles gevonden',d.col[0]>=10,''],['Level 10 · Streetwise',cur[0]>=10,next&&cur[0]<10?'nog '+nf.format(P.levels[9][2]-d.xp)+' XP':''],['Elite · Syndicate (level 35)',cur[0]>=35,'nog '+nf.format(Math.max(0,eliteXp-d.xp))+' XP']];
    if(g)MS=MS.map(function(m,i){return [m[0],false,m[2]]});
    $('miles').innerHTML=MS.map(function(m){return '<li class="'+(m[1]?'d':'')+'">'+ic(m[1]?'check':'lock')+m[0]+'<small>'+m[2]+'</small></li>'}).join('');
    $('rwCnt').textContent=unlocked+' van '+P.rewards.length+' vrijgespeeld';
    var nxt=P.rewards.filter(function(r){return r[0]>cur[0]})[0];
    $('rewards').innerHTML=P.rewards.map(function(r){var u=r[0]<=cur[0],n=nxt&&nxt===r;return '<li class="'+(u?'u':n?'n':'l')+'"><span class="gi">'+ic(u?(RICON[r[2]]||'gift'):'lock')+'</span><div><b>'+r[1]+'</b><small>'+r[3]+'</small></div><span class="lv">LVL '+r[0]+'</span></li>'}).join('');
    var nr2=document.getElementById('nextReward2');if(nr2)nr2.innerHTML=$('nextReward').innerHTML;
    var RT=P.elite.stars.map(function(L){return [L,'Ster op level '+L,d.xp>=P.levels[L-1][2],P.levels[L-1][2]-d.xp]});
    $('route').innerHTML=RT.map(function(r,i){var last=i===RT.length-1;return '<li class="'+(r[2]?'d':'')+(last?' e':'')+'"><span class="st">'+ic(r[2]?'check':(last?'star':'lock'))+'</span>'+(last?'Elite · Syndicate (level '+r[0]+')':r[1])+'<small>'+(r[2]?'behaald':'nog '+nf.format(r[3])+' XP')+'</small></li>'}).join('');
    // profiel
    var SG=[[nf.format(d.xp),'Totale XP'],[cur[0],'Level'],[d.streak,'Dagen streak'],[d.dis[0],'Ontdekkingen'],[d.col[0],'Collectibles'],[d.tro[0],'Trophies']];
    $('statGrid').innerHTML=SG.map(function(s){return '<div><b>'+s[0]+'</b><span>'+s[1]+'</span></div>'}).join('');
    var AN=['Eerste stap','Ontdekker','Verzamelaar','Gids-lezer','Wheelman','Early bird','Kaartkenner','Trophy jager','Garage vol','Streak 7','Elite','Legend'],AU=g?0:d.ach[0];
    $('ach').innerHTML=AN.map(function(n,i){return '<div class="'+(i<AU?'u':'')+'"><span>'+ic(i<AU?'trophy':'lock')+'</span>'+n+'</div>'}).join('');
    $('hdrAv').textContent=g?'?':'J';
    window.sbIcons&&window.sbIcons();
  }
  // tabs
  function tab(n){
    document.querySelectorAll('.tab').forEach(function(t){var on=t.dataset.tab===n;t.classList.toggle('on',on);t.setAttribute('aria-selected',on)});
    document.querySelectorAll('.panel').forEach(function(p){var on=p.id==='p-'+n;p.classList.toggle('on',on);p.hidden=!on});
    try{history.replaceState(null,'','#'+n)}catch(e){}
  }
  document.querySelectorAll('.tab').forEach(function(t){t.onclick=function(){tab(t.dataset.tab)};t.onkeydown=function(e){var a=[].slice.call(document.querySelectorAll('.tab')),i=a.indexOf(t);if(e.key==='ArrowRight'){a[(i+1)%3].focus();tab(a[(i+1)%3].dataset.tab)}if(e.key==='ArrowLeft'){a[(i+2)%3].focus();tab(a[(i+2)%3].dataset.tab)}}});
  document.querySelectorAll('[data-go]').forEach(function(b){b.onclick=function(){tab(b.dataset.go);window.scrollTo({top:0,behavior:'smooth'})}});
  document.querySelectorAll('.tg').forEach(function(t){t.onclick=function(){var on=t.classList.toggle('on');t.setAttribute('aria-checked',on)}});
  document.querySelectorAll('.chips button').forEach(function(b){b.onclick=function(){document.querySelectorAll('.chips button').forEach(function(x){x.classList.remove('on')});b.classList.add('on')}});
  $('pvUser').onclick=function(){state='user';this.classList.add('on');$('pvGuest').classList.remove('on');render()};
  $('pvGuest').onclick=function(){state='guest';this.classList.add('on');$('pvUser').classList.remove('on');render()};
  var h=(location.hash||'').slice(1);render();if(['vandaag','reis','profiel'].indexOf(h)>-1)tab(h);
  if(/[?&]state=guest/.test(location.search))$('pvGuest').click();
})();
