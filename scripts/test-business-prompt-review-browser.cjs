/* Isolated UI test. Install playwright-core and esbuild in a test directory and add it to NODE_PATH. */
const { chromium } = require('playwright-core');
const { build } = require('esbuild');
const assert = require('node:assert/strict');
(async()=>{
  const bundle=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';
    import Panel from './components/business/BusinessPromptReview';import {LocaleProvider} from './lib/i18n/client';
    createRoot(document.getElementById('app')).render(<LocaleProvider locale={location.search.slice(1)}><Panel/></LocaleProvider>);`,
    resolveDir:process.cwd(),loader:'tsx'},bundle:true,jsx:'automatic',outdir:'out',write:false,minify:true,
    define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_BASE_URL':'""'}});
  const js=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text, css=bundle.outputFiles.find(f=>f.path.endsWith('.css')).text;
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try {
    for(const locale of ['zh-Hant','zh-Hans','ja','en']) for(const width of [390,1280]) {
      const page=await browser.newPage({viewport:{width,height:850}}); const problems=[];
      page.on('pageerror',e=>problems.push(e.message));
      let allowed=false, reads=0;
      await page.route('**/*',async route=>{
        const u=new URL(route.request().url());
        if(u.hostname!=='127.0.0.1') return route.abort();
        if(u.pathname==='/app.js') return route.fulfill({contentType:'text/javascript',body:js});
        if(u.pathname==='/style.css') return route.fulfill({contentType:'text/css',body:css});
        if(u.pathname==='/api/admin/business/prompt-review'){
          const p=route.request().postDataJSON();
          if(p.action==='original'){reads++;assert.ok(allowed);return route.fulfill({json:{prompt:'Fixture original',negative:null}});}
          assert.equal(p.account,'studio');assert.equal(p.request,'receipt');assert.equal(p.risks,true);
          return route.fulfill({json:{allowed,more:false,records:[{id:'record',origin:'attempt',source:'sand',email:'user@fixture.invalid',company_name:'Studio',model:'magi-2',created_at:'2026-12-11',status:'accepted',reason:null,risk_category:'drugs',request_id:'receipt',receipts:[]}]}});
        }
        return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><div id="app"></div><script src="/app.js"></script>'});
      });
      await page.goto('http://127.0.0.1/?'+locale);
      await page.getByRole('searchbox').nth(0).fill('studio');await page.getByRole('searchbox').nth(1).fill('receipt');
      await page.getByRole('checkbox').check();await page.locator('form button').click();
      const row=page.locator('article');await row.waitFor();assert.equal(await row.getByRole('button').count(),0);
      assert.match(await row.innerText(), /毒品|drugs rule|薬物/u);
      allowed=true;await page.locator('form button').click();await row.getByRole('button').click();
      await page.getByText('Fixture original',{exact:true}).waitFor();await row.getByRole('button').click();
      assert.equal(await page.getByText('Fixture original',{exact:true}).count(),0);assert.equal(reads,1);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,locale+' '+width);
      assert.deepEqual(problems,[]);await page.close();
    }
    console.log('PASS four locales at two viewport sizes: search, risk filters, access controls and open/close originals');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
