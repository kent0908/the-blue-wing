import type { Locale } from "./locale";
import { simplifyChinese } from "./simplifyChinese";

const zh = {
  captions:"字幕工作台", localOnly:"在本機對時、預覽和匯出 SRT。離開前請下載。",videoFile:"選擇本機影片",read:"匯入 SRT",write:"下載 SRT",cue:"新增字幕",line:"字幕",inTime:"起始秒",outTime:"結束秒",jump:"跳至這句",badTime:"請檢查字幕、時間順序與影片長度。",invalidFile:"無法讀取檔案。請檢查影片格式或 SRT 內容。",replace:"取代現有字幕",
  hall:"應用大廳", apps:"製作應用", skills:"技能倉庫", mine:"我的收藏", recent:"最近使用", save:"收藏", unsave:"取消收藏",
  image:"圖片",video:"影片",text:"文字", all:"全部", tools:"工具", start:"立即使用", inspect:"查看需求", empty:"沒有符合的項目", reset:"清除篩選", local:"收藏隨帳號同步，最近使用保留在此裝置", unavailable:"瀏覽器無法記住收藏",
  needed:"需要的素材", output:"產出", original:"原圖", cast:"角色原圖", product:"商品原圖", story:"故事或劇本", scene:"場景描述", first:"起始畫面", optional:"選填", select:"選擇或上傳圖片", change:"更換", remove:"移除", add:"加入我的技能", added:"已加入",
  detail:"補充描述", prompt:"調整提示詞", hint:"地點、時間、動作，或想保留的細節", input:"輸入故事、對白或商品重點", previous:"沿用目前提示詞", next:"檢查費用與設定", results:"作品與紀錄", direct:"用於應用",
  noModel:"沒有支援這項輸入的模型。", required:"請補齊必填內容", back:"返回應用", preview:"畫面參考", use:"帶入應用",
  find:"搜尋劇本、場景或類別", findCast:"搜尋角色名", bookmark:"常用角色", pin:"設為常用", unpin:"取消常用", reselect:"重新選擇",
  format:"圖片尺寸", pick:"選用", firstLast:"首尾幀轉場", end:"結束畫面", transition:"從首幀出發，保持主體比例，鏡頭平穩移動，讓動作自然接到尾幀。中間不切鏡。", same:"請選兩張不同的圖片", open:"直接開啟", titles:["單張商品主圖","正面、側面、背面","3 × 3 故事板","商品動態展示","同場雙人對話","動作與場景揭示","逐鏡拍攝清單","15 秒廣告腳本","鏡頭間的連戲建議"],
};
type Labels=typeof zh;
const en:Labels={
  captions:"Subtitle editor",localOnly:"Time and preview captions locally. Download the SRT before leaving.",videoFile:"Choose local video",read:"Import SRT",write:"Download SRT",cue:"Add caption",line:"Caption",inTime:"Start (s)",outTime:"End (s)",jump:"Jump to cue",badTime:"Check captions, timing and video duration.",invalidFile:"Check video format or SRT contents.",replace:"Replace current captions",
  hall:"App library", apps:"Production apps",skills:"Skill library",mine:"Saved",recent:"Recently used",save:"Save",unsave:"Unsave",
  image:"Images",video:"Video",text:"Text",all:"All",tools:"Tools",start:"Use now",inspect:"View requirements",empty:"No matches",reset:"Clear filters",local:"Favorites sync across devices. Recent activity stays here.",unavailable:"Browser storage unavailable",
  needed:"Input",output:"Output",original:"Original",cast:"Cast photo",product:"Product photo",story:"Story or script",scene:"Scene description",first:"Opening frame",optional:"optional",select:"Upload or choose image",change:"Replace",remove:"Remove",add:"Add to my skills",added:"Added",
  detail:"Extra direction",prompt:"Edit prompt",hint:"Setting, action or details to keep",input:"Enter a story, dialogue or product details",previous:"Use current prompt",next:"Review cost and settings",results:"Work and history",direct:"Use in app",
  noModel:"No compatible model available.",required:"Complete required fields",back:"Back to apps",preview:"Visual reference",use:"Use in app",
  find:"Search scripts, scenes and genres",findCast:"Search cast",bookmark:"Pinned cast",pin:"Pin",unpin:"Unpin",reselect:"Choose again",
  format:"Image size",pick:"Select",firstLast:"Frame transition",end:"Closing frame",transition:"Start on the opening frame. Keep the subject in proportion and move the camera smoothly to the closing frame in one continuous shot.",same:"Choose two different images",open:"Open",titles:["Product still","Front, side and back","3 × 3 storyboard","Product in motion","Two-person dialogue","Action and reveal","Shot list","15-second commercial","Continuity notes"],
};
const ja:Labels={
  captions:"字幕編集",localOnly:"端末上で同期とプレビューを行います。終了前にSRTを保存してください。",videoFile:"動画を選択",read:"SRTを読み込む",write:"SRTを保存",cue:"字幕を追加",line:"字幕",inTime:"開始秒",outTime:"終了秒",jump:"この字幕へ",badTime:"字幕、時間の順序、動画の長さを確認してください。",invalidFile:"動画形式またはSRTの内容をご確認ください。",replace:"字幕を置き換える",
  hall:"アプリ一覧",apps:"制作アプリ",skills:"スキル一覧",mine:"お気に入り",recent:"最近使用",save:"保存",unsave:"保存を解除",
  image:"画像",video:"動画",text:"文章",all:"すべて",tools:"ツール",start:"今すぐ使う",inspect:"必要な素材を見る",empty:"該当する項目はありません",reset:"絞り込みを解除",local:"お気に入りは端末間で同期し、履歴は端末内に保存します",unavailable:"ブラウザに保存できません",
  needed:"必要な素材",output:"出力",original:"原画",cast:"人物の原画",product:"商品画像",story:"物語・脚本",scene:"場面の説明",first:"開始フレーム",optional:"任意",select:"画像を選択・アップロード",change:"変更",remove:"外す",add:"マイスキルに追加",added:"追加済み",
  detail:"追加の指示",prompt:"プロンプトを編集",hint:"場所、時間、動き、残したい特徴など",input:"物語、台詞、商品の特徴など",previous:"現在のプロンプトを使う",next:"料金と設定を確認",results:"作品と履歴",direct:"アプリで使う",
  noModel:"対応モデルがありません。",required:"必須項目を入力してください",back:"アプリに戻る",preview:"イメージ",use:"アプリで使う",
  find:"脚本・場面・ジャンルを検索",findCast:"役名を検索",bookmark:"固定した人物",pin:"固定",unpin:"固定解除",reselect:"選び直す",
  format:"画像サイズ",pick:"選択",firstLast:"開始と終了のつなぎ",end:"終了フレーム",transition:"最初のフレームから被写体の比率を保ち、滑らかなカメラ移動で最後のフレームに自然につなぐ。ワンカット。",same:"別々の画像を選んでください",open:"開く",titles:["商品写真","正面・横・背面","3 × 3 絵コンテ","商品紹介動画","二人の会話","アクションと背景","カット一覧","15秒のCM脚本","カットの連続性チェック"],
};
export const appCopy:Record<Locale,Labels>={"zh-Hant":zh,"zh-Hans":simplifyChinese(zh),en,ja};
