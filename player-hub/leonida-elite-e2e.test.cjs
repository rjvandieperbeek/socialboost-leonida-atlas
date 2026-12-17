'use strict';

const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const csrf='e'.repeat(64);

function ok(route,data,status=200){
 return route.fulfill({status,contentType:'application/json',body:JSON.stringify({ok:true,data})});
}
function denied(route,status=403){
 return route.fulfill({status,contentType:'application/json',body:JSON.stringify({ok:false,error:{code:'FORBIDDEN',message:'Geen toegang in deze test.'}})});
}
async function installMocks(page,authenticated,calls){
 let unlocked=false;
 await page.route('**/api/v1/**',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname,method=request.method();
  let body={};try{body=request.postDataJSON()||{};}catch{}
  calls.push({path,method,body});
  if(path==='/api/v1/session'&&method==='GET')return ok(route,{authenticated,csrfToken:authenticated?csrf:null,user:authenticated?{id:'elite-qa',email:'elite-qa@example.test',emailVerified:true}:null,googleClientId:''});
  if(path==='/api/v1/profile'&&method==='GET')return ok(route,{profile:{gamertag:'Elite QA',avatar:'🎮',bio:'Testspeler',visibility:'private',statsVisibility:[]}});
  if(path==='/api/v1/progression'&&method==='GET')return ok(route,{totalXp:2500,level:5,streakDays:2,recentEvents:[]});
  if(path==='/api/v1/progress'&&method==='GET')return ok(route,{progress:{'discovered-scoped':{story_mode:{jason:[],lucia:[],shared:[]},gta_online:{jason:[],lucia:[],shared:[]}}}});
  if(path==='/api/v1/progression/missions'&&method==='GET')return ok(route,{daily:{missions:[]},weekly:{missions:[]}});
  if(path==='/api/v1/progression/daily-login'&&method==='POST')return ok(route,{});
  if(path==='/api/v1/progression/onboarding-complete'&&method==='POST')return ok(route,{claimed:false,progression:{totalXp:2500,level:5,streakDays:2}});
  if(path==='/api/v1/admin/users'&&method==='GET')return denied(route);
  if(path==='/api/v1/elite'&&method==='GET')return ok(route,{
   unlocked,eligible:true,unlockedAt:unlocked?'2026-12-17 14:00:00':null,criteriaVersion:1,
   totalXp:2500,targetXp:2500,completedMissions:15,requiredMissions:15,
   completedCategories:3,requiredCategories:3,activityCategories:['Ontdekkingen','Collectible-missies','Gidsstappen'],
   progressPercent:100,nextStep:unlocked?'Leonida Elite is permanent aan je account gekoppeld.':'Alle voorwaarden zijn behaald. Activeer je permanente Elite-status.',
   statusMessage:unlocked?'Je hebt Leonida Elite verdiend. Deze status blijft permanent van jou.':'Je voldoet aan alle voorwaarden. Je kunt Leonida Elite nu claimen.'
  });
  if(path==='/api/v1/elite/evaluate'&&method==='POST'){
   assert.equal(authenticated,true,'only authenticated users can claim Elite');
   unlocked=true;
   return ok(route,{
    unlocked:true,eligible:true,unlockedAt:'2026-12-17 14:00:00',criteriaVersion:1,
    totalXp:2500,targetXp:2500,completedMissions:15,requiredMissions:15,
    completedCategories:3,requiredCategories:3,activityCategories:['Ontdekkingen','Collectibles','Gidsstappen'],
    progressPercent:100,nextStep:'Leonida Elite is permanent aan je account gekoppeld.',
    statusMessage:'Je hebt Leonida Elite verdiend. Deze status blijft permanent van jou.'
   });
  }
  return denied(route,404);
 });
}

(async()=>{
 const browser=await chromium.launch({headless:true});
 const errors=[];
 try{
  // Desktop: eligible player claims a permanent earned status, without payment or checkout.
  {
   const context=await browser.newContext({viewport:{width:1440,height:1000},locale:'nl-NL',serviceWorkers:'block'});
   const page=await context.newPage(),calls=[];
   page.on('pageerror',error=>errors.push(error.message));
   await installMocks(page,true,calls);
   const response=await page.goto('https://player-test.socialboost.nl/ux-demo.html?view=elite',{waitUntil:'networkidle',timeout:60000});
   assert.equal(response?.status(),200);
   await page.locator('#eliteProgressPanel').waitFor({state:'visible'}).catch(()=>{});
   await page.locator('#eliteClaimButton').waitFor({state:'visible',timeout:10000});
   assert.match(await page.locator('#eliteStatusMessage').innerText(),/Je voldoet aan alle voorwaarden/);
   assert.match(await page.locator('body').innerText(),/NIET KOPEN|100% GRATIS|PERMANENT TE VERDIENEN/i);
   const body=await page.locator('body').innerText();
   assert.doesNotMatch(body,/€7,99|Stripe|betaalmuur|abonnement/i);
   await page.locator('#eliteClaimButton').click();
   await page.waitForFunction(()=>document.querySelector('#eliteStatusMessage')?.textContent.includes('permanent van jou'));
   assert.equal(await page.locator('#eliteClaimButton').isVisible(),false);
   assert(calls.some(call=>call.method==='POST'&&call.path==='/api/v1/elite/evaluate'),'Elite claim must be server-authoritative');

   // Session planner is a free local tool and never awards XP.
   const progressionPostsBeforePlanner=calls.filter(call=>call.method==='POST'&&/progression\/(?:mission-claim|daily-login|onboarding-complete)|progress\/(?:sync|save)/.test(call.path)).length;
   await page.locator('#eliteSessionForm [name="gameMode"]').selectOption('gta_online');
   await page.locator('#eliteSessionForm [name="goal"]').fill('Plan een GTA Online crew-avond');
   await page.locator('#eliteSessionForm [name="notes"]').fill('Samen een route en doelen afspreken.');
   await page.locator('#eliteSessionForm button[type="submit"]').click();
   await page.locator('.elite-session-item').waitFor({state:'visible'});
   assert.match(await page.locator('.elite-session-item').innerText(),/GTA Online/);
   assert.match(await page.locator('.elite-session-item').innerText(),/Plan een GTA Online crew-avond/);
   const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('socialboost-elite-session-plan-v1')||'[]'));
   assert.equal(stored.length,1);
   assert.equal(stored[0].gameMode,'gta_online');
   assert.equal(stored[0].completed,false);
   await page.locator('.elite-session-item button').first().click();
   assert.equal(await page.locator('.elite-session-item').evaluate(el=>el.classList.contains('is-complete')),true);
   const progressionPostsAfterPlanner=calls.filter(call=>call.method==='POST'&&/progression\/(?:mission-claim|daily-login|onboarding-complete)|progress\/(?:sync|save)/.test(call.path)).length;
   assert.equal(progressionPostsAfterPlanner,progressionPostsBeforePlanner,'saving a session plan must not award XP or write progression');
   await page.locator('#eliteSyncButton').click();
   await page.locator('#accountModal').waitFor({state:'visible'});
   assert.equal(await page.locator('#accountProgressPanel').isVisible(),true,'Elite sync opens the account progress panel');

   await context.close();
  }
  // Mobile guest: can understand the Elite journey but cannot claim another player's status.
  {
   const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'nl-NL',serviceWorkers:'block'});
   const page=await context.newPage(),calls=[];
   page.on('pageerror',error=>errors.push(error.message));
   await installMocks(page,false,calls);
   const response=await page.goto('https://player-test.socialboost.nl/ux-demo.html?view=elite',{waitUntil:'networkidle',timeout:60000});
   assert.equal(response?.status(),200);
   await page.locator('#eliteStatusMessage').waitFor({state:'visible'});
   assert.match(await page.locator('#eliteStatusMessage').innerText(),/Log in/);
   assert.equal(await page.locator('#eliteClaimButton').isVisible(),false);
   const mobile=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
   assert(mobile.document<=mobile.viewport,'Elite page must not overflow on mobile');
   assert.equal(calls.some(call=>call.method==='POST'&&call.path==='/api/v1/elite/evaluate'),false);
   await context.close();
  }
  assert.deepEqual(errors,[],'no browser runtime errors');
  console.log('Leonida Elite desktop, claim, guest and mobile checks passed.');
 }catch(error){console.error(error);process.exitCode=1;}
 finally{await browser.close();}
})();
