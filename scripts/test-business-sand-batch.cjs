const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { NextRequest, NextResponse } = require("next/server");
const { randomBytes } = require("node:crypto");

function load(file, deps = {}) {
  const mod = { exports: {} };
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("require", "module", "exports", js)(name => name in deps ? deps[name] : require(name), mod, mod.exports);
  return mod.exports;
}
async function run() {
  const batch = load("lib/sandBatch.ts"), types = load("lib/businessTypes.ts");
  const crypt = load("lib/businessSecrets.ts", { "server-only": {}, "./businessTypes": types });
  process.env.BYOK_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const url = "https://studio.example/api/business/sand", id = "9200000000000000001", attempt = "11111111-1111-4444-aaaa-111111111111";
  let userId = 1, cookie = "", calls = 0, deny = false;
  const attempts = [], receipts = [];
  const api = load("app/api/business/sand/route.ts", {
    "@/lib/businessPromptReview": {savePromptAttempt:async a=>{attempts.push(a);return "fixture-event";},settleSandAttempt:async (...args)=>{if(args[0])receipts.push(args);}},
    "@/lib/businessSecrets": crypt, "@/lib/sandBatch": batch, "@/lib/business": {
      requireBusiness: async () => ({ user: { id: userId }, account: { id: "test-workspace" } }),
      assertBusinessOrigin: req => assert.equal(req.headers.get("origin"), new URL(url).origin),
      readBusinessJson: req => req.json(), businessJson: (body, status = 200) => NextResponse.json(body, { status }),
      businessErrorResponse: (_, error) => { throw error; },
    },
    "@/lib/promptSafety": load("lib/promptSafety.ts", { "./i18n/k": { k: s => s } }),
  });
  const call = (method, query = "", body) => api[method](new NextRequest(url + query, { method, headers: { origin: new URL(url).origin, cookie, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }));
  const secret = "sand_example_key_for_testing";
  const put = await call("PUT", "", { apiKey: secret });
  const header = put.headers.get("set-cookie");
  assert.match(header, /HttpOnly/i); assert.ok(!header.includes(secret)); cookie = header.split(";")[0];
  assert.equal((await (await call("GET")).json()).configured, true);
  userId++; assert.equal((await (await call("GET")).json()).configured, false); userId--;
  assert.equal(batch.isBatchId("9223372036854775808"), false);
  assert.equal(batch.batchFile("x\n".repeat(51)), null);
  assert.equal(batch.batchFile("x".repeat(15001)), null);
  global.fetch = async (target, opts) => {
    calls++; assert.equal(opts.headers.get("Authorization"), "Bearer " + secret);
    if (deny) return Response.json({code:"permission_denied", message:"Batch API access is disabled."}, {status:403});
    if (opts.method === "POST") {
      assert.equal(target, "https://api.sand.ai/v2/batches");
      assert.equal(opts.headers.get("Idempotency-Key"), attempt);
      assert.equal(opts.body.get("completionWindow"), "72h");
      const lines = (await opts.body.get("file").text()).trim().split("\n").map(JSON.parse);
      assert.deepEqual(lines.map(r => r.custom_id), ["clip-001", "clip-002"]);
      assert.deepEqual(lines[1].body, { model: "magi-2", parts: [{ type: "text", text: "波浪" }], duration: 5, aspectRatio: "16:9", resolution: "1080p" });
      return Response.json({id, status:"running"}, {status:202});
    }
    if (target.endsWith("/result")) return new Response('{"custom_id":"clip-002","status":"failed"}\n');
    assert.equal(target, batch.SAND_BATCH_URL + "/" + id);
    return Response.json({id, status:"running", pause:{reason:"insufficient_credits"}, progress:{total:2,pending:1}});
  };
  assert.equal((await call("POST", "", {draft:" ", attempt})).status, 400);
  assert.equal((await call("POST", "", {draft:secret, attempt})).status, 400);
  assert.equal((await call("GET", "?id=../")).status, 400);
  assert.equal(calls, 0);
  assert.ok(attempts.some(a=>a.status==="blocked" && a.credential));
  assert.equal((await call("POST","",{draft:"反毒品教育短片\n波浪",attempt})).status,202);
  assert.equal(attempts.at(-1).risk,"drugs");
  assert.equal(attempts.at(-1).status,"submitted");
  assert.equal(calls,1);
  for (let i=0; i<2; i++) assert.equal((await (await call("POST", "", {draft:"晨光\r\n\n波浪", attempt})).json()).id, id);
  assert.equal((await (await call("GET", "?id=" + id)).json()).pause, "insufficient_credits");
  const result = await call("GET", "?id=" + id + "&result=1");
  assert.match(result.headers.get("Content-Disposition"), /jsonl/);
  assert.equal(JSON.parse(await result.text()).custom_id, "clip-002");
  deny = true; const refused = await call("POST", "", {draft:"test", attempt});
  assert.equal(refused.status, 403); assert.equal((await refused.json()).code, "permission_denied");
  assert.ok(receipts.some(([,s,,receipt])=>s==="accepted" && receipt===id));
  assert.ok(receipts.some(([,s,reason])=>s==="failed" && reason==="permission_denied"));
  assert.match((await call("DELETE")).headers.get("set-cookie"), /Max-Age=0/);
  console.log("PASS Sand key isolation, request validation, multipart, retry identity, status, streamed result, permission denial and disconnect");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
