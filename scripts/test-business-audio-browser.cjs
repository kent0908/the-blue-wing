// Headless smoke test. Only the page and its static bundles leave the browser.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {readFileSync}=require('node:fs'),assert=require('node:assert/strict');
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3133';
assert(['http://127.0.0.1:3133','https://thebluewing.studio'].includes(base));
const voice=readFileSync(process.env.TEST_MP3);
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const legacy={id,type:'audio',name:'voice.mp3',status:'expired',storageReady:false,errorCode:'business_asset_upload_expired'};
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
  try{
    for(const locale of ['zh-Hant','zh-Hans','en','ja']){
      const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
      await context.addCookies([{name:'bw_lang',value:locale,url:base}]);
      const page=await context.newPage();
      page.setDefaultTimeout(10000);
      let recover=0,init=0,put=0,complete=0;
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url()),p=url.pathname;
        const json=(body,status=200)=>route.fulfill({json:body,status});
        if(url.origin==='https://vercel.com'&&p.startsWith('/api/blob')){
          const headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'PUT, POST, OPTIONS','Access-Control-Allow-Headers':req.headers()['access-control-request-headers']||'*'};
          if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
          put++;assert.equal(req.method(),"PUT");assert.equal(req.headers()["x-content-type"],"audio/mpeg");if(req.postDataBuffer())assert.ok(req.postDataBuffer().equals(voice));else assert.equal(Number(req.headers()["x-content-length"]||req.headers()["content-length"]),voice.length);
          return route.fulfill({headers,json:{url:'https://fixture.invalid/source.mp3',downloadUrl:'https://fixture.invalid/source.mp3',pathname:'source.mp3',contentType:'audio/mpeg',contentDisposition:'attachment'}});
        }
        if(url.origin!==base)return route.abort();
        if(!p.startsWith('/api/'))return req.method()==='GET'?route.continue():route.abort();
        if(p==='/api/auth/me')return json({user:{id:7,role:'user',name:'QA',credits:0}});
        if(p==='/api/business/access')return json({account:{id,userId:7,companyName:'QA',status:'approved'},keyConfigured:true,encryptionReady:true,adultVerified:true});
        if(p==='/api/business/credentials')return json({credential:{id,label:'QA',last4:'test',updatedAt:new Date().toISOString()}});
        if(p==='/api/business/models')return json({models:[],unavailableModels:[]});
        if(p==='/api/business/provider-assets')return json({assets:[],pagination:{page:1,totalPages:1,total:0}});
        if(p==='/api/business/provider-assets/upload'){
          if(req.method()==='GET')return json({directUpload:true,types:{'audio/mpeg':{ext:'mp3',maxBytes:15728640,type:'audio'},'audio/wav':{ext:'wav',maxBytes:15728640,type:'audio'}},uploads:[legacy]});
          const body=req.postDataJSON();
          if(body.action==='recoverAudio'){
            assert.equal(body.uploadId,id);
            if(++recover===1)return json({error:{code:'business_asset_upload_missing'}},404);
            return json({upload:{...legacy,status:'processing',storageReady:true,errorCode:null}});
          }
          if(body.action==='initialize'){
            assert.equal(body.contentType,'audio/mpeg');assert.equal(body.name,'test.mp3');init++;
            return json({upload:{...legacy,id:'new',status:'created',name:body.name},pathname:'source.mp3'},201);
          }
          if(body.type==='blob.generate-client-token')return json({clientToken:'vercel_blob_client_test_abc'});
          if(body.action==='complete'){complete++;return json({upload:{...legacy,id:'new',name:'test.mp3',storageReady:true,status:'processing',errorCode:null}});}
        }
        return json({});
      });
      try{
        await page.goto(base+'/business?tab=assets',{waitUntil:'domcontentloaded',timeout:60000});
        const row=page.locator('li').filter({hasText:'voice.mp3'}).first();
        await page.locator('details').filter({has:page.locator('li').filter({hasText:'voice.mp3'})}).locator('summary').first().click();
        const buttons=row.getByRole('button');
        assert.equal(await buttons.count(),3);
        const labels=await buttons.allInnerTexts();
        await buttons.first().click();
        await row.locator('small').nth(2).waitFor();
        for(const width of [1440,390,320]){
          await page.setViewportSize({width,height:800});
          assert(await row.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+2));
          for(const b of await buttons.all())assert(await b.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.getBoundingClientRect().left>=0));
        }
        const choose=async buffer=>{
          const [chooser]=await Promise.all([page.waitForEvent('filechooser'),buttons.nth(1).click()]);
          await chooser.setFiles({name:'test.wav',mimeType:'audio/wav',buffer});
          const panel=page.locator('div').filter({has:page.locator('input[type=file][multiple]')}).filter({has:page.locator('input[type=checkbox]')}).last();
          await panel.locator('input[type=checkbox]').first().check();
          await panel.locator(':scope > button').last().click();
        };
        await choose(Buffer.alloc(256));
        await page.getByRole('alert').filter({hasText:'test.wav'}).first().waitFor();
        assert.equal(init,0);
        await page.locator('li').filter({hasText:'test.wav'}).getByRole('button').first().click();
        await choose(voice);
        await page.locator('li').filter({hasText:'test.wav'}).waitFor({state:'detached'});
        assert.deepEqual([init,put,complete],[1,1,1]);
        await buttons.first().click();
        await row.waitFor({state:'detached'});
        assert.equal(recover,2);assert.deepEqual(errors,[]);
        console.log('PASS',locale,labels.join(' / '),'1440,390,320');
      }catch(error){
        console.error(locale,{init,put,complete,recover},errors,(await page.locator('body').innerText()).slice(-530));
        throw error;
      }finally{await context.close();}
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
