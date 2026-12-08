/* Exercise the actual creation pages with local fixture assets. No generation is submitted. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3105';
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw Error('Local server required');
const names = ['白素貞', '許仙'];
const assets = names.map((name,index) => ({ id:index+1, name:name+'.png', contentType:'image/png', src:'/api/assets/'+(index+1)+'/raw' }));
const account = '11111111-1111-4111-8111-111111111111';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aUKsAAAAASUVORK5CYII=', 'base64');
async function run(browser, lang, width, business) {
  const touch = width < 600;
  const context = await browser.newContext({viewport:{width,height:850},hasTouch:touch});
  try {
    await context.addCookies([{name:'bw_lang',value:lang,url:base}]);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    await page.route('**/api/**',async route => {
      const path = new URL(route.request().url()).pathname;
      assert.equal(route.request().method(),'GET');
      if (path.endsWith('/raw')) return route.fulfill({contentType:'image/png',body:png});
      const responses = {
        '/api/assets':{assets,configured:true},
        '/api/auth/me':{user:{id:7,name:'Tester',role:'user',credits:10}},
        '/api/business/access':{account:{id:account,userId:7,companyName:'Test',status:'approved'},adultVerified:true,keyConfigured:true,encryptionReady:true},
        '/api/business/credentials':{credential:{id:account,label:'test',last4:'test'}},
        '/api/business/models':{models:[{id:'gpt-image-2',displayName:'GPT image 2',modality:'image',supportsReferences:true,maxReferenceImages:4}]},
        '/api/business/provider-assets/upload':{uploads:[]},
        '/api/business/generations':{generations:[]}
      };
      await route.fulfill({json:responses[path] || {}});
    });
    const press = locator => touch ? locator.tap() : locator.click();
    const editor = page.locator('textarea').first();
    await page.goto(base+(business?'/business?kind=image&model=gpt-image-2':'/studio?mode=image'),{timeout:120000});
    await editor.waitFor({timeout:60000});
    for (const name of names) {
      if (business) {
        await page.locator('button[aria-expanded]').filter({hasText:'@'}).click();
        await page.locator('input[role="combobox"]').fill(name);
        await press(page.getByRole('option').filter({hasText:name+'.png'}));
      } else {
        if (!(await page.getByTitle(name+'.png',{exact:true}).count())) await page.locator('button').filter({hasText:'上傳 / 素材庫'}).click();
        await press(page.getByTitle(name+'.png',{exact:true}));
      }
    }
    if (!business) {
      const close = page.getByRole('button',{name:'關閉',exact:true});
      if (await close.count()) await close.first().click();
    }
    await editor.fill('前後');
    await editor.evaluate(el => {el.focus();el.setSelectionRange(1,1)});
    await page.keyboard.insertText('＠');
    const menu = business ? page.getByRole('listbox') : page.locator('.bw-menu').filter({hasText:'標記已加入的素材'});
    const choices = business ? menu.getByRole('option') : menu.locator('.bw-menu-item');
    await choices.nth(1).waitFor();
    assert.equal(await choices.count(),2);
    await choices.first().locator('img').evaluate(img=>img.decode());
    await press(choices.nth(1));
    const suffix = business ? '' : '.png';
    assert.equal(await editor.inputValue(),'前@許仙'+suffix+' 後');
    // Use native caret placement, then trigger the textarea's click-to-edit handler.
    await editor.evaluate(el => {el.setSelectionRange(3,3);el.click()});
    await press(choices.first());
    assert.equal(await editor.inputValue(),'前@白素貞'+suffix+' 後');
    await editor.fill('結尾');
    await editor.press('End');
    await press(page.getByRole('button',{name:new RegExp(' · .* · 許仙.png$')}));
    assert.ok((await editor.inputValue()).endsWith('@許仙'+suffix+' '));
    assert.deepEqual(failures,[]);
    console.log('PASS',business?'business':'studio',lang,width,'inline insert, thumbnail, replace, stable reference count');
  } finally {await context.close();}
}
(async () => {
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
   for(const [lang,width] of [['zh-Hant',1440],['zh-Hans',390],['ja',390],['en',1440]]) await run(browser,lang,width,true);
   for(const width of [1440,390]) await run(browser,'zh-Hant',width,false);
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
