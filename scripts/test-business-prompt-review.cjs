/* Run with @electric-sql/pglite available in NODE_PATH. Every row lives in disposable memory. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { PGlite } = require("@electric-sql/pglite");
const { NextRequest, NextResponse } = require("next/server");
function load(file, deps) {
  const m={exports:{}};
  const js=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function("require","module","exports",js)(key=>key in deps?deps[key]:require(key),m,m.exports);
  return m.exports;
}
(async()=>{
  const db=new PGlite();
  const types=load("lib/businessTypes.ts",{});
  const safety=load("lib/promptSafety.ts",{"./i18n/k":{k:s=>s}});
  const review=load("lib/businessPromptReview.ts",{"server-only":{},"./db":{sql:db},"./businessTypes":types,"./promptSafety":safety});
  const account="10000000-0000-4000-8000-000000000001", generation="10000000-0000-4000-8000-000000000002";
  const request="10000000-0000-4000-8000-000000000003";
  try {
    await db.exec("create table users(id bigint primary key,email text,role text,email_verified bool,status text);");
    await db.exec(fs.readFileSync("scripts/business.sql","utf8"));
    await db.exec(fs.readFileSync("scripts/business-generations.sql","utf8"));
    await db.exec(fs.readFileSync("scripts/business-prompt-review.sql","utf8"));
    await db.exec("insert into users values (1,'owner@fixture.invalid','user',true,'active'),(2,'admin@fixture.invalid','admin',true,'active'),(3,'reviewer@fixture.invalid','admin',true,'active')");
    await db.query("insert into business_accounts(id,user_id,company_name,use_case) values($1,1,'Fixture Studio','Offline investigation test')",[account]);
    await db.query("insert into business_credentials(id,account_id,user_id,label,last_four,is_active) values($1,$2,1,'test','0000',false)",[generation,account]);
    await db.query("insert into business_generations(id,account_id,user_id,credential_id,client_request_id,kind,model,prompt,status,error_code,provider_request_ids) values($1,$2,1,$1,$3,'video','test-model','PRIVATE_A','failed','provider_content_policy',array['provider-receipt'])",[generation,account,request]);
    const blocked=await review.recordRejectedSubmission(account,1,{clientRequestId:request,parameters:{model:"test",prompt:"neutral frame",negative_prompt:"毒品"}}, "prompt_blocked");
    const sand=await review.savePromptAttempt({accountId:account,userId:1,requestId:request,source:"sand",prompt:"PRIVATE_B",model:"magi-2",status:"submitted",risk:"minors"});
    await review.settleSandAttempt(sand,"accepted",undefined,"98765");
    const hidden=await review.savePromptAttempt({accountId:account,userId:1,source:"sand",prompt:"fixture-secret",requestId:request,model:"magi-2",credential:true,status:"blocked"});
    const page=await review.searchPromptRecords("fixture studio","",false,0);
    assert.equal(page.records.length,4);
    assert.doesNotMatch(JSON.stringify(page),/PRIVATE_|neutral frame|fixture-secret|毒品/);
    assert.equal((await review.searchPromptRecords("owner@fixture.invalid","provider-receipt",true,0)).records[0].id,generation);
    assert.equal((await review.searchPromptRecords("","98765",false,0)).records[0].id,sand);
    assert.equal((await review.searchPromptRecords("",blocked,true,0)).records[0].risk_category,"drugs");
    const accepted=(await review.searchPromptRecords("","98765",true,0)).records[0];
    assert.equal(accepted.risk_category,"minors");assert.equal(accepted.status,"accepted");assert.equal(accepted.reason,null);
    await review.settleSandAttempt(sand,"failed","permission_denied","98765");
    const failed=(await review.searchPromptRecords("","98765",true,0)).records[0];
    assert.equal(failed.risk_category,"minors");assert.equal(failed.reason,"permission_denied");
    assert.equal((await review.searchPromptRecords("other","",false,0)).records.length,0);
    let actor=2;
    const api=load("app/api/admin/business/prompt-review/route.ts",{
      "@/lib/apiauth":{requireAdmin:async()=>actor===1?{error:NextResponse.json({},{status:403})}:{user:{id:actor}}},
      "@/lib/business":{BusinessError:types.BusinessError,businessNoStore:r=>r,assertBusinessOrigin:r=>assert.equal(r.headers.get("origin"),r.nextUrl.origin),
        businessJson:data=>NextResponse.json(data),readBusinessJson:r=>r.json(),businessErrorResponse:(_,e)=>NextResponse.json({},{status:e.status??503})},
      "@/lib/businessPromptReview":review
    });
    const call=body=>api.POST(new NextRequest("https://fixture.invalid/api/admin/business/prompt-review",{method:"POST",headers:{origin:"https://fixture.invalid","content-type":"application/json"},body:JSON.stringify(body)}));
    const detail={action:"original",origin:"generation",id:generation,purpose:"incident"};
    assert.equal((await call(detail)).status,403);
    actor=1;assert.equal((await call(detail)).status,403);
    actor=3;assert.equal((await call(detail)).status,403);
    await db.exec("insert into business_prompt_reviewers values(3)");
    assert.equal((await (await call(detail)).json()).prompt,"PRIVATE_A");
    assert.equal((await review.readPromptOriginal(3,"attempt",blocked,"support")).negative,"毒品");
    assert.equal((await review.readPromptOriginal(3,"attempt",hidden,"incident")).prompt,null);
    const audit=await db.query("select actor_user_id,details from business_audit_events where action='prompt_original_read'");
    assert.equal(audit.rows.length,3);assert.doesNotMatch(JSON.stringify(audit.rows),/PRIVATE_|毒品|fixture-secret/);
    await db.exec("delete from business_prompt_reviewers");
    assert.equal((await call(detail)).status,403);
    console.log("PASS PostgreSQL metadata search, historical records, risk and Sand receipts, credential omission, default/role/grant/revocation and atomic access trail");
  } finally {await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
