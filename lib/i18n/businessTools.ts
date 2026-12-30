import type { Locale } from "./locale";
import { simplifyChinese } from "./simplifyChinese";

const zh = {
  board:"分鏡台", presets:"提示詞工具", use:"加入提示詞", cancel:"關閉", undo:"復原", appended:"已加在原文後面",
  reel:"我的作品", frame:"作品轉影片", first:"以選取圖片為首幀", motion:"動作與運鏡", pick:"選一張已完成的商務圖片。多圖作品使用第一張。", missing:"沒有符合條件的圖片。",
  check:"預覽費用", image:"圖片模型",video:"影片模型", duration:"秒數",ratio:"畫幅", res:"解析度", audio:"生成聲音",
  script:"劇本", name:"專案名稱", look:"角色與場景設定",lookHint:"寫下每個鏡頭都要保留的造型、場景或光線", import:"拆成鏡頭", append:"加入鏡頭",
  input:"一行一鏡，最多 8 鏡。可貼上劇本，或先試用範例。", sample:"試用範例", load:"帶入目前提示詞", text:"帶入文字作品", exampleName:"雨停之前",
  example:["末班公車停在積水旁，玻璃窗映出街對面的舊書店。","少女在起霧的車窗上畫了一艘小船。","公車駛離，書店老闆在櫥窗另一側補上一片帆。"],
  still:"畫面", camera:"運鏡", remove:"移除", up:"往前", down:"往後", add:"新增一鏡", shots:"鏡頭",seconds:"秒",
  moves:["固定鏡位，讓動作在畫面內發生。","緩慢推近，焦點留在主體。","平行側移，以前景帶出空間層次。","緩慢拉遠，交代周圍環境。","跟隨主體，保持穩定的拍攝距離。"],
  saved:"建立工作流", saving:"建立中…", free:"每鏡建立一張分鏡圖與一段影片的節點。建立時不扣費，進入畫布後再執行。", unadded:"請先加入或清空劇本欄。", size:"最多 8 鏡，每鏡畫面限 600 字。", unavailable:"此帳號沒有可用的相容模型。", invalid:"請檢查鏡頭內容、模型與秒數，並移除網址或金鑰。", failed:"無法確認是否已建立，請先到工作流清單查看。", private:"未建立的分鏡只保留到重新整理前。",
  imageSkills:[
    ["商品主視覺","讓商品站在畫面右側三分線，左側留下標題空間。側逆光勾出材質，保留包裝比例與原有標誌，不額外加字。"],
    ["角色三視圖","同一角色按正面、左側面、背面排列。全身等高，頭頂和腳底對齊，髮色、衣褶、配件與比例一致，淺灰背景。"],
    ["九格分鏡","以三乘三等大畫格畫出同一場戲。第一排交代地點和人物，第二排推進衝突，第三排呈現反應和結局。維持服裝、軸線與光向。"]],
  videoSkills:[
    ["商品短片","從材質微距開始，光線掃過邊緣。鏡頭沿產品側面滑動，最後退到完整輪廓，停留一拍讓包裝清晰可讀。"],
    ["雙人對戲","先用過肩中景交代兩人距離，對方說完後延遲半拍再切反應近景。保持視線方向和人物站位，不越軸。"],
    ["遊戲預告","低角度跟拍角色起跑，擦過近景遮擋後顯露遠方關卡。主角短暫停步，遠處敵影掠過，鏡頭停在角色背後。"]],
  textSkills:[
    ["短劇拆鏡","請把故事拆成 4 到 6 個可拍攝的鏡頭。每行只寫一個鏡頭，依序寫出人物、地點、動作和可見的情緒變化。不要編號或標題。"],
    ["廣告腳本","寫一段 15 秒商品廣告，分成使用困擾、產品動作和結果。每段註明秒數、景別與一句台詞，不虛構產品數據。"],
    ["連戲檢查","逐鏡檢查時間、人物位置、視線、道具與服裝。只列出不一致的鏡頭，以及能保留原劇情的修正方式。"]],
};
type Copy=typeof zh;
const en:Copy={
  board:"Storyboard",presets:"Prompt tools",use:"Append to prompt",cancel:"Close",undo:"Undo",appended:"Added to the end of your prompt",
  reel:"My work",frame:"Animate a still",first:"Use the selected image as the first frame",motion:"Action and camera",pick:"Choose a completed studio image. For sets, the first image is used.",missing:"No suitable images.",
  check:"Review cost",image:"Image model",video:"Video model",duration:"Seconds",ratio:"Aspect ratio",res:"Resolution",audio:"Generate audio",
  script:"Script",name:"Project name",look:"Cast and setting",lookHint:"Keep costumes, locations or lighting consistent across shots",import:"Split into shots",append:"Append shots",
  input:"One shot per line, up to 8 shots. Paste a script or start with the example.",sample:"Use example",load:"Use current prompt",text:"Use text result",exampleName:"Before the rain stops",
  example:["The last bus pulls up by a puddle, its windows reflecting a used bookstore.","A girl draws a boat on the foggy glass.","As the bus leaves, the bookseller draws a sail on the shop window."],
  still:"Visual",camera:"Camera",remove:"Remove",up:"Move up",down:"Move down",add:"Add shot",shots:"shots",seconds:"s",
  moves:["Locked camera. Let the action unfold within the frame.","Slow push in. Keep focus on the subject.","Track sideways past foreground details for depth.","Slowly pull back to reveal the surroundings.","Follow the subject at a fixed distance."],
  saved:"Create workflow",saving:"Creating…",free:"Each shot gets one still and one video node. Creation is free. Run them separately on the canvas.",unadded:"Add or clear the remaining script first.",size:"Up to 8 shots, 600 characters each.",unavailable:"No compatible models available for this account.",invalid:"Check shots, models and duration. Remove any URLs or keys.",failed:"Could not confirm creation. Check your workflows before trying again.",private:"Unsaved shots are cleared on refresh.",
  imageSkills:[["Product hero","Place the product on the right third with room for copy on the left. Use rim light to reveal the material. Keep the package and logo intact. No added text."],["Character sheet","Show the same character from front, left and back. Align head and feet, keep proportions, hair, folds and accessories consistent on a light grey background."],["Nine panels","Draw a 3 by 3 storyboard. Establish place and cast, build conflict, then show reaction and resolution. Preserve costumes, screen direction and light."]],
  videoSkills:[["Product film","Start on a macro texture. Rake light over the edge, slide along the product and pull back to a readable package. Hold a beat."],["Dialogue","Establish distance over one shoulder. Wait a beat after the line before cutting to the listener. Preserve eyelines and the axis."],["Game trailer","Track a running character from below. Pass behind a foreground shape to reveal the level. A distant enemy moves as the hero stops. Hold from behind."]],
  textSkills:[["Shot list","Break the story into 4 to 6 filmable shots. Write only one visual per line with cast, place, action and a visible emotional change. No headings or numbering."],["Ad script","Write a 15-second ad in three beats. Show a problem, product use and the result. Give duration, framing and one line per beat. Do not invent claims."],["Continuity","Check time, blocking, eyelines, props and clothes across shots. List only conflicts and fixes that preserve the story."]],
};
const ja:Copy={
  board:"絵コンテ",presets:"プロンプト集",use:"末尾に追加",cancel:"閉じる",undo:"元に戻す",appended:"末尾に追加しました",
  reel:"作品",frame:"作品を動画に",first:"選択した画像を開始フレームに使用",motion:"動きとカメラ",pick:"完成済みの画像を選択。複数枚の場合は最初の画像を使います。",missing:"使用できる画像がありません。",
  check:"料金を確認",image:"画像モデル",video:"動画モデル",duration:"秒数",ratio:"画面比率",res:"解像度",audio:"音声を生成",
  script:"脚本",name:"プロジェクト名",look:"登場人物と舞台",lookHint:"全カットで共通の衣装、場所、照明など",import:"カットに分割",append:"カットを追加",
  input:"1行1カット、最大8カット。脚本を貼るか、作例を試してください。",sample:"作例を試す",load:"プロンプトを使う",text:"文章作品を使う",exampleName:"雨がやむ前に",
  example:["水たまりのそばに最終バスが止まり、窓に古書店が映る。","少女が曇った窓に小舟を描く。","バスが去り、古書店主が店のガラスに帆を描き足す。"],
  still:"画面",camera:"カメラ",remove:"削除",up:"上へ",down:"下へ",add:"カットを追加",shots:"カット",seconds:"秒",
  moves:["固定カメラで動きを捉える。","主役に焦点を合わせてゆっくり寄る。","前景をかすめて横移動し、奥行きを出す。","ゆっくり引いて周囲を見せる。","一定の距離で主役を追う。"],
  saved:"ワークフローを作成",saving:"作成中…",free:"各カットに画像と動画のノードを作ります。作成は無料です。生成はキャンバスで実行します。",unadded:"脚本を追加するか、入力欄を空にしてください。",size:"最大8カット、各600文字まで。",unavailable:"対応するモデルがありません。",invalid:"内容と秒数を確認し、URLやキーを削除してください。",failed:"保存を確認できません。一覧を確認してください。",private:"未保存のカットは再読み込みで消えます。",
  imageSkills:[["商品ビジュアル","右側に商品を置き、左側に余白を確保。逆光で素材を際立たせ、パッケージとロゴを保つ。文字を追加しない。"],["三面図","同一人物の正面、左側面、背面を並べる。頭と足を揃え、比率、髪、服、装飾を統一。薄い灰色の背景。"],["9コマ絵コンテ","3列3段で場所と人物、葛藤、反応と結末を順に描く。衣装、視線、光の方向を統一する。"]],
  videoSkills:[["商品映像","質感の接写から始める。縁を光が走り、側面をなぞって全体へ引く。最後に一拍止める。"],["二人の会話","肩越しの画で距離を示し、台詞の後に一拍置いて聞き手の表情へ。目線と軸を保つ。"],["ゲーム予告","走る主人公を低い位置から追う。前景を抜けて舞台を見せ、立ち止まる背中越しに敵の影が通る。"]],
  textSkills:[["カット割り","物語を4〜6カットに分け、各行に人物、場所、動き、表情の変化を書く。見出しや番号は不要。"],["広告脚本","15秒の広告を悩み、使用、結果の3場面で書く。秒数、画角、台詞を指定し、根拠のない数値は使わない。"],["連続性チェック","時間、立ち位置、目線、小道具、衣装の矛盾と、筋を保つ修正案だけを挙げる。"]],
};
export const toolsCopy:Record<Locale,Copy>={"zh-Hant":zh,"zh-Hans":simplifyChinese(zh),en,ja};
