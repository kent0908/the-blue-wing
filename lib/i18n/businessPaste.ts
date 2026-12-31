import type {Locale} from "./locale";
import {simplifyChinese} from "./simplifyChinese";
const zh={
 seedance:"Ctrl / ⌘ + V 或拖入圖片。透明區轉白底，並登錄到 SIRAYA 資產庫。",registered:"已登錄 SIRAYA 並加入參考圖",register:"上傳並登錄 SIRAYA 中",pending:"尚未確認登錄，請至素材庫查詢狀態，無需重貼。",failed:"SIRAYA 登錄失敗，未加入參考圖。請至素材庫查看原因。",
 paste:"貼上圖片",hint:"Ctrl / ⌘ + V 或拖入有權使用的圖片。透明區轉白底，上傳至私人素材庫。",upload:"正在上傳",done:"已加入參考圖",bad:"無法讀取，請貼上靜態圖片，單張不超過 60 MB。",error:"上傳未完成，請檢查連線及商務素材庫。",limit:"超出可加入的參考圖數量。",denied:"無法讀取剪貼簿，請用 Ctrl / ⌘ + V 或選擇圖片。",pick:"選圖",watch:"影片總覽",empty:"尚無影片",close:"關閉",next:"下一段",prev:"上一段",shot:"鏡頭",jump:"回到節點",stored:"已上傳至素材庫，請重新選取。"
};
const en:typeof zh={
 seedance:"Ctrl / ⌘ + V or drop images. Transparency becomes white. Images are registered in SIRAYA assets.",registered:"Registered in SIRAYA and added",register:"Uploading and registering with SIRAYA",pending:"Registration unconfirmed. Check assets before pasting again.",failed:"SIRAYA registration failed. No reference added. Check assets for details.",
 paste:"Paste image",hint:"Ctrl / ⌘ + V or drop images you have rights to. Transparency becomes white. Copies go to private assets.",upload:"Uploading",done:"Reference added",bad:"Choose a still image up to 60 MB.",error:"Upload incomplete. Check your connection and private assets.",limit:"Reference limit exceeded.",denied:"Clipboard unavailable. Use Ctrl / ⌘ + V or choose a file.",pick:"Choose",watch:"Video overview",empty:"No video yet",close:"Close",next:"Next",prev:"Previous",shot:"Shot",jump:"Go to node",stored:"Uploaded to private assets. Select it again."
};
const ja:typeof zh={
 seedance:"Ctrl / ⌘ + V またはドロップ。透明部分を白にして SIRAYA 素材に登録します。",registered:"SIRAYA に登録し参照画像に追加しました",register:"SIRAYA にアップロード・登録中",pending:"登録未確認です。再度貼り付けず、素材で確認してください。",failed:"SIRAYA 登録失敗のため参照画像を追加できません。素材で詳細を確認してください。",
 paste:"画像を貼り付け",hint:"使用権のある画像を Ctrl / ⌘ + V またはドロップ。透明部分を白にして非公開素材に保存します。",upload:"アップロード中",done:"参照画像を追加しました",bad:"60 MB 以下の静止画を選択してください。",error:"接続と素材ライブラリを確認してください。",limit:"参照画像の上限を超えています。",denied:"Ctrl / ⌘ + V またはファイル選択をお試しください。",pick:"画像選択",watch:"動画一覧",empty:"動画はまだありません",close:"閉じる",next:"次へ",prev:"前へ",shot:"カット",jump:"ノードに移動",stored:"素材に保存しました。再選択してください。"
};
export const pasteLabels:Record<Locale,typeof zh>={"zh-Hant":zh,"zh-Hans":simplifyChinese(zh),ja,en};
