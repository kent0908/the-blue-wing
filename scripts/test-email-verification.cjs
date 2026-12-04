const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const ts = require("typescript");
const root = path.resolve(__dirname, "..");
let user, sends, deliveries, sessions, limited, accountLimited, failure, savedToken;
const existing = "existing-verification-token-12345";
const replacement = "replacement-verification-token12";

function reset() {
  user = { id: 213, email: "fixture@example.invalid", status: "active", password_hash: "hashed-fixture",
    email_verified: false, verify_token: existing, verify_expires: new Date(Date.now() + 300000) };
  sends = []; deliveries = true; sessions = 0; limited = false; accountLimited = ""; failure = false; savedToken = null;
}
async function sql(strings, ...values) {
  const query = strings.join("?").replace(/\s+/g, " ").trim();
  if (query.startsWith("select * from users")) return { rows: user && user.email === values[0] ? [{ ...user }] : [] };
  if (query.startsWith("update users set verify_token = case")) {
    if (!user || user.email_verified || user.status !== "active") return { rows: [] };
    assert.equal(values.at(-1), user.id);
    if (!user.verify_token || user.verify_expires <= new Date()) {
      user.verify_token = values[0];
    }
    user.verify_expires = new Date(Date.now() + 3600000);
    savedToken = user.verify_token;
    return { rows: [{ verify_token: savedToken }] };
  }
  if (query.startsWith("update users set email_verified")) {
    if (!user || user.verify_token !== values[0] || user.verify_expires <= new Date() || user.status !== "active") return { rows: [] };
    user.email_verified = true; user.verify_token = null; user.verify_expires = null;
    return { rows: [{ ...user }] };
  }
  if (query.startsWith("select (verify_expires")) {
    return { rows: user && user.verify_token === values[0] && !user.email_verified && user.status === "active"
      ? [{ expired: user.verify_expires <= new Date() }] : [] };
  }
  throw Error("Unexpected SQL");
}
const json = (body, options = {}) => {
  const response = Response.json(body, options);
  response.cookies = { set(name, value) { assert.equal(name, "bw_session"); assert.equal(value, "fixture-session"); } };
  return response;
};
function load(relative) {
  const fixture = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(path.join(root, relative), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const requireFixture = name => {
    if (name === "next/server") return { NextResponse: { json } };
    if (name === "@/lib/db") return { sql };
    if (name === "@/lib/rateLimit") return {
      authLimit: async () => limited ? json({ error: { code: "limited" } }, { status: 429 }) : null,
      limitRequest: async key => !accountLimited || !key.startsWith(accountLimited),
    };
    if (name === "@/lib/auth") return {
      verifyPassword: (password, hash) => password === "valid-fixture-password" && hash === "hashed-fixture",
      newToken: () => replacement,
      createSession: async () => { if (failure) throw Error("fixture"); sessions++; return { token: "fixture-session", maxAge: 100 }; },
      SESSION_COOKIE: "bw_session", sessionCookieOptions: () => ({ httpOnly: true }),
    };
    if (name === "@/lib/authDestination") return load("lib/authDestination.ts");
    if (name === "@/lib/mail") return {
      sendVerifyEmail: async (email, link) => {
        assert.equal(email, user.email);
        sends.push(new URL(link));
        return { sent: deliveries };
      },
    };
    throw Error("Unexpected import " + name);
  };
  new Function("require", "module", "exports", source)(requireFixture, fixture, fixture.exports);
  return fixture.exports;
}
const resend = load("app/api/auth/resend-verification/route.ts");
const verify = load("app/api/auth/verify/route.ts");
const request = body => new Request("https://thebluewing.studio/api/auth/resend-verification", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
const resubmit = (changes = {}) => resend.POST(request({ email: "fixture@example.invalid", password: "valid-fixture-password", next: "/business?kind=video", ...changes }));
async function test(name, work) { reset(); await work(); console.log("PASS " + name); }
(async () => {
  await test("resending requires a matching password and sends nothing for unknown accounts", async () => {
    assert.equal((await resubmit({ password: "wrong" })).status, 401);
    assert.equal((await resubmit({ email: "other@example.invalid" })).status, 401);
    assert.equal(sends.length, 0); assert.equal(savedToken, null);
  });
  await test("verified and suspended accounts cannot receive new verification links", async () => {
    user.email_verified = true;
    assert.equal((await (await resubmit()).json()).alreadyVerified, true);
    user.email_verified = false; user.status = "banned";
    assert.equal((await resubmit()).status, 403); assert.equal(sends.length, 0);
  });
  await test("IP and account throttles run before issuing any link", async () => {
    limited = true; assert.equal((await resubmit()).status, 429);
    limited = false; accountLimited = "verify-resend:";
    assert.equal((await resubmit()).status, 429); assert.equal(sends.length, 0);
  });
  await test("an unexpired link remains valid across resend and response never exposes it", async () => {
    const response = await resubmit();
    assert.equal(response.status, 200); assert.equal(user.verify_token, existing);
    assert.ok(user.verify_expires.getTime() - Date.now() >= 3590000);
    assert.equal(sends[0].searchParams.get("token"), existing);
    assert.equal(sends[0].searchParams.get("next"), "/business?kind=video");
    assert.ok(!(await response.text()).includes(existing)); assert.equal(sessions, 0);
  });
  await test("an expired link is replaced for one hour with a same-origin return path", async () => {
    user.verify_expires = new Date(Date.now() - 1000);
    assert.equal((await resubmit({ next: "https://attacker.invalid" })).status, 200);
    assert.equal(user.verify_token, replacement);
    assert.equal(sends[0].origin, "https://thebluewing.studio");
    assert.equal(sends[0].searchParams.get("next"), "/account");
    assert.ok(user.verify_expires > new Date());
  });
  await test("delivery failures are visible and preserve the usable verification link", async () => {
    deliveries = false;
    const response = await resubmit();
    assert.equal(response.status, 503); assert.equal((await response.json()).error.code, "mail_unavailable");
    assert.equal(user.verify_token, existing); assert.equal(user.email_verified, false);
  });
  await test("expiry has a distinct code and never marks the account verified", async () => {
    user.verify_expires = new Date(Date.now() - 1000);
    const response = await verify.POST(request({ token: existing }));
    assert.equal((await response.json()).error.code, "expired_token");
    assert.equal(user.email_verified, false); assert.equal(sessions, 0);
  });
  await test("valid verification updates the flag once and consumed tokens cannot create another session", async () => {
    const response = await verify.POST(request({ token: existing }));
    assert.equal(response.status, 200); assert.equal(user.email_verified, true);
    assert.equal(user.verify_token, null); assert.equal(sessions, 1);
    assert.equal((await verify.POST(request({ token: existing }))).status, 400);
    assert.equal(sessions, 1);
  });
  await test("session failure retains the verified flag so normal sign-in can recover", async () => {
    failure = true;
    assert.equal((await verify.POST(request({ token: existing }))).status, 500);
    assert.equal(user.email_verified, true);
  });
  console.log("Email recovery routes passed using fixtures. No production email, credential or account updates.");
})().catch(error => { console.error(error); process.exitCode = 1; });
