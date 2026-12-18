'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const URL = 'https://player-test.socialboost.nl/#/socialboost-intel';
const news = {updatedAt:'2026-12-16T08:00:00Z',items:[
 {id:'https://www.rockstargames.com/newswire/article/test',title:'Rockstar announces a new GTA VI update',summary:'Official Rockstar update details.',publishedAt:'2026-12-16T07:00:00Z',category:'Patches',source:'Rockstar Games Newswire',channelName:'Rockstar Games Newswire',sourceType:'Official',sourceUrl:'https://www.rockstargames.com/newswire/article/test',verificationStatus:'Officiële bron',gameMode:'Niet bevestigd'},
 {id:'https://www.ign.com/articles/test-gta-6',title:'GTA 6 preview: new details explained',summary:'Independent editorial coverage.',publishedAt:'2026-12-15T07:00:00Z',category:'GTA VI News',source:'IGN',channelName:'IGN',sourceType:'Publisher',sourceUrl:'https://www.ign.com/articles/test-gta-6',verificationStatus:'Redactionele berichtgeving',gameMode:'Niet bevestigd'}
]};
const videos = {updatedAt:'2026-12-16T08:00:00Z',items:[
 {id:'https://www.youtube.com/watch?v=abcdefghijk',videoId:'abcdefghijk',title:'GTA VI new vehicle discovery',summary:'Community discovery, not independently tested.',publishedAt:'2026-12-16T07:30:00Z',category:'Rare Vehicles',source:'Test channel',channelName:'Test channel',sourceType:'Community',sourceUrl:'https://www.youtube.com/watch?v=abcdefghijk',verificationStatus:'Community · niet geverifieerd',gameMode:'Niet bevestigd'},
 {id:'https://www.youtube.com/watch?v=lmnopqrstuv',videoId:'lmnopqrstuv',title:'GTA VI cheat codes discussion',summary:'Community discussion; codes are not verified.',publishedAt:'2026-12-15T07:30:00Z',category:'Cheats',source:'Test channel',channelName:'Test channel',sourceType:'Community',sourceUrl:'https://www.youtube.com/watch?v=lmnopqrstuv',verificationStatus:'Community · niet geverifieerd',gameMode:'Niet bevestigd'}
]};

async function dismissStartupOverlays(page) {
 await page.evaluate(() => {
  // The host's first-visit panels are custom fixed overlays without consistent
  // dialog semantics. Remove only the fixed panel that contains each known title.
  const removePanelByText = phrase => {
   const candidates = [...document.querySelectorAll('body *')]
    .filter(element => element.children.length < 3 && (element.textContent || '').trim().toUpperCase().includes(phrase))
    .sort((a,b) => (a.textContent || '').length - (b.textContent || '').length);
   let node = candidates[0];
   while (node && node !== document.body) {
    const rect = node.getBoundingClientRect();
    if (rect.width >= 300 && rect.height >= 80) { node.remove(); return true; }
    node = node.parentElement;
   }
   return false;
  };
  removePanelByText('THE GTA WIKI');
  removePanelByText('SOCIALBOOST PRIVACY');
  document.querySelectorAll('dialog[open]').forEach(dialog => { try { dialog.close(); } catch { dialog.remove(); } });
  document.querySelectorAll('[role="dialog"],[aria-modal="true"]').forEach(element => element.remove());
 });
 await page.waitForTimeout(250);
 assert.equal(await page.locator('body').innerText().then(text => /THE GTA WIKI|SOCIALBOOST PRIVACY/i.test(text)),false,'First-visit consent and collaborator overlays must be dismissed before testing feed controls');
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:1365,height:1000},locale:'nl-NL',serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/content/socialboost_news.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(news)}));
 await page.route('**/content/socialboost_videos.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(videos)}));
 const response=await page.goto(URL,{waitUntil:'networkidle',timeout:60000});
 await dismissStartupOverlays(page);
 if((await page.title()).includes('Even geduld')){console.log('Content Hub browser test skipped: Cloudflare edge challenge.');await browser.close();return;}
 assert.equal(response?.status(),200);
 await page.locator('.sb-ch-featured-news').waitFor({state:'visible',timeout:15000});
 await page.locator('.sb-ch-featured-video').waitFor({state:'visible',timeout:15000});
 const currentIntelScript=await page.evaluate(()=>[...document.scripts].some(script=>script.src.includes('socialboost-content.js?v=20261218-6')));
 assert.equal(currentIntelScript,true,'The browser must load the current cache-busted SocialBoost Intel client');
 assert.equal(await page.locator('.sb-content-hub').count(),1,'Content Hub must have exactly one root; nested duplicate roots break interactions');
 assert.equal(await page.locator('.sb-ch-featured').count(),1);
 assert.equal(await page.locator('.sb-ch-tabs a[href="#/socialboost-saved"]').count(),1,'SocialBoost Intel saved list must use its own route namespace');
 assert.equal(await page.locator('.sb-ch-separation').count(),1,'users must see the explicit separation from GTA 6 HQ');
 assert.match(await page.locator('.sb-ch-separation').innerText(),/niet in GTA 6 HQ/i);
 assert.equal(await page.locator('.sb-content-hub a[href="#/saved"]').count(),0,'SocialBoost Intel must not reuse GTA 6 HQ saved route');
 assert.equal(await page.locator('.sb-content-hub a[href="#/news"]').count(),0,'SocialBoost Intel must not reuse GTA 6 HQ news route');
 assert.ok(await page.locator('a[href="#/saved"]').count() >= 1,'GTA 6 HQ Saved navigation must remain available');
 // The original HQ navigation labels its feed "News and Intel"; its route is owned upstream.
 assert.match(await page.locator('body').innerText(),/News and Intel/i,'GTA 6 HQ news navigation must remain visible');
 // Existing upstream notices may appear asynchronously after the route has rendered.
 await dismissStartupOverlays(page);
 const cheatsFilter = page.locator('.sb-ch-filters [data-filter="cheats"]');
 const filterHit = await cheatsFilter.evaluate(el => {
   const rect = el.getBoundingClientRect();
   const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
   return {isTarget:top === el || el.contains(top),topTag:top?.tagName||'',topId:top?.id||'',topClass:top?.className?.toString?.()||'',topText:top?.textContent?.trim?.().slice(0,80)||''};
 });
 assert.equal(filterHit.isTarget,true,'A modal/overlay must not cover the Intel filter controls: '+JSON.stringify(filterHit));
 await cheatsFilter.evaluate(el => el.click());
 try {
   await page.waitForFunction(() => {
     const active = document.querySelector('.sb-ch-filters [data-filter="cheats"]')?.classList.contains('is-active');
     const count = document.querySelector('.sb-ch-results strong')?.textContent.trim();
     return active && count === '1 items';
   }, null, {timeout:10000});
 } catch (error) {
   const diagnostic = await page.evaluate(() => {
     const root = document.querySelector('.sb-content-hub');
     const button = document.querySelector('.sb-ch-filters [data-filter="cheats"]');
     return {
       filterHit,
       url: location.href,
       title: document.title,
       hubApi: !!window.SocialBoostContentHub,
       scriptUrls: [...document.scripts].map(script => script.src).filter(src => src.includes('socialboost-content')),
       roots: [...document.querySelectorAll('.sb-content-hub')].map(node => ({className:node.className, bound:node.dataset.sbHubEventsBound, connected:node.isConnected})),
       filter: button ? {className:button.className, disabled:button.disabled, html:button.outerHTML, rect:(()=>{const r=button.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()} : null,
       resultLabel: document.querySelector('.sb-ch-results')?.innerText || null,
       cards: [...document.querySelectorAll('.sb-ch-grid > .sb-ch-card')].map(card => ({title:card.querySelector('h3')?.textContent.trim(),category:card.querySelector('.sb-ch-category')?.textContent.trim()})),
       feedState: document.querySelector('.sb-ch-empty')?.innerText || null
     };
   });
   throw new Error('Cheats filter diagnostic: ' + JSON.stringify(diagnostic) + ' | ' + error.message);
 }
 const cheatCards = page.locator('.sb-ch-grid > .sb-ch-card');
 const cheatSnapshot = await cheatCards.evaluateAll(cards => cards.map(card => ({title:card.querySelector('h3')?.textContent.trim(),category:card.querySelector('.sb-ch-category')?.textContent.trim()})));
 if (cheatSnapshot.length !== 1 || cheatSnapshot[0]?.category !== 'Cheats' || !/cheat codes/i.test(cheatSnapshot[0]?.title || '')) {
   throw new Error('Cheats filter returned unexpected cards: ' + JSON.stringify({resultLabel:await page.locator('.sb-ch-results').innerText(),cards:cheatSnapshot}));
 }
 await page.goto('https://player-test.socialboost.nl/#/socialboost-videos',{waitUntil:'networkidle'});
 await dismissStartupOverlays(page);
 await page.locator('.sb-ch-card').first().waitFor({state:'visible'});
 await page.locator('.sb-ch-load-video').first().click();
 await page.locator('.sb-ch-player iframe').waitFor({state:'visible'});
 const embed=await page.locator('.sb-ch-player iframe').first().getAttribute('src');
 assert.match(embed,/youtube-nocookie\.com\/embed\//,'YouTube embed should load only after explicit click');
 // Mijn Leonida's promised #/news destination must resolve to the GTA VI news feed,
 // not the upstream WASTED fallback. Keep SocialBoost Intel's own route separate.
 await page.goto('https://player-test.socialboost.nl/#/news',{waitUntil:'networkidle'});
 await dismissStartupOverlays(page);
 await page.locator('.sb-content-hub').waitFor({state:'visible',timeout:15000});
 assert.match(await page.locator('.sb-ch-hero h1').innerText(),/Nieuws & updates/i);
 assert.equal(await page.locator('.sb-ch-separation').count(),1);
 const mobile=await context.newPage();
 await mobile.setViewportSize({width:390,height:844});
 await mobile.goto(URL,{waitUntil:'networkidle'});
 await mobile.locator('dialog[open]').evaluateAll(dialogs=>dialogs.forEach(dialog=>dialog.close()));
 const layout=await mobile.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,featured:getComputedStyle(document.querySelector('.sb-ch-featured')).gridTemplateColumns,offenders:[...document.querySelectorAll('body *')].map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {tag:el.tagName,cls:typeof el.className==='string'?el.className:'',id:el.id,left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width),scrollWidth:el.scrollWidth,overflowX:s.overflowX,position:s.position};}).filter(x=>x.right>innerWidth+1||x.left< -1).sort((a,b)=>b.right-a.right).slice(0,20)}));
 assert.equal(layout.width,layout.viewport,'mobile Content Hub must not overflow horizontally: '+JSON.stringify(layout));
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({httpStatus:response?.status(),featured:true,cheatsFilter:true,savedReadingList:true,clickToLoadEmbed:embed,mobile,errors},null,2));
 await browser.close();
})().catch(error=>{console.error(error);process.exit(1);});
