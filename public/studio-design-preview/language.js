'use strict';
const words = [
 ['設計預覽','设计预览','Design preview','デザインプレビュー'],['商務工作室','商务工作室','Business studio','ビジネススタジオ'],['一般創作','一般创作','Personal studio','個人スタジオ'],['最後一班渡船','最后一班渡船','The Last Ferry','最終の渡し船'],['我的渡船練習','我的渡船练习','My ferry study','渡し船の習作'],
 ['工作流','工作流','Workflow','ワークフロー'],['分鏡','分镜','Storyboard','絵コンテ'],['影片預覽','视频预览','Video preview','映像プレビュー'],['預覽影片','预览视频','Preview video','映像を見る'],['返回分鏡','返回分镜','Storyboard','絵コンテへ'],['鏡頭描述','镜头描述','Shot direction','ショット指示'],['儲存草稿','保存草稿','Save draft','下書きを保存'],['加素材','加素材','Add media','素材を追加'],['此裝置草稿','本设备草稿','Draft on this device','この端末の下書き'],['有未儲存的變更','有未保存的更改','Unsaved changes','未保存の変更'],['已儲存在此裝置','已保存在本设备','Saved on this device','この端末に保存済み'],['草稿已儲存','草稿已保存','draft saved','の下書きを保存しました'],
 ['素材庫','素材库','Media library','素材ライブラリ'],['加入素材','加入素材','Add media','素材を追加'],['選擇裝置檔案','选择设备文件','Choose files','ファイルを選択'],['圖片、影片或音訊，也可拖曳到這裡','图片、视频或音频，也可拖到这里','Images, video or audio. Drop files here.','画像・動画・音声をドラッグして追加できます'],['套用至鏡頭','应用到镜头','Apply to shot','ショットに適用'],['已選 ','已选 ','Selected: ','選択中：'],[' 個素材',' 个素材',' items',' 件'],['已套用至鏡頭','已应用到镜头','Applied to shot','適用したショット'],['格式不支援','格式不支持','Unsupported format','未対応の形式'],
 ['候船','候船','Pier','桟橋'],['遺物','遗物','The scarf','形見'],['提燈','提灯','Lantern','灯火'],['啟航','启航','Departure','出航'],['節點接線','节点接线','Node connections','ノード接続'],['拖曳圓點，或依序點兩個端點接線。','拖动圆点，或依次点两个端点接线。','Drag a port, or tap two ports to connect.','端点をドラッグ、または2つの端点を順にタップして接続。'],['已選「','已选「','Selected “','「'],['」，點選亮起的端點完成接線。','」，点亮起的端点完成接线。','”. Choose a highlighted port.','」を選択中。光っている端点をタップ。'],['請選擇亮起的相容端點','请选择亮起的兼容端点','Choose a highlighted compatible port','光っている接続先を選択してください'],['已連接','已连接','Connected','接続済み'],['素材 A','素材 A','Source A','素材 A'],['素材 B','素材 B','Source B','素材 B'],['參考 1','参考 1','Ref 1','参照 1'],['參考 2','参考 2','Ref 2','参照 2'],['播放來源','播放来源','Playback source','再生ソース'],['示範短劇 · 23 秒','示范短剧 · 23 秒','Demo film · 23 sec','サンプル映像 · 23秒'],
 ['跳到工作區','跳到工作区','Skip to workspace','ワークスペースへ'],['工作區','工作区','Workspace','ワークスペース'],['檢視','视图','Views','表示'],['創作內容','创作内容','Studio','制作エリア'],['關閉素材庫','关闭素材库','Close media library','素材を閉じる'],['從鏡頭移除','从镜头移除','Remove from shot','ショットから外す'],['選取鏡頭','选取镜头','Select shot','ショットを選択'],['移除連線','移除连线','Disconnect','接続解除'],[' 到 ',' 到 ',' to ',' から '],['輸入端','输入端','input','入力'],['輸出端','输出端','output','出力'],['此瀏覽器無法讀取本機草稿','此浏览器无法读取本机草稿','Local drafts are unavailable in this browser','このブラウザで下書きを読み込めません'],['無法儲存。請檢查瀏覽器儲存權限及可用空間。','无法保存。请检查浏览器存储权限和可用空间。','Could not save. Check browser storage permissions and space.','保存できません。ブラウザの権限と空き容量をご確認ください。']
].sort((a,b)=>b[0].length-a[0].length);
const modes=['zh-Hant','zh-Hans','en','ja'], labels=new Map(words.map(r=>[r[0],r]));
const localUrl=new URL(location.href);let language=modes.includes(localUrl.searchParams.get('lang'))?localUrl.searchParams.get('lang'):'zh-Hant';
const expression=new RegExp(words.map(row=>row[0]).join('|'),'g');
function loc(value){return language==='zh-Hant'?value:value.replace(expression,match=>labels.get(match)[modes.indexOf(language)])}
const original=new WeakMap();
function localize(node){
 if(node.nodeType===3){
  if(node.parentElement?.closest('script,style,textarea,#node-prompt,.asset span,[data-remove],.node strong'))return;
  const originalState=original.get(node), before=node.textContent;
  const src=originalState?.after===before?originalState.src:before,after=loc(src);
  original.set(node,{src,after});if(before!==after)node.textContent=after;
 }else if(node.nodeType===1){
  if(node.matches('script,style'))return;
  for(const k of ['aria-label','title']){
   if(!node.hasAttribute(k))continue;
   const old=node.getAttribute('data-original-'+k)||node.getAttribute(k);node.setAttribute('data-original-'+k,old);node.setAttribute(k,loc(old));
  }
  for(const child of node.childNodes)localize(child);
 }
}
const selectLanguage=document.querySelector('#lang');selectLanguage.value=language;
function updateLocale(){document.documentElement.lang=language;localize(document.body)}
new MutationObserver(rs=>{for(const r of rs){if(r.type==='characterData')localize(r.target);else for(const n of r.addedNodes)localize(n)}}).observe(document.body,{subtree:true,childList:true,characterData:true});
selectLanguage.onchange=()=>{language=selectLanguage.value;const u=new URL(location.href);u.searchParams.set('lang',language);try{history.replaceState({},'',u)}catch{}updateLocale()};updateLocale();
