import type { Locale } from "./locale";
import { simplifyChinese } from "./simplifyChinese";

const zh = {
  title:"用文字建立工作流", placeholder:"想拍什麼？寫下主題、素材、片長和畫面比例。", revision:"想改哪裡？例如，把第二個鏡頭改成特寫。",
  samples:["商品廣告","雙人短劇","角色設計"],
  briefs:["做一支 12 秒直式咖啡廣告。先生成一張晨光下的藍色咖啡杯主視覺，再從這張圖分出兩支各 6 秒的影片，用 Seedance 2.6，一支拍蒸氣，一支拍窗影。","做一支 18 秒橫式短劇。雨夜的末班車上，兩名舊友隔窗認出彼此。先做角色定裝照，再規劃三個各 6 秒的鏡頭。","我會上傳一張角色圖。保留臉型和服裝，分別製作正面、側面、背面三張白底設定圖。"],
  model:"規劃模型",plan:"規劃工作流",replan:"依修改重新規劃",loading:"讀取模型中…",busy:"正在安排鏡頭與接線…",retry:"重新讀取",
  saving:"建立中…",save:"建立並開啟畫布",reset:"捨棄草稿",name:"工作流名稱",image:"圖片",video:"影片",source:"上傳素材",upload:"進入畫布後選一張參考圖",from:"引用",step:"步驟",
  unplanned:"修改尚未套用，請重新規劃或清空修改欄。",cost:"下一次規劃最多 {n} 點",byok:"文字規劃由 SIRAYA 按用量計費",note:"建立畫布不會執行圖影生成。",spent:"上次規劃已扣 {n} 點",pending:"文字費用待對帳",
  none:"目前沒有相容的規劃或創作模型，請檢查帳戶與模型權限。",invalid:"回覆無法轉成工作流。請簡化需求，重新規劃會再計費。",unsupported:"可規劃參考圖、圖片與影片，剪輯合成需另行完成。",
  mismatch:"找不到符合片長或指定型號的模型。請調整秒數或型號。",secret:"請移除金鑰等機密資料。",tooLong:"請縮短需求或減少鏡頭。",failed:"規劃未完成，請先查看文字作品與費用紀錄。",saveError:"未能確認儲存結果，請先查看工作流清單。",balance:"點數不足，請先儲值。",stale:"費率已更新，請重新讀取。",edit:"編輯提示詞",request:"商務追蹤編號",
};
type Copy = typeof zh;
const en: Copy = {
  title:"Describe a workflow",placeholder:"What do you want to make? Include assets, duration and format.",revision:"What should change? Try a close-up for the second shot.",
  samples:["Product ad","Short drama","Character sheet"],
  briefs:["Make a vertical 12-second coffee ad. Create a blue cup in morning light, then use it for two 6-second Seedance 2.6 shots, one of steam and one of window shadows.","Make an 18-second landscape drama. Two old friends recognize each other through the window of the last bus on a rainy night. Design the cast first, then plan three 6-second shots.","I will upload a character reference. Keep the face and clothes consistent in three separate white-background views, front, profile and back."],
  model:"Planning model",plan:"Plan workflow",replan:"Revise plan",loading:"Loading models…",busy:"Planning shots and connections…",retry:"Reload",
  saving:"Creating…",save:"Create and open canvas",reset:"Discard draft",name:"Workflow name",image:"Image",video:"Video",source:"Upload",upload:"Choose a reference on the canvas",from:"Uses",step:"Step",
  unplanned:"Replan or clear your unsent changes first.",cost:"Up to {n} credits per plan",byok:"SIRAYA bills text planning by usage",note:"Creating the canvas won’t run any media jobs.",spent:"This plan used {n} credits",pending:"Text charge pending",
  none:"No compatible planning or media model. Check your account and model access.",invalid:"Could not read the plan. Simplify the brief. A new plan incurs a new charge.",unsupported:"Plan reference images, stills and clips here. Edit and stitch clips separately.",
  mismatch:"No matching model. Change the duration or requested model.",secret:"Remove API keys and sensitive data.",tooLong:"Shorten the brief or reduce the shot count.",failed:"Planning did not finish. Check text history and charges before trying again.",saveError:"Save unconfirmed. Check the workflow list first.",balance:"Insufficient credits.",stale:"Rates changed. Reload before planning.",edit:"Edit prompt",request:"Request ID",
};
const ja: Copy = {
  title:"文章からワークフローを作成",placeholder:"テーマ、素材、尺、画面比率などを入力してください。",revision:"変更点を入力。例「2カット目をアップに変更」",
  samples:["商品広告","短編ドラマ","キャラクター設定"],
  briefs:["縦型12秒のコーヒー広告。朝日に照らされた青いカップの画像を作り、その画像を使って湯気と窓の影を映す6秒ずつの動画をSeedance 2.6で作る。","雨の夜の最終バス。窓越しに再会する旧友二人の横型18秒のドラマ。人物の設定画を作り、6秒ずつ3カットに分ける。","人物の参考画像を1枚アップロードします。顔と服装を保ち、白背景で正面、横、背面の設定画を別々に作る。"],
  model:"構成モデル",plan:"構成を作る",replan:"構成を修正",loading:"モデルを読込中…",busy:"カットと接続を構成中…",retry:"再読込",
  saving:"作成中…",save:"作成してキャンバスを開く",reset:"下書きを破棄",name:"ワークフロー名",image:"画像",video:"動画",source:"素材",upload:"キャンバスで参考画像を選択",from:"参照",step:"手順",
  unplanned:"変更を反映するか、変更欄を空にしてください。",cost:"構成1回につき最大{n}ポイント",byok:"構成のテキスト料金はSIRAYAの従量制です",note:"作成時に画像・動画の生成は行いません。",spent:"今回の構成は{n}ポイント",pending:"テキスト料金を確認中",
  none:"対応モデルがありません。アカウントとモデル権限をご確認ください。",invalid:"構成を読み取れません。指示を短くしてください。再作成には料金がかかります。",unsupported:"参考画像、静止画、動画の構成に対応します。動画の編集や結合は別途行ってください。",
  mismatch:"対応モデルがありません。秒数またはモデルを変更してください。",secret:"APIキーなどの機密情報を削除してください。",tooLong:"指示やカット数を減らしてください。",failed:"構成が完了していません。テキスト履歴と料金をご確認ください。",saveError:"保存を確認できません。一覧をご確認ください。",balance:"ポイントが不足しています。",stale:"料金が変わりました。再読込してください。",edit:"プロンプトを編集",request:"リクエストID",
};
export const agentCopy:Record<Locale,Copy>={"zh-Hant":zh,"zh-Hans":simplifyChinese(zh),en,ja};
