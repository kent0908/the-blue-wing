'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const titles = ['候船','遺物','提燈','啟航'];
const prompts = ['夜幕落下，鏡頭沿濕滑的木棧道緩緩推近候船人。','中景。男人俯身，指尖停在長椅上的紅圍巾。','近景。他把提燈舉到眼前，停一拍，看向海面。','遠景。渡船離岸，鏡頭留在原地看著尾燈遠去。'];
const baseAssets = titles.map((name,i)=>({id:'frame'+i,name,type:'image',src:'./media/shot-'+(i+1)+'.webp'}));
const sample = location.protocol==='file:' ? 'https://thebluewing.studio/official-canvas-previews/the-last-ferry.mp4' : '/official-canvas-previews/the-last-ferry.mp4';
const marks=[0,5.8,11.6,17.4], names={business:'商務工作室',personal:'一般創作'}, views={board:'分鏡',cinema:'影片預覽',flow:'工作流'};
const initial=space=>({project:space==='business'?'最後一班渡船':'我的渡船練習',sel:0,shots:prompts.map((prompt,i)=>({prompt,refs:[baseAssets[i].id,baseAssets[(i+1)%4].id],edges:[['s1','in1'],['text','out']]})),uploads:[],saved:null});
const states={business:initial('business'),personal:initial('personal')}, dirty={business:false,personal:false};
const u=new URL(location.href);
let space=names[u.searchParams.get('space')] ? u.searchParams.get('space') : 'business', view=views[u.searchParams.get('view')] ? u.searchParams.get('view') : 'board';
let db,selected=new Set(),pendingFiles=[],dragPort=null,tapPort=null,toastTimer,previousFocus=null,cinemaSrc='sample';
const objectUrls=new Map(), state=()=>states[space], shot=()=>state().shots[state().sel];
function library(){return [...baseAssets,...state().uploads]}
function getAsset(id){return library().find(a=>a.id===id)}
function url(a){if(a.src)return a.src;if(!objectUrls.has(a.id))objectUrls.set(a.id,URL.createObjectURL(a.blob));return objectUrls.get(a.id)}
function note(msg){$('#toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',2900)}
function stamp(){document.body.dataset.dirty=String(dirty[space]);$('#saved').textContent=dirty[space]?'有未儲存的變更':state().saved?'已儲存在此裝置 · '+new Date(state().saved).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit'}):'此裝置草稿'}
function changed(){dirty[space]=true;stamp()}
function dbAccess(mode,cb){return new Promise((resolve,reject)=>{if(!db)return reject(Error('db'));const tx=db.transaction('drafts',mode);const req=cb(tx.objectStore('drafts'));tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
async function save(){
  const owner=space,snapshot=structuredClone(states[owner]); snapshot.saved=Date.now();
  const revision=version[owner];$('#save').disabled=true;
  try{await dbAccess('readwrite',s=>s.put(snapshot,owner));states[owner].saved=snapshot.saved;if(version[owner]===revision)dirty[owner]=false;stamp();note(names[owner]+'草稿已儲存')}
  catch{note('無法儲存。請檢查瀏覽器儲存權限及可用空間。')}finally{$('#save').disabled=false}
}
const version={business:0,personal:0};
function edit(){version[space]++;changed()}
function cancelLink(){tapPort=null;dragPort=null}
function go(v){cancelLink();view=v;cinemaSrc='sample';const target=new URL(location.href);target.searchParams.set('space',space);target.searchParams.set('view',view);try{history.replaceState({},'',target)}catch{}render()}
function selectShot(i){state().sel=i;cinemaSrc='sample';cancelLink();edit();render()}
function tile(i){return '<button class="shot" data-shot="'+i+'" aria-pressed="'+(i===state().sel)+'" aria-label="選取鏡頭 '+(i+1)+' '+titles[i]+'"><span class="caption"><b>0'+(i+1)+'</b><strong>'+titles[i]+'</strong><small>'+['00:00','00:06','00:12','00:17'][i]+'</small></span><img alt="" src="'+baseAssets[i].src+'"></button>'}
function board(){
  const strip='<div class="shots">'+titles.map((_,i)=>tile(i)).join('')+'</div>';
  return space==='personal'?'<div class="personalgrid"><img src="'+baseAssets[state().sel].src+'" alt="'+titles[state().sel]+'鏡頭">'+strip+'</div>':strip
}
function media(a){const src=esc(url(a));return a.type==='image'?'<img src="'+src+'" alt="">':a.type==='video'?'<video muted playsinline preload="metadata" src="'+src+'"></video>':'<span class="mediaicon" aria-hidden="true">♫</span>'}
function refBar(){const refs=shot().refs.map(getAsset).filter(Boolean);$('#used').innerHTML=refs.map(a=>'<button data-remove="'+esc(a.id)+'" title="從鏡頭移除" aria-label="從鏡頭移除 '+esc(a.name)+'">'+(a.type==='image'?media(a):'')+esc(a.name)+' ×</button>').join('')}
function cinema(){
 const choices=shot().refs.map(getAsset).filter(Boolean),asset=choices.find(a=>a.id===cinemaSrc);
 const src=asset?esc(url(asset)):sample;
 const viewer=asset?.type==='image'?'<img src="'+src+'" alt="'+esc(asset.name)+'">':asset?.type==='audio'?'<audio controls src="'+src+'"></audio>':'<video id="movie" controls playsinline preload="metadata" poster="'+baseAssets[state().sel].src+'" src="'+src+'"></video>';
 return '<div class="filmstage">'+viewer+'</div><div class="filmline"><strong>SHOT 0'+(state().sel+1)+' / 04</strong><label>播放來源 <select id="source"><option value="sample">示範短劇 · 23 秒</option>'+choices.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===cinemaSrc?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></label></div><div class="strip">'+titles.map((_,i)=>tile(i)).join('')+'</div>'
}
const pinNames={s1:'素材 A',s2:'素材 B',in1:'參考 1',in2:'參考 2',text:'鏡頭描述',out:'影片預覽'};
const canJoin=(a,b)=>['s1','s2'].includes(a)&&['in1','in2'].includes(b)||a==='text'&&b==='out';
function pair(a,b){return canJoin(a,b)?[a,b]:canJoin(b,a)?[b,a]:null}
function port(id,input=false){return '<button class="port '+(input?'in':'')+'" data-port="'+id+'" aria-label="'+pinNames[id]+(input?' 輸入端':' 輸出端')+'"><i></i></button>'}
function sourceNode(i){const refs=shot().refs.map(getAsset).filter(Boolean);const a=refs.find(item=>item.id===shot().slots?.[i])||refs[i];if(!a)return '<div class="node"><button data-empty="1">＋ 加素材</button></div>';return '<div class="node"><strong>素材 '+(i?'B':'A')+' · '+esc(a.name)+'</strong>'+media(a)+'<select data-slot="'+i+'" aria-label="選擇素材 '+(i?'B':'A')+'">'+refs.map(opt=>'<option value="'+esc(opt.id)+'" '+(opt.id===a.id?'selected':'')+'>'+esc(opt.name)+'</option>').join('')+'</select>'+port(i?'s2':'s1')+'</div>'}
function flow(){return '<div class="flowhead"><strong>節點接線</strong><p id="hint" role="status"></p></div><div class="flow" id="graph"><svg class="wires" aria-hidden="true"></svg><div class="nodes">'+sourceNode(0)+sourceNode(1)+'</div><div class="node">'+port('in1',true)+port('in2',true)+'<strong>鏡頭描述</strong><p id="node-prompt">'+esc(shot().prompt)+'</p>'+port('text')+'</div><div class="node output">'+port('out',true)+'<strong>影片預覽</strong><img src="'+baseAssets[state().sel].src+'" alt="'+titles[state().sel]+'"></div></div><div class="links" aria-label="移除連線"></div>'}
function flowUI(){
 const graph=$('#graph');if(!graph)return;
 const hint=tapPort?'已選「'+pinNames[tapPort]+'」，點選亮起的端點完成接線。':'拖曳圓點，或依序點兩個端點接線。';
 $('#hint').textContent=hint;
 const origin=graph.getBoundingClientRect(),mobile=matchMedia('(max-width:760px)').matches;
 const pos=id=>{const r=graph.querySelector('[data-port="'+id+'"] i').getBoundingClientRect();return [r.left+r.width/2-origin.left-1,r.top+r.height/2-origin.top-1]};
 function curve(a,b){const [x,y]=a,[X,Y]=b;return mobile?'M'+a+' C'+[x,y+(Y-y)*.58]+' '+[X,Y-(Y-y)*.58]+' '+b:'M'+a+' C'+[x+(X-x)*.52,y]+' '+[X-(X-x)*.52,Y]+' '+b}
 const visibleEdges=shot().edges.filter(([a,b])=>graph.querySelector('[data-port="'+a+'"]') && graph.querySelector('[data-port="'+b+'"]'));let paths=visibleEdges.map(([a,b])=>'<path class="edge" d="'+curve(pos(a),pos(b))+'"/>').join('');
 if(dragPort?.point)paths+='<path class="ghost" d="'+curve(pos(dragPort.id),[dragPort.point[0]-origin.left-1,dragPort.point[1]-origin.top-1])+'"/>';
 $('.wires').innerHTML=paths;for(const p of $$('.edge')){const at=p.getPointAtLength(p.getTotalLength()*.53);const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');dot.setAttribute('cx',at.x);dot.setAttribute('cy',at.y);dot.setAttribute('r','3.2');$('.wires').append(dot)}
 for(const b of $$('.port')){const id=b.dataset.port;b.classList.toggle('active',id===tapPort);b.classList.toggle('target',!!tapPort&&!!pair(tapPort,id));b.classList.toggle('linked',shot().edges.some(e=>e.includes(id)));b.setAttribute('aria-pressed',String(id===tapPort))}
 $('.links').innerHTML=visibleEdges.map(([a,b])=>'<button data-unlink="'+a+','+b+'" aria-label="移除連線 '+pinNames[a]+' 到 '+pinNames[b]+'">'+pinNames[a]+' → '+pinNames[b]+' ×</button>').join('')
}
function connect(a,b){const p=pair(a,b);if(!p){note('請選擇亮起的相容端點');return}const edges=shot().edges;if(!edges.some(e=>e[0]===p[0]&&e[1]===p[1])){shot().edges=edges.filter(e=>e[1]!==p[1]).concat([p]);edit()}cancelLink();flowUI();note('已連接 '+pinNames[p[0]]+' → '+pinNames[p[1]])}
function tap(id){if(!tapPort||tapPort===id){tapPort=tapPort===id?null:id;flowUI()}else connect(tapPort,id)}
let observer;
function render(){
 observer?.disconnect();document.body.dataset.view=view;$('#space-label').textContent=names[space]+' / '+views[view];$('#project').textContent=state().project;
 $$('[data-space]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.space===space)));$$('[data-view]').filter(b=>b.tagName==='BUTTON').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
 $('#surface').innerHTML=view==='flow'?flow():view==='cinema'?cinema():board();$('#shotnum').textContent='0'+(state().sel+1);$('#prompt').value=shot().prompt;$('#play span').textContent=view==='cinema'?'返回分鏡':'預覽影片';refBar();stamp();
 if(view==='flow'){flowUI();observer=new ResizeObserver(flowUI);observer.observe($('#graph'));for(const n of $$('.node'))observer.observe(n)}
 const mov=$('#movie');if(mov&&cinemaSrc==='sample')mov.addEventListener('loadedmetadata',()=>{mov.currentTime=marks[state().sel]},{once:true})
}
function drawChoices(){const all=[...library(),...pendingFiles];$('#choices').innerHTML=all.map(a=>'<button class="asset" data-pick="'+esc(a.id)+'" aria-pressed="'+selected.has(a.id)+'">'+media(a)+'<span>'+esc(a.name)+'</span><i aria-hidden="true">'+(selected.has(a.id)?'✓':'+')+'</i></button>').join('');$('#picked').textContent='已選 '+selected.size+' 個素材'}
function openAssets(){previousFocus=document.activeElement;pendingFiles=[];selected=new Set(shot().refs);drawChoices();$('#assets').showModal()}
function addFiles(files){const invalid=[];for(const f of files){const type=f.type.split('/')[0];if(!['image','video','audio'].includes(type)){invalid.push(f.name);continue}const a={id:crypto.randomUUID(),name:f.name,type,blob:f};pendingFiles.push(a);selected.add(a.id)}drawChoices();if(invalid.length)$('#picked').textContent+=' · 格式不支援：'+invalid.join('、')}
$('#asset-open').onclick=openAssets;$('#file').onchange=e=>{addFiles(e.target.files);e.target.value=''};
$('#dropzone').ondragover=e=>{e.preventDefault();e.currentTarget.classList.add('drag')};$('#dropzone').ondragleave=e=>e.currentTarget.classList.remove('drag');$('#dropzone').ondrop=e=>{e.preventDefault();$('#dropzone').classList.remove('drag');addFiles(e.dataTransfer.files)};
$('#choices').onclick=e=>{const b=e.target.closest('[data-pick]');if(!b)return;const id=b.dataset.pick;if(selected.has(id))selected.delete(id);else selected.add(id);drawChoices();$('#choices [data-pick="'+id+'"]').focus()};
$('#apply').onclick=()=>{state().uploads.push(...pendingFiles);pendingFiles=[];shot().refs=[...selected];edit();$('#assets').close();render();note('已套用至鏡頭 0'+(state().sel+1))};
$('#assets').onclose=()=>{for(const a of pendingFiles){if(objectUrls.has(a.id))URL.revokeObjectURL(objectUrls.get(a.id));objectUrls.delete(a.id)}pendingFiles=[];previousFocus?.focus()};
$('#save').onclick=save;$('#play').onclick=()=>go(view==='cinema'?'board':'cinema');
$('#prompt').oninput=e=>{shot().prompt=e.target.value;if($('#node-prompt'))$('#node-prompt').textContent=shot().prompt;edit()};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.empty){openAssets()}else if(b.dataset.space){space=b.dataset.space;go(view)}else if(b.dataset.view)go(b.dataset.view);else if(b.dataset.shot!==undefined)selectShot(Number(b.dataset.shot));else if(b.dataset.remove){shot().refs=shot().refs.filter(id=>id!==b.dataset.remove);edit();render()}else if(b.dataset.unlink){shot().edges=shot().edges.filter(edge=>edge.join(',')!==b.dataset.unlink);cancelLink();edit();flowUI()}else if(b.dataset.port&&e.detail===0)tap(b.dataset.port)
});
document.addEventListener('change',e=>{if(e.target.dataset.slot!==undefined){shot().slots??={};shot().slots[e.target.dataset.slot]=e.target.value;edit();render()}else if(e.target.id==='source'){cinemaSrc=e.target.value;render()}});
document.addEventListener('pointerdown',e=>{const p=e.target.closest('.port');if(!p||e.button!==0)return;e.preventDefault();p.focus();dragPort={id:p.dataset.port,start:[e.clientX,e.clientY],pointer:e.pointerId};p.setPointerCapture(e.pointerId)});
document.addEventListener('pointermove',e=>{if(!dragPort||e.pointerId!==dragPort.pointer)return;const dx=e.clientX-dragPort.start[0],dy=e.clientY-dragPort.start[1];if(Math.hypot(dx,dy)>7||dragPort.point){dragPort.point=[e.clientX,e.clientY];tapPort=dragPort.id;flowUI()}});
document.addEventListener('pointerup',e=>{if(!dragPort||e.pointerId!==dragPort.pointer)return;const origin=dragPort.id,moved=!!dragPort.point;dragPort=null;if(!moved){tap(origin);return}const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('.port');if(hit&&hit.dataset.port!==origin)connect(origin,hit.dataset.port);else{tapPort=null;flowUI()}});
document.addEventListener('pointercancel',()=>{cancelLink();flowUI()});document.addEventListener('keydown',e=>{if(e.key==='Escape'){cancelLink();flowUI()}});
async function boot(){try{db=await new Promise((resolve,reject)=>{const r=indexedDB.open('tbw-design-preview-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('drafts');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});for(const s of Object.keys(states)){const stored=await dbAccess('readonly',store=>store.get(s));if(stored)states[s]=stored}}
 catch{note('此瀏覽器無法讀取本機草稿')}render()}
boot();
