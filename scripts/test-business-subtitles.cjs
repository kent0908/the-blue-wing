const fs=require("node:fs"),ts=require("typescript"),assert=require("node:assert/strict");
const src=fs.readFileSync("lib/businessSubtitles.ts","utf8");
const mod={};
new Function("exports",ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod);
const {parseSrt,toSrt,validCues}=mod;
const cues=[{start:0,end:1.003,text:"藍翼\n翼"},{start:1.003,end:62.125,text:"Blue Wing"},{start:3600.5,end:3603.01,text:"雨上がり"}];
const encoded=toSrt(cues);
assert.equal(encoded.split("\n")[1],"00:00:00,000 --> 00:00:01,003");
assert.deepEqual(parseSrt("\uFEFF"+encoded.replaceAll("\n","\r\n")),cues);
assert.deepEqual(parseSrt(encoded.replaceAll(",",".")),cues);
assert(!validCues(cues,3));
for(const c of [{text:" "},{text:"x\n\ny"},{start:-1},{start:1.003},{end:NaN},{end:0}]){
  assert.throws(()=>toSrt([{...cues[0],...c}]));
}
assert(!validCues([cues[0],cues[0]]));
assert.throws(()=>parseSrt("1\n01:99:04,000 --> 00:00:00,030\nX"));
assert.throws(()=>parseSrt("not subtitles"));
console.log("PASS multilingual SRT, Windows line endings, time range and overlap checks");
