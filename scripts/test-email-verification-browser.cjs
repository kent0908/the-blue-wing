const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const ts = require("typescript");
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3112";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw Error("Local fixture server required");
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const fixtureModule = { exports: {} };
  cache.set(file, fixtureModule);
  const output = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("require", "module", "exports", output)(name => name.startsWith(".")
    ? load(path.resolve(path.dirname(file), name) + ".ts") : require(name), fixtureModule, fixtureModule.exports);
  return fixtureModule.exports;
}
const { DICTS } = load("lib/i18n/dict.ts");
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    for (const locale of ["zh-Hant", "zh-Hans", "en", "ja"]) {
      const t = DICTS[locale].auth;
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.addCookies([{ name: "bw_lang", value: locale, url: base }]);
      const page = await context.newPage();
      let loginCalls = 0, sendCalls = 0, verifyCalls = 0, mode = "expired";
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.route("**/*", async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== base) return route.abort();
        if (!url.pathname.startsWith("/api/")) return route.continue();
        if (url.pathname === "/api/auth/me") return route.fulfill({ json: { user: null } });
        if (url.pathname === "/api/auth/login") {
          loginCalls++;
          return route.fulfill({ status: 403, json: { error: { code: "email_unverified" } } });
        }
        if (url.pathname === "/api/auth/resend-verification") {
          sendCalls++;
          assert.deepEqual(request.postDataJSON(), {
            email: "fixture@example.invalid", password: "fixture-password", next: "/business?kind=video",
          });
          return route.fulfill({ json: { ok: true } });
        }
        if (url.pathname === "/api/auth/verify") {
          verifyCalls++;
          if (mode === "network") {
            mode = "success";
            return route.abort("connectionreset");
          }
          if (mode === "expired") return route.fulfill({ status: 400, json: { error: { code: "expired_token" } } });
          return route.fulfill({ json: { ok: true } });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto(base + "/login?next=%2Fbusiness%3Fkind%3Dvideo");
      await page.getByRole("textbox", { name: "Email", exact: true }).fill("fixture@example.invalid");
      await page.getByLabel(t.password, { exact: true }).fill("fixture-password");
      await page.getByRole("button", { name: t.login, exact: true }).click();
      await page.getByRole("alert").getByText(t.unverified, { exact: true }).waitFor();
      assert.equal(sendCalls, 0);
      await page.getByRole("button", { name: t.resendVerify, exact: true }).click();
      await page.getByRole("status").getByText(t.resendSent, { exact: true }).waitFor();
      assert.equal(sendCalls, 1);
      assert.equal(loginCalls, 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

      await page.goto(base + "/verify?token=expired-fixture-token-12345678901&next=%2Fbusiness%3Fkind%3Dvideo");
      await page.getByRole("alert").getByText(t.verifyExpired, { exact: true }).waitFor();
      assert.equal(verifyCalls, 1);
      await page.getByRole("link", { name: t.backLogin, exact: true }).click();
      assert.equal(new URL(page.url()).searchParams.get("next"), "/business?kind=video");

      mode = "network";
      await page.goto(base + "/verify?token=retry-fixture-token-1234567890123&next=%2Fbusiness%3Fkind%3Dvideo");
      await page.getByRole("alert").getByText(t.networkDot, { exact: true }).waitFor();
      await page.setViewportSize({ width: 320, height: 680 });
      await page.getByRole("button", { name: t.retryVerify, exact: true }).click();
      await page.getByRole("status").getByText(t.verified, { exact: true }).waitFor();
      assert.equal(verifyCalls, 3);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.deepEqual(errors, []);
      console.log("PASS " + locale + " password-gated resend, expired link guidance, network retry, and mobile layout");
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
