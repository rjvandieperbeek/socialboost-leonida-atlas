'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

(async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  if(pathname==='/'){res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Elite test</title></head><body><main id="app"></main><script>window.view=document.getElementById("app");window.state={wiki:{categories:[],achievements:[]}};window.EXTRA_PAGES={};window.UserStore={get:(_k,f)=>f};</script><script src="/players.js"></script></body></html>');return;}
  if(pathname==='/players.js'){res.writeHead(200,{'content-type':'text/javascript'});res.end(fs.readFileSync(path.join(__dirname,'players.js')));return;}
  res.writeHead(404);res.end('Not found');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true});
 const errors=[];
 try{
  for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
   const page=await browser.newPage({viewport});
   page.on('pageerror',e=>errors.push(e.message));
   const response=await page.goto('http://127.0.0.1:'+server.address().port+'/#/elite',{waitUntil:'networkidle'});
   assert.equal(response.status(),200);
   await page.evaluate(()=>{if(typeof EXTRA_PAGES.elite!=='function')throw new Error('Elite route is not registered');if(EXTRA_PAGES.premium!==EXTRA_PAGES.elite)throw new Error('Legacy premium alias must resolve to the same earned Elite page');EXTRA_PAGES.elite();});
   await page.locator('.sb-elite-page').waitFor();
   assert.match(await page.locator('.sb-elite-hero h1').innerText(),/Verdien je status/);
   assert.match(await page.locator('.sb-elite-hero').innerText(),/Geen abonnement/);
   assert.equal(await page.locator('.sb-elite-page a[href*="stripe"],.sb-elite-page a[href*="checkout"]').count(),0);
   assert.ok(await page.locator('.sb-elite-page a[href="#/progress"]').count()>=1,'progress CTA must work');
   assert.ok(await page.locator('.sb-elite-page a[href="#/map"]').count()>=1,'map CTA must work');
   assert.ok(await page.locator('.sb-elite-page a[href="#/community"]').count()>=1,'community CTA must work');
   const layout=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,buttons:[...document.querySelectorAll('.sb-elite-btn')].map(b=>Math.round(b.getBoundingClientRect().height))}));
   assert.ok(layout.width<=layout.viewport,'Elite page must not overflow on mobile');
   assert.ok(layout.buttons.every(h=>h>=44),'all Elite CTA buttons must be touch friendly');
   await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:16,pageErrors:errors},null,2));
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exit(1);});
