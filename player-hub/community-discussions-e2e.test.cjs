'use strict';

const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const csrf='d'.repeat(64);

function ok(route,data,status=200){return route.fulfill({status,contentType:'application/json',body:JSON.stringify({ok:true,data})});}
function denied(route,status=403){return route.fulfill({status,contentType:'application/json',body:JSON.stringify({ok:false,error:{code:'FORBIDDEN',message:'Geen toegang in deze test.'}})});}

(async()=>{
 const browser=await chromium.launch({headless:true}),errors=[];
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'nl-NL',serviceWorkers:'block'});
  const page=await context.newPage(),calls=[];
  let posts=[
   {id:1,category:'discussion',title:'Wie heeft deze locatie al gevonden?',body:'Ik ben benieuwd naar jullie tips voor deze plek.',link_url:null,created_at:'2026-12-17 10:00:00',gamertag:'Atlas Tester',avatar:'🦈',public_slug:'atlas-tester',is_owner:0,comment_count:0,reaction_count:1,my_reaction:null}
  ];
  let comments=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/v1/**',async route=>{
   const request=route.request(),url=new URL(request.url()),path=url.pathname,method=request.method();
   let body={};try{body=request.postDataJSON()||{};}catch{}
   calls.push({path,method,body,search:url.search});
   if(path==='/api/v1/session'&&method==='GET')return ok(route,{authenticated:true,csrfToken:csrf,user:{id:'community-qa',email:'community-qa@example.test',emailVerified:true},googleClientId:''});
   if(path==='/api/v1/profile'&&method==='GET')return ok(route,{profile:{gamertag:'Community QA',avatar:'🎮',bio:'Testspeler',visibility:'private',statsVisibility:[]}});
   if(path==='/api/v1/progression'&&method==='GET')return ok(route,{totalXp:100,level:2,streakDays:1,recentEvents:[]});
   if(path==='/api/v1/progress'&&method==='GET')return ok(route,{progress:{'discovered-scoped':{story_mode:{jason:[],lucia:[],shared:[]},gta_online:{jason:[],lucia:[],shared:[]}}}});
   if(path==='/api/v1/progression/missions'&&method==='GET')return ok(route,{daily:{missions:[]},weekly:{missions:[]}});
   if(path==='/api/v1/progression/daily-login'&&method==='POST')return ok(route,{});
   if(path==='/api/v1/progression/onboarding-complete'&&method==='POST')return ok(route,{claimed:false,progression:{totalXp:100,level:2,streakDays:1}});
   if(path==='/api/v1/admin/users'&&method==='GET')return denied(route);
   if(path==='/api/v1/community/posts'&&method==='GET'){
    const category=url.searchParams.get('category');
    const items=posts.filter(item=>!category||item.category===category);
    return ok(route,{items,count:items.length,nextCursor:null});
   }
   if(path==='/api/v1/community/posts'&&method==='POST'){
    const item={id:2,category:body.category,title:body.title,body:body.body,link_url:body.linkUrl||null,created_at:'2026-12-17 10:10:00',gamertag:'Community QA',avatar:'🎮',public_slug:null,is_owner:1,comment_count:0,reaction_count:0,my_reaction:null};
    posts.unshift(item);return ok(route,{created:true,postId:2,status:'published'},201);
   }
   if(path==='/api/v1/community/posts/2/comments'&&method==='GET')return ok(route,{comments:comments.map(x=>({...x}))});
   if(path==='/api/v1/community/posts/2/comments'&&method==='POST'){
    comments.push({id:1,post_id:2,parent_comment_id:null,body:body.body,gamertag:'Community QA',avatar:'🎮'});
    posts[0].comment_count=comments.length;return ok(route,{created:true,commentId:1},201);
   }
   if(path==='/api/v1/community/posts/2/reaction'&&method==='POST'){
    posts[0].my_reaction=body.reaction;posts[0].reaction_count=1;return ok(route,{saved:true});
   }
   if(path==='/api/v1/community/post-reports'&&method==='POST')return ok(route,{submitted:true,reportId:10},202);
   return denied(route,404);
  });
  const response=await page.goto('https://player-test.socialboost.nl/ux-demo.html?view=community',{waitUntil:'networkidle',timeout:60000});
  assert.equal(response?.status(),200);
  await page.locator('#communityPostsFeed .community-post-card').first().waitFor({state:'visible',timeout:10000});
  assert.equal(await page.locator('#communityPostCount').innerText(),'1');
  assert.match(await page.locator('#communityPostsFeed').innerText(),/Wie heeft deze locatie al gevonden/);

  await page.locator('#communityPostForm [name="category"]').selectOption('question');
  await page.locator('#communityPostForm [name="title"]').fill('Waar kan ik beginnen?');
  await page.locator('#communityPostForm [name="body"]').fill('Ik zoek een goede eerste route door Leonida.');
  await page.locator('#communityPostForm [name="linkUrl"]').fill('https://example.com/route');
  await page.locator('#communityPostSubmit').click();
  await page.locator('#communityPostsFeed').getByText('Waar kan ik beginnen?').waitFor({state:'visible'});
  assert(calls.some(x=>x.method==='POST'&&x.path==='/api/v1/community/posts'),'new post must be saved through the API');

  await page.locator('[data-community-filter="question"]').click();
  assert.equal(await page.locator('#communityPostsFeed .community-post-card').count(),1);
  assert.match(await page.locator('#communityPostsFeed').innerText(),/Waar kan ik beginnen/);

  const ownPost=page.locator('.community-post-card[data-post-id="2"]');
  await ownPost.getByRole('button',{name:/Reacties/}).click();
  await ownPost.locator('.community-comment-form input').fill('Dank voor de community!');
  await ownPost.locator('.community-comment-form button').click();
  await ownPost.getByText('Dank voor de community!').waitFor({state:'visible'});
  assert(calls.some(x=>x.method==='POST'&&x.path==='/api/v1/community/posts/2/comments'),'comments must be saved through the API');

  await ownPost.getByRole('button',{name:/👍 Leuk/}).click();
  assert(calls.some(x=>x.method==='POST'&&x.path==='/api/v1/community/posts/2/reaction'),'reactions must be saved through the API');

  await page.locator('[data-community-filter="all"]').click();
  const otherPost=page.locator('.community-post-card[data-post-id="1"]');
  await otherPost.locator('summary').filter({hasText:'Melden'}).click();
  await otherPost.locator('.community-report-form select').selectOption('spam');
  await otherPost.locator('.community-report-form textarea').fill('Testmelding voor moderatie.');
  await otherPost.locator('.community-report-form button[type="submit"]').click();
  assert(calls.some(x=>x.method==='POST'&&x.path==='/api/v1/community/post-reports'),'reports must be submitted through the API');

  const mobile=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
  assert(mobile.document<=mobile.viewport,'community page must not overflow on mobile');
  assert.deepEqual(errors,[],'community page must not produce browser errors');
  console.log('Community feed, posting, filters, comments, reactions, reporting and mobile checks passed.');
  await context.close();

  // Moderator account: only authorized users see the moderation queue and can hide reported content.
  {
   const moderatorContext=await browser.newContext({viewport:{width:1280,height:900},locale:'nl-NL',serviceWorkers:'block'});
   const moderatorPage=await moderatorContext.newPage(),moderatorCalls=[];
   let moderated=false;
   moderatorPage.on('pageerror',error=>errors.push(error.message));
   await moderatorPage.route('**/api/v1/**',async route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname,method=request.method();
    let body={};try{body=request.postDataJSON()||{};}catch{}
    moderatorCalls.push({path,method,body});
    if(path==='/api/v1/session'&&method==='GET')return ok(route,{authenticated:true,csrfToken:csrf,user:{id:'moderator-qa',email:'moderator@example.test',emailVerified:true},googleClientId:''});
    if(path==='/api/v1/profile'&&method==='GET')return ok(route,{profile:{gamertag:'Moderator QA',avatar:'🛡️',bio:'Moderator',visibility:'private',statsVisibility:[]}});
    if(path==='/api/v1/progression'&&method==='GET')return ok(route,{totalXp:0,level:1,streakDays:0,recentEvents:[]});
    if(path==='/api/v1/progress'&&method==='GET')return ok(route,{progress:{}});
    if(path==='/api/v1/progression/missions'&&method==='GET')return ok(route,{daily:{missions:[]},weekly:{missions:[]}});
    if(path==='/api/v1/progression/daily-login'&&method==='POST')return ok(route,{});
    if(path==='/api/v1/progression/onboarding-complete'&&method==='POST')return ok(route,{claimed:false,progression:{totalXp:0,level:1,streakDays:0}});
    if(path==='/api/v1/admin/users'&&method==='GET')return denied(route);
    if(path==='/api/v1/community/posts'&&method==='GET')return ok(route,{items:[],count:0,nextCursor:null});
    if(path==='/api/v1/community/moderation/discussions'&&method==='GET')return ok(route,{posts:moderated?[]:[{id:9,category:'question',title:'Gemeld bericht',body:'Dit bericht is door een speler gemeld.',status:'published',created_at:'2026-12-17 11:00:00',gamertag:'Reported Player',reports:2,report_reasons:'spam, inappropriate'}],comments:[]});
    if(path==='/api/v1/community/moderation/posts/9'&&method==='POST'){assert.equal(body.decision,'hide');moderated=true;return ok(route,{moderated:true});}
    return denied(route,404);
   });
   const moderatorResponse=await moderatorPage.goto('https://player-test.socialboost.nl/ux-demo.html?view=community',{waitUntil:'networkidle',timeout:60000});
   assert.equal(moderatorResponse?.status(),200);
   await moderatorPage.locator('#communityModerationOpen').waitFor({state:'visible',timeout:10000});
   await moderatorPage.locator('#communityModerationOpen').click();
   await moderatorPage.getByText('Gemeld bericht').waitFor({state:'visible'});
   await moderatorPage.getByText('spam, inappropriate').waitFor({state:'visible'});
   await moderatorPage.locator('.community-moderation-item button').filter({hasText:'Verbergen'}).click();
   await moderatorPage.getByText('Geen open meldingen').waitFor({state:'visible'});
   assert(moderatorCalls.some(x=>x.method==='POST'&&x.path==='/api/v1/community/moderation/posts/9'),'moderation decision must be sent to the protected API');
   await moderatorContext.close();
  }
 }catch(error){console.error(error);process.exitCode=1;}
 finally{await browser.close();}
})();
