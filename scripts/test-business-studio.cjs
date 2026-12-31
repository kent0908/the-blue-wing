/** Exercises the real BYOK studio navigation and URL state. No network, credentials, DB writes or paid calls. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const read = file => fs.readFileSync(file, 'utf8');
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true };
function load(file, mocks = {}) {
  const fixtureModule = { exports: {} };
  const code = ts.transpileModule(read(file), { compilerOptions }).outputText;
  new Function('require', 'module', 'exports', code)(name => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === '@/lib/modelNew') return load('lib/modelNew.ts');
    if (name === './simplifyChinese') return require('./fixtures/load-simplify-chinese.cjs');
    throw new Error(`Unexpected import from ${file}: ${name}`);
  }, fixtureModule, fixtureModule.exports);
  return fixtureModule.exports;
}
function actualHandlers(file, names) {
  const source = read(file);
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const handlers = {};
  function visit(node) {
    if (ts.isVariableDeclaration(node) && names.includes(node.name.getText(ast)) && node.initializer) {
      const initializer = ts.isArrowFunction(node.initializer) ? node.initializer : ts.isCallExpression(node.initializer) && node.initializer.expression.getText(ast) === 'useCallback' ? node.initializer.arguments[0] : undefined;
      if (initializer && ts.isArrowFunction(initializer)) handlers[node.name.getText(ast)] = initializer.getText(ast);
    }
    if (ts.isFunctionDeclaration(node) && node.name && names.includes(node.name.text)) handlers[node.name.text] = node.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  for (const name of names) assert.ok(handlers[name], `Actual ${name} handler exists`);
  return { source, handlers };
}
function install(handlers, context) {
  for (const [name, handler] of Object.entries(handlers)) {
    vm.runInNewContext(ts.transpileModule(`globalThis.${name} = ${handler};`, { compilerOptions }).outputText, context);
  }
}

const { parseBusinessStudioLocation, businessStudioHref } = load('lib/businessStudio.ts');
const parse = query => parseBusinessStudioLocation(new URLSearchParams(query));
assert.deepEqual(parse("kind=video&tab=sand"), {kind:"video",modelId:"",tab:"create"});
assert.deepEqual(parse(''), { kind: 'image', modelId: '', tab: 'create' }, 'An empty URL starts in the image studio');
for (const kind of ['image', 'video', 'text']) {
  for (const tab of ['create', 'key', 'history', 'assets', 'usage', 'models', 'workflows']) {
    const location = { kind, modelId: 'minimax-h3', tab };
    const href = businessStudioHref(location);
    const url = new URL(href, 'https://bluewing.example');
    assert.equal(url.origin, 'https://bluewing.example');
    assert.equal(url.pathname, '/business', 'Every studio navigation remains inside the BYOK workspace');
    assert.deepEqual(parse(url.search), location, `URL state round-trips ${kind}/${tab}`);
  }
}
assert.equal(parse('kind=audio&tab=payment&model=https%3A%2F%2Fevil.example').kind, 'image', 'Unknown modality does not select a consumer mode');
assert.equal(parse('kind=audio&tab=payment&model=https%3A%2F%2Fevil.example').tab, 'create', 'Unknown tabs do not route outside the studio');
for (const unsafe of ['https://evil.example', '//evil.example', '<script>', '../secret', 'sk-never-store-a-key-in-a-model-query', 'a'.repeat(500)]) {
  assert.equal(parse(`model=${encodeURIComponent(unsafe)}`).modelId, '', `Invalid model input rejected: ${unsafe.slice(0, 24)}`);
}

// The actual AppFrame must select a different shell for BYOK. Consumer pages
// must retain their usual navigation and help rather than being changed globally.
const jsx = (type, props) => ({ type, props: props ?? {} });
const jsxRuntime = { jsx, jsxs: jsx, Fragment: Symbol('Fragment') };
function flatten(tree) {
  if (tree === null || tree === undefined || typeof tree === 'boolean') return [];
  if (Array.isArray(tree)) return tree.flatMap(flatten);
  if (typeof tree !== 'object') return [tree];
  return [tree, ...flatten(tree.props?.children)];
}
const consumerSidebar = () => null;
const consumerSupport = () => null;
const topBar = () => null;
let pathname = '/business';
const { default: AppFrame } = load('components/AppFrame.tsx', {
  'next/navigation': { usePathname: () => pathname },
  react: { useRef: () => ({ current: null }), Suspense: Symbol('Suspense') },
  'react/jsx-runtime': jsxRuntime,
  './Sidebar': consumerSidebar,
  './TopBar': topBar,
  './SupportChat': consumerSupport,
  'next/link': () => null,
  '@/lib/i18n/business': { businessCopy: () => ({ workspace: 'BYOK Studio' }) },
  '@/lib/i18n/client': { useLocale: () => 'en', useT: () => ({ nav: { mainNav: 'Navigation', closeNav: 'Close navigation', openNav: 'Open navigation' } }) },
});
const child = { type: 'fixture-content', props: {} };
for (const businessPath of ['/business', '/business/project']) {
  pathname = businessPath;
  const tree = flatten(AppFrame({ children: child }));
  assert.ok(tree.includes(child), 'The separate business shell retains page content');
  assert.ok(!tree.some(node => node.type === consumerSidebar), `${businessPath} cannot show the consumer model picker`);
  assert.ok(!tree.some(node => node.type === consumerSupport), `${businessPath} cannot inherit the consumer floating widget`);
  assert.equal(tree.find(node => node.type === topBar)?.props.business, true, 'The account bar receives explicit BYOK context');
}
pathname = '/studio';
const consumerTree = flatten(AppFrame({ children: child }));
assert.ok(consumerTree.some(node => node.type === consumerSidebar), 'Normal studio keeps its consumer navigation');
assert.ok(consumerTree.some(node => node.type === consumerSupport), 'Normal studio keeps its help widget');

// The handlers below run their real function bodies with observed React setters.
// A network call is a test failure, so changing a model/tab cannot spend money.
const { source: workspaceSource, handlers } = actualHandlers('components/business/BusinessWorkspace.tsx', ['resetSelection', 'navigate', 'setTab', 'chooseTab', 'chooseKind', 'chooseModel', 'requestConfirmation', 'chooseVideoMode', 'toggleLocalReference', 'toggleProviderReference', 'chooseDedicatedOptions', 'dedicatedImageLimit', 'addWanPersonalReference', 'removeDedicatedReference', 'toggleWanPersonalReference', 'selectManagedAsset']);
const seedance = load('lib/businessSeedance.ts');
const { businessSeedanceCopy, seedanceReferenceMessage } = load('lib/i18n/businessSeedance.ts');
function context() {
  const pushes = [];
  const state = {
    mentionBindings: { current: {} }, mentionCopy: { missing: 'missing-reference' }, promptLimit: 12000,
    resolveMentionPrompt: load('lib/businessMentions.ts').resolveMentionPrompt,
    orderMentionReferences: load('lib/businessMentions.ts').orderMentionReferences,
    kind: 'video', modelId: 'fixture-old-video', tab: 'create', selected: { id: 'fixture-old-video', seedance: seedance.getSeedanceCapability('SIRAYA-Seedance-2.5') },
    size: 'old-size', resolution: '4k', assetIds: [71, 72], personalVideoIds: [], audio: true, seconds: 30,
    videoMode: 'video-edit', providerAssets: [{id:'old-video',type:'video'}], referenceOrder: ['local:71','provider:old-video','local:72'], outputFormat: 'mov', seed: '123', imageCount:3, imageQuality:'high', imageNegative:'old', imageBusinessAssets:[{id:'old-b',uploadId:'fixture-old-upload'}], selectionContext:{current:'video:previous-model'},
    restoredContext:{current:null}, apiKey: 'fixture-unsaved-value', prompt: 'A paper garden opens.', error: 'old-error', notice: 'old-notice',
    confirmation: { clientRequestId: 'fixture-stale-confirmation' }, submitLock: { current: false },
    uncertain: true, unresolvedRequest: { current: 'fixture-original-request' }, navigationPending: false, pasting:false,
    dedicatedOptions:{mode:'first-last-frame',watermark:true,seed:'77',negativePrompt:'old-negative',promptExtend:true},
    DEFAULT_BUSINESS_DEDICATED_VIDEO_OPTIONS:{mode:'freestyle',watermark:false,seed:'',negativePrompt:'',promptExtend:false},
    d:businessSeedanceCopy('zh-Hant'), seedanceReferenceIssue:seedance.seedanceReferenceIssue, seedanceReferenceLimits:seedance.seedanceReferenceLimits, seedanceReferenceMessage,
    models: [
      { id: 'fixture-image', modality: 'image', displayName: 'Image' },
      { id: 'minimax-h3', modality: 'video', displayName: 'H3', minSeconds: 4, maxSeconds: 15, defaultSeconds: 6 },
      { id: 'fixture-text', modality: 'text', displayName: 'Text' },
    ],
    businessStudioHref,
    startTransition: callback => callback(),
    router: { push: (...args) => pushes.push(args) },
    selectedJobId:'old-result',
    setSelectedJobId: value => { state.selectedJobId = value; },
    setSize: value => { state.size = value; },
    setResolution: value => { state.resolution = value; },
    setAssetIds: value => { state.assetIds = typeof value === 'function' ? value(state.assetIds) : value; },
    setPersonalVideoIds: value => { state.personalVideoIds = value; },
    assets: [], setAssets: value => { state.assets = typeof value === 'function' ? value(state.assets) : value; },
    setVideoMode: value => { state.videoMode = value; },
    setProviderAssets: value => { state.providerAssets = typeof value === 'function' ? value(state.providerAssets) : value; },
    setReferenceOrder: value => { state.referenceOrder = typeof value === 'function' ? value(state.referenceOrder) : value; },
    setOutputFormat: value => { state.outputFormat = value; },
    setSeed: value => { state.seed = value; },
    setImageCount: value => { state.imageCount = value; }, setImageQuality: value => {state.imageQuality=value;}, setImageNegative:value=>{state.imageNegative=value;}, setImagePromptExtend:value=>{state.imagePromptExtend=value;}, setImageBusinessAssets:value=>{state.imageBusinessAssets=typeof value==='function'?value(state.imageBusinessAssets):value;},
    setAudio: value => { state.audio = value; },
    setDedicatedOptions:value=>{state.dedicatedOptions=typeof value==='function'?value(state.dedicatedOptions):value;},
    setAspect:value=>{state.aspect=value;},
    setSeconds: value => { state.seconds = value; },
    setConfirmation: value => { state.confirmation = value; },
    setApiKey: value => { state.apiKey = value; },
    setError: value => { state.error = value; },
    setNotice: value => { state.notice = value; },
    fetch: () => { throw new Error('Navigation must never start a network or paid request'); },
    crypto: { randomUUID: () => { throw new Error('Locked navigation must not create another paid-request UUID'); } },
  };
  install(handlers, state);
  return { state, pushes };
}
function assertReset(state) {
  assert.equal(state.size, '');
  assert.equal(state.resolution, '');
  assert.deepEqual(Array.from(state.assetIds), []);
  assert.equal(state.videoMode, 'freestyle', 'A new model cannot inherit edit mode');
  assert.deepEqual(Array.from(state.providerAssets), [], 'A new model cannot inherit provider material IDs');
  assert.deepEqual(Array.from(state.referenceOrder), [], 'Frame order resets together with both material sources');
  assert.equal(state.outputFormat, 'mp4');
  assert.equal(state.seed, '');
  assert.equal(state.audio, false);
  assert.deepEqual({...state.dedicatedOptions},{mode:'freestyle',watermark:false,seed:'',negativePrompt:'',promptExtend:false},'Dedicated settings reset across model changes');
  assert.equal(state.confirmation, null, 'A stale paid confirmation is removed');
  assert.equal(state.uncertain, true, 'Unknown-request lock survives navigation');
  assert.equal(state.unresolvedRequest.current, 'fixture-original-request', 'The original recovery UUID survives navigation');
  assert.equal(state.prompt, 'A paper garden opens.', 'Switching tools preserves the draft prompt');
}
function assertPush(pushes, expected) {
  assert.equal(pushes.length, 1);
  const [href, options] = pushes[0];
  assert.deepEqual(parse(new URL(href, 'https://bluewing.example').search), expected);
  assert.equal(options.scroll, false, 'Tool navigation preserves workspace scroll');
}
for (const kind of ['image', 'video', 'text']) {
  const { state, pushes } = context();
  state.chooseKind(kind);
  if (kind === 'video') {
    assert.deepEqual(Array.from(state.assetIds),[71,72]);
    assert.equal(state.selectedJobId,'old-result');
    assertPush(pushes, {kind, modelId:'fixture-old-video', tab:'create'});
    continue;
  }
  assert.equal(state.selectedJobId,null);
  assertReset(state);
  assert.equal(state.apiKey, '', 'Leaving key setup clears unsaved secret input');
  assertPush(pushes, { kind, modelId: '', tab: 'create' });
  state.requestConfirmation({ preventDefault() {} });
  assert.equal(state.confirmation, null, 'Choosing a new modality cannot bypass an unknown submission');
}
for (const tab of ['create', 'key', 'history', 'assets', 'usage', 'models', 'workflows']) {
  const { state, pushes } = context();
  state.chooseTab(tab);
  assert.equal(state.confirmation,null,'Switching utility panels removes paid confirmation');
  assert.deepEqual(Array.from(state.assetIds),[71,72],'Asset management preserves the current reference draft');
  assert.equal(state.videoMode,'video-edit');
  assert.equal(state.uncertain,true,'Utility navigation retains ambiguous paid-request protection');
  assert.equal(state.apiKey, '');
  assert.equal(state.error, '');
  assert.equal(state.notice, '');
  assertPush(pushes, { kind: 'video', modelId: 'fixture-old-video', tab });
}
{
  const {state,pushes}=context();
  state.models.push({id:state.selected.id,modality:'video'});
  state.chooseModel(state.selected.id);
  assert.deepEqual(Array.from(state.assetIds),[71,72],'Reselecting a model keeps the references');
  assert.equal(state.selectedJobId,'old-result');
  assertPush(pushes,{kind:'video',modelId:state.selected.id,tab:'create'});
}
for (const id of ['fixture-image', 'minimax-h3', 'fixture-text']) {
  const { state, pushes } = context();
  state.chooseModel(id);
  assertReset(state);
  const selected = state.models.find(model => model.id === id);
  assertPush(pushes, { kind: selected.modality, modelId: id, tab: 'create' });
  assert.equal(state.seconds, selected.defaultSeconds ?? 5, 'The model receives its reviewed default duration');
}
{
  const { state, pushes } = context();
  state.chooseModel('not-in-this-account');
  assert.equal(pushes.length, 0, 'An arbitrary model URL cannot select a model outside the account catalog');
  assert.ok(state.confirmation, 'An invalid choice is a no-op');
}
for (const [method, value] of [['chooseModel', 'minimax-h3'], ['chooseKind', 'image'], ['chooseTab', 'history']]) {
  const { state, pushes } = context();
  state.submitLock.current = true;
  state[method](value);
  assert.equal(pushes.length, 1, `An in-flight submission leaves ${method} available`);
  assert.equal(state.confirmation, null);
  assert.equal(state.unresolvedRequest.current, 'fixture-original-request', 'Navigation preserves the exact request being acknowledged');
}
{
  const {state,pushes}=context();
  state.resetSelection(); state.chooseVideoMode('first-last-frame');
  assert.equal(state.videoMode,'first-last-frame'); assert.equal(state.seconds,30,'A compatible mode does not reset the selected duration'); assert.equal(state.confirmation,null);
  state.toggleLocalReference(71); state.toggleProviderReference({id:'provider-image',type:'image',status:'active'}); state.toggleLocalReference(72);
  assert.deepEqual(Array.from(state.referenceOrder),['local:71','provider:provider-image','local:72'],'Reference order follows actual cross-source click order');
  state.toggleLocalReference(71); state.toggleLocalReference(71);
  assert.deepEqual(Array.from(state.referenceOrder),['provider:provider-image','local:72','local:71'],'Removing and reselecting a frame moves it to the end');
  state.toggleProviderReference({id:'provider-image',type:'image',status:'active'});
  assert.equal(state.providerAssets.length,0); assert.deepEqual(Array.from(state.referenceOrder),['local:72','local:71']);
  state.chooseVideoMode('text-to-video');
  assert.equal(state.videoMode,'first-last-frame','An incompatible mode is rejected instead of silently losing the reference images');
  assert.equal(state.error,state.d.textReferences);
  state.chooseVideoMode('video-edit');
  assert.equal(state.seconds,-1,'Edit mode starts with provider-determined duration');
  assert.deepEqual(Array.from(state.assetIds),[72,71]); assert.deepEqual(Array.from(state.providerAssets),[]); assert.deepEqual(Array.from(state.referenceOrder),['local:72','local:71']);
  state.chooseVideoMode('video-extend'); assert.equal(state.seconds,-1);
  assert.equal(pushes.length,0,'Changing modes and frame references does not navigate, fetch or submit');
  assert.equal(state.uncertain,true,'Changing modes cannot clear an ambiguous prior paid request');
}
{
  const {state}=context(); state.resetSelection(); state.submitLock.current=true;
  state.chooseVideoMode('first-last-frame'); state.toggleLocalReference(99); state.toggleProviderReference({id:'inflight-provider',type:'image'});
  assert.equal(state.videoMode,'first-last-frame');
  assert.deepEqual(Array.from(state.referenceOrder),['local:99','provider:inflight-provider']);
  assert.equal(state.unresolvedRequest.current,'fixture-original-request','Edits affect the next draft while the original job remains recoverable');
}
{
  const { state, pushes } = context();
  let uuids = 0;
  state.uncertain = false;
  state.unresolvedRequest.current = null;
  state.confirmation = null;
  state.assetIds = [];
  state.selected = { id: 'fixture-old-video' };
  state.navigationPending = true;
  state.crypto.randomUUID = () => `fixture-transition-request-${++uuids}`;
  state.requestConfirmation({ preventDefault() {} });
  assert.equal(state.confirmation, null, 'A pending URL transition cannot open a paid confirmation with the old model');
  assert.equal(uuids, 0, 'A pending URL transition cannot allocate a new paid-request UUID');
  assert.equal(pushes.length, 0, 'A blocked confirmation does not navigate or submit');
  state.navigationPending = false;
  state.requestConfirmation({ preventDefault() {} });
  assert.equal(uuids, 1, 'Confirmation is available once URL navigation has finished');
  assert.equal(state.confirmation.clientRequestId, 'fixture-transition-request-1');
}
assert.ok(workspaceSource.includes('parseBusinessStudioLocation(search)'), 'Rendered modality/model/tab come from the current URL, including browser back/forward');

const workspaceAst = ts.createSourceFile('BusinessWorkspace.tsx', workspaceSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let locationEffect;
let generateDisabled;
function findLocationEffect(node) {
  if (ts.isCallExpression(node) && node.expression.getText(workspaceAst) === 'useEffect' && node.arguments[1] && ts.isArrayLiteralExpression(node.arguments[1])) {
    const dependencies = node.arguments[1].elements.map(item => item.getText(workspaceAst));
    if (['kind', 'modelId', 'tab', 'resetSelection'].every(item => dependencies.includes(item))) locationEffect = node.arguments[0].getText(workspaceAst);
  }
  if (ts.isJsxOpeningElement(node) && node.tagName.getText(workspaceAst) === 'button') {
    const disabled = node.attributes.properties.find(item => ts.isJsxAttribute(item) && item.name.getText(workspaceAst) === 'disabled');
    if (disabled?.initializer && ts.isJsxExpression(disabled.initializer) && disabled.initializer.expression?.getText(workspaceAst).includes('navigationPending')) generateDisabled = disabled.initializer.expression.getText(workspaceAst);
  }
  ts.forEachChild(node, findLocationEffect);
}
findLocationEffect(workspaceAst);
assert.ok(locationEffect, 'Browser back/forward has an actual model-dependent state reset effect');
assert.ok(generateDisabled, 'The actual generate control includes the URL-transition lock');
{
  const { state } = context();
  state.submitting = false; state.uncertain = false; state.selected = { id: 'fixture-model', nsfw: false };
  state.navigationPending = true;
  assert.equal(vm.runInNewContext(generateDisabled, state), true, 'The actual generation button is disabled during URL transition');
  state.navigationPending = false;
  assert.equal(vm.runInNewContext(generateDisabled, state), false, 'The generation button is available after navigation settles');
}
{
  const { state, pushes } = context();
  install({ onLocationChanged: locationEffect }, state);
  state.onLocationChanged();
  assertReset(state);
  assert.equal(pushes.length, 0, 'A URL change does not create another history entry');
}
{
  const { state } = context();
  install({ onLocationChanged: locationEffect }, state);
  state.restoredContext.current = 'video:fixture-old-video';
  state.onLocationChanged();
  assert.deepEqual(Array.from(state.referenceOrder), ['local:71','provider:old-video','local:72']);
  assert.equal(state.videoMode, 'video-edit', 'Cross-model navigation does not clear the setup just restored');
  assert.equal(state.restoredContext.current, null, 'The restore guard is used only for its destination');
}

// Render the real navigation component into a lightweight JSX tree and invoke
// its real button handlers. Both responsive copies are tested without a DOM.
const { businessStudioCopy } = load('lib/i18n/businessStudio.ts');
const { businessCopy } = load('lib/i18n/business.ts');
const { businessOperationsCopy } = load('lib/i18n/businessOperations.ts');
const { businessWorkflowsCopy } = load('lib/i18n/businessWorkflows.ts');
let navLocale='en';
let currentSearch = '';
const icons = Object.fromEntries(['IconImage', 'IconVideo', 'IconChat', 'IconAvatar', 'IconHistory', 'IconWing', 'IconAssets', 'IconApps', 'IconCanvas'].map(name => [name, function fixtureIcon() {}]));
const { default: BusinessStudioNav } = load('components/business/BusinessStudioNav.tsx', {
  react: { useId: () => 'fixture-search', useState: () => [currentSearch, value => { currentSearch = value; }] },
  'react/jsx-runtime': jsxRuntime,
  'next/link': function fixtureLink() {},
  '@/components/Icons': icons,
  '@/components/ModelLogo': function fixtureModelLogo() {},
  '@/lib/i18n/client': {useLocale:()=>navLocale},
  '@/lib/i18n/businessApps': load('lib/i18n/businessApps.ts'),
  '@/lib/i18n/businessProduction': load('lib/i18n/businessProduction.ts'),
  '@/lib/i18n/businessOperations': {businessOperationsCopy},
  '@/lib/i18n/businessWorkflows': {businessWorkflowsCopy},
  './BusinessStudio.module.css': new Proxy({}, { get: (_target, name) => String(name) }),
});
function navProps(locale = 'en') {
  navLocale=locale;
  const events = [];
  const props = {
    copy: businessStudioCopy(locale), business: businessCopy(locale), approved: true, keyConfigured: true, modelsLoading: false,
    models: [
      { id: 'fixture-image', displayName: 'Fixture Image', modality: 'image', nsfw: false },
      { id: 'minimax-h3', displayName: 'MiniMax H3', modality: 'video', nsfw: false },
      { id: 'kling-3.0', displayName: 'Kling 3.0', modality: 'video', nsfw: false },
      { id: 'fixture-text', displayName: 'Fixture Text', modality: 'text', nsfw: false },
    ],
    kind: 'video', selectedId: 'minimax-h3', tab: 'create',
    onKind: value => events.push(['kind', value]),
    onModel: value => events.push(['model', value]),
    onTab: value => events.push(['tab', value]),
  };
  return { props, events };
}
function buttonFor(tree, label) { return flatten(tree).find(node => node.type === 'button' && flatten(node.props.children).includes(label)); }
for (const locale of ['zh-Hant', 'zh-Hans', 'en', 'ja']) {
  const { props, events } = navProps(locale);
  for (const [key, value] of Object.entries(props.copy)) assert.ok(typeof value === 'string' && value.trim(), `${locale} copy ${key} exists`);
  const tree = BusinessStudioNav(props);
  for (const [kind, title] of [['image', 'imageTitle'], ['video', 'videoTitle'], ['text', 'textTitle']]) {
    currentSearch = 'stale filter'; events.length = 0;
    const button = buttonFor(tree, props.copy[title]);
    assert.ok(button && !button.props.disabled, `${locale} ${kind} has an enabled native button`);
    assert.equal(button.props['aria-pressed'], kind === 'video');
    button.props.onClick();
    assert.deepEqual(events, [['kind', kind]], 'Choosing a studio emits one navigation, avoiding duplicate router history entries');
    assert.equal(currentSearch, '', 'Choosing another modality clears the old model search');
  }
  assert(!JSON.stringify(tree).includes("Sand AI"), "Retired batch action is absent on desktop and mobile");
  for (const [label, tab] of [[businessWorkflowsCopy(locale).nav,'workflows'],[businessOperationsCopy(locale).keys,'key'],[businessOperationsCopy(locale).work,'history'],[businessOperationsCopy(locale).assets,'assets'],[businessOperationsCopy(locale).usage,'usage'],[businessOperationsCopy(locale).models,'models']]) {
    events.length = 0;
    buttonFor(tree, label).props.onClick();
    assert.deepEqual(events, [['tab', tab]], 'Utility controls open only their matching business view');
  }
  const links = flatten(tree).filter(node => node.props?.href);
  assert.equal(links.length, 1, 'There is only one explicit consumer-return link');
  assert.equal(links[0].props.href, '/studio');
  assert.ok(flatten(links[0].props.children).includes(props.copy.returnConsumer), 'The consumer-return link is clearly labeled in each language');
}
{
  currentSearch = '';
  const { props, events } = navProps();
  let tree = BusinessStudioNav(props);
  const modelButtons = flatten(tree).filter(node => node.type === 'button' && node.props.title === 'MiniMax H3');
  assert.equal(modelButtons.length, 1, 'The sidebar does not duplicate the model browser on phones');
  for (const button of modelButtons) {
    events.length = 0;
    button.props.onClick();
    assert.deepEqual(events, [['model', 'minimax-h3']], 'A model selection triggers exactly one account-scoped choice');
  }
  const inputs = flatten(tree).filter(node => node.type === 'input' && node.props.type === 'search');
  assert.equal(inputs.length, 1);
  inputs[0].props.onChange({ target: { value: '  KLING  ' } });
  tree = BusinessStudioNav(props);
  assert.equal(flatten(tree).filter(node => node.type === 'button' && node.props.title === 'MiniMax H3').length, 0, 'Search filters actual account models');
  assert.equal(flatten(tree).filter(node => node.type === 'button' && node.props.title === 'Kling 3.0').length, 1, 'Search is case-insensitive and trims whitespace');
  inputs[0].props.onChange({ target: { value: 'no-match' } });
  assert.ok(flatten(BusinessStudioNav(props)).includes(props.copy.noResults), 'An empty search has useful feedback');
  currentSearch = '';
  assert.ok(!flatten(BusinessStudioNav({ ...props, kind: 'text' })).some(node => node.props?.title === 'MiniMax H3'), 'Switching modality cannot leak a video model into the text list');
  const unapproved = BusinessStudioNav({ ...props, approved: false });
  assert.equal(flatten(unapproved).filter(node => node.type === 'button' && node.props.title).length, 0, 'Unapproved viewers cannot see a fabricated model catalog');
  assert.equal(buttonFor(unapproved, props.copy.imageTitle).props.disabled, true, 'Creation tools stay disabled before approval');
  const noKey = BusinessStudioNav({ ...props, keyConfigured: false });
  assert.equal(flatten(noKey).filter(node => node.type === 'button' && node.props.title).length, 0, 'No key means no usable catalog is invented');
  assert.ok(flatten(noKey).includes(props.copy.keyNotConnected), 'No-key state explains how to unlock the catalog');
  assert.equal(buttonFor(noKey, businessOperationsCopy(navLocale).keys).props.disabled, false, 'An approved account can still open key setup');
  assert.equal(buttonFor(noKey, businessWorkflowsCopy(navLocale).nav).props.disabled, false, 'An approved account can draft workflows without a key');
}

const { default: JobToasts } = load('components/JobToasts.tsx', {
  'react/jsx-runtime': jsxRuntime, 'next/link': function fixtureLink() {},
  'next/navigation': { usePathname: () => pathname },
  './Icons': { ...icons, IconClose: function fixtureClose() {}, IconCheck: function fixtureCheck() {} },
  '@/lib/jobsStore': { useGenerationJobs: () => ({ toasts: [{ id: 'fixture-consumer-job', title: 'Image ready', detail: 'Fixture', mode: 'image', ok: true }], dismissToast: () => {} }) },
  '@/lib/i18n/client': { useTr: () => value => value },
});
for (const path of ['/business', '/business/project']) {
  pathname = path;
  assert.equal(JobToasts(), null, 'Consumer generation notifications are absent in the independent business studio');
}
pathname = '/studio';
assert.ok(JobToasts(), 'Consumer job notifications continue working in the normal studio');
{
  const {state,pushes}=context();state.dedicatedOptions={...state.DEFAULT_BUSINESS_DEDICATED_VIDEO_OPTIONS};state.imageBusinessAssets=[];state.assetIds=[];
  state.selected={id:'happyhorse-1.1-i2v',supportsReferences:true,dedicatedVideo:{capability:'image-to-video',maxReferenceImages:1}};
  state.selectManagedAsset({id:'upload:first',uploadId:'first',type:'image',status:'processing',storageReady:true});
  assert.equal(state.imageBusinessAssets.length,1,'Native business source is selectable while its separate Seedance review is pending');
  assert.equal(pushes.length,1,'Selecting a native source returns to creation within the same business studio');
  assert.equal(state.confirmation,null,'Selecting a source invalidates stale paid confirmation');
  state.selectManagedAsset({id:'upload:second',uploadId:'second',type:'image',status:'active',storageReady:true});
  assert.equal(state.imageBusinessAssets.length,1,'Single-frame mode cannot acquire a second source');
  assert.equal(state.error,state.d.referenceLimitError);
  state.selectManagedAsset({id:'registered:first',uploadId:'first',type:'image',status:'active',storageReady:true});
  assert.equal(state.imageBusinessAssets.length,0,'The same upload can be deselected after a provider ID appears');
  state.selectManagedAsset({id:'upload:unready',uploadId:'unready',type:'image',status:'processing',storageReady:false});
  assert.equal(state.imageBusinessAssets.length,0,'Incomplete native uploads are not selectable');
  state.imageBusinessAssets=[{id:'old',uploadId:'old'}];state.confirmation={clientRequestId:'old'};
  state.chooseDedicatedOptions({...state.dedicatedOptions,mode:'first-last-frame'});
  assert.equal(state.imageBusinessAssets.length,0,'Changing first-frame mode clears prior source order');assert.equal(state.confirmation,null);
  state.submitLock.current=true;state.imageBusinessAssets=[{id:'locked'}];state.chooseDedicatedOptions({...state.dedicatedOptions,watermark:true});
  assert.equal(state.dedicatedOptions.watermark,true,'Dedicated settings remain editable during acknowledgement');assert.equal(state.imageBusinessAssets.length,1);
}
{
  const {state,pushes}=context();
  state.resetSelection();
  const capability=load('lib/businessWan3.ts').getBusinessWan3Capability('wan3.0-video');
  state.selected={id:'wan3.0-video',supportsReferences:true,dedicatedVideo:capability};
  state.assets=[{id:15,name:'Opening.png',src:'/api/assets/15/raw',contentType:'image/png'}];
  state.wan3ReferenceVideoExtension=load('lib/businessWan3.ts').wan3ReferenceVideoExtension;
  state.toggleWanPersonalReference(state.assets[0]);
  assert.equal(state.dedicatedOptions.mode,'subject-reference','Selecting from My Assets in the default mode switches to image references');
  assert.deepEqual(Array.from(state.referenceOrder),['local:15']);
  state.chooseDedicatedOptions({...state.dedicatedOptions,mode:'first-last-frame'});
  assert.deepEqual(Array.from(state.assetIds),[15],'Switching to compatible frame mode keeps the selected opening image');
  state.selectManagedAsset({id:'tail',uploadId:'tail',type:'image',status:'active',storageReady:true});
  assert.deepEqual(Array.from(state.referenceOrder),['local:15','business:tail']);
  state.chooseDedicatedOptions({...state.dedicatedOptions,mode:'image-to-video'});
  assert.equal(state.dedicatedOptions.mode,'first-last-frame','An incompatible switch must not silently discard either frame');
  state.removeDedicatedReference('business:tail');
  state.chooseDedicatedOptions({...state.dedicatedOptions,mode:'image-to-video'});
  assert.equal(state.dedicatedOptions.mode,'image-to-video');
  assert.deepEqual(Array.from(state.referenceOrder),['local:15']);
  assert.equal(pushes.length,1,'Only the return from the business assets page navigates');
}
console.log('PASS business studio: URL validation/roundtrip, actual model/kind/tab actions, back-forward reset, unknown-request preservation, in-flight and URL-transition confirmation/button locks, responsive nav, real search, four-language labels, approval/key states and consumer-shell/toast isolation; no network or paid calls.');
