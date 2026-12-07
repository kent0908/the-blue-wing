// Run against a local Blue Wing server. All business API responses are fixtures.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3138';
if (new URL(base).hostname !== '127.0.0.1') throw Error('Local server required');
async function run() {
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try {
    for (const locale of ['zh-Hant','zh-Hans','en','ja']) {
      const context = await browser.newContext({viewport:{width:locale === 'en' ? 1280 : 390,height:845}});
      await context.addCookies([{name:'bw_lang',value:locale,url:base}]);
      const page = await context.newPage();
      let keySaved = false, submits = 0;
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== base) return route.abort();
        if (!url.pathname.startsWith('/api/')) return route.continue();
        let json = {};
        if (url.pathname === '/api/auth/me') json = {user:{id:7,name:'QA',role:'user'}};
        if (url.pathname === '/api/business/access') json = {account:{id:'qa',userId:7,status:'approved',companyName:'QA'},keyConfigured:false,encryptionReady:true};
        if (url.pathname.endsWith('/generations')) json = {generations:[]};
        if (url.pathname === '/api/business/sand') {
          const method = route.request().method();
          if (method === 'PUT') keySaved = true;
          if (method === 'POST') { submits++; assert.equal(route.request().postDataJSON().draft,'Sunrise\nEvening'); }
          if (url.searchParams.has('result')) return route.fulfill({body:JSON.stringify({custom_id:'clip-002',status:'succeeded',output:{videoUrl:'https://example.org/clip.mp4'}})});
          json = method === 'POST' || url.searchParams.has('id') ? {id:'123',status:'finished'} : {configured:keySaved};
        }
        return route.fulfill({json});
      });
      await page.goto(base + '/business?kind=video&tab=sand', { waitUntil: 'domcontentloaded' });
      const panel = page.locator('#business-panel-sand');
      await panel.locator('input[type=password]').fill('fixture');
      await panel.locator('form button').first().click();
      await panel.locator('textarea').fill('Sunrise\nEvening');
      await panel.locator('form').first().locator('button').click();
      await panel.locator('section h2').waitFor();
      await panel.locator('section button').click();
      await panel.locator('a[href="https://example.org/clip.mp4"]').waitFor();
      assert.equal(submits,1);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), locale + ' viewport');
      await context.close();
      console.log('PASS '+locale+' Sand key entry, two-clip submit, results and viewport');
    }
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode=1; });
