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
   const response=await page.goto('http://127.0.0.1:'+server.address().port+'/#/premium',{waitUntil:'networkidle'});
   assert.equal(response.status(),200);
   await page.evaluate(()=>{if(typeof EXTRA_PAGES.elite!=='function')throw new Error('Elite route is not registered');if(EXTRA_PAGES.premium===EXTRA_PAGES.elite)throw new Error('Premium explainer and Elite dashboard must be separate experiences');EXTRA_PAGES.premium();});
   const dashboardFrame=page.locator('iframe[title="Mijn Leonida — nieuwe interface"]');
   await dashboardFrame.waitFor();
   const frameSrc=await dashboardFrame.getAttribute('src');
   assert.match(frameSrc,/ux-demo\.html/,'Elite must load the full Player Hub dashboard');
   assert.match(frameSrc,/view=premium/,'Premium must open the explanation and live progression view');
   assert.equal(await page.locator('.sb-elite-page').count(),0,'the old static Premium explainer must not be rendered');
   const layout=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,frameWidth:document.querySelector('iframe')?.getBoundingClientRect().width||0}));
   assert.ok(layout.width<=layout.viewport,'Elite dashboard frame must not overflow on mobile');
   assert.ok(layout.frameWidth>0,'Elite dashboard frame must be visible');
   await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:16,pageErrors:errors},null,2));
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exit(1);});
