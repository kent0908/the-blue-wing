import type {Locale} from "./locale";
import {simplifyChinese} from "./simplifyChinese";
const zh={
 language:"語音語言",file:"選擇影片或音檔",shared:"共享資產庫",share:"分享原檔",mine:"我的商務帳號 ID",to:"對方商務帳號 ID",sent:"已分享",received:"收到",revoke:"撤銷",refresh:"同步",cancel:"取消",get:"下載原檔",none:"目前沒有共享資產",confirm:"對方可以預覽及下載原檔。撤銷後無法收回已下載的副本。",error:"同步失敗，請確認網路、帳號和素材權限後再試。",nodes:"應用節點",speech:"自動辨識語音",hint:"在裝置上辨識，首次需下載語音模型。最長 10 分鐘，限 100 MB。",working:"正在載入模型並辨識語音…",fail:"未能辨識。請確認網路、片長及音軌，或改用含語音的本機檔案。"
};
const en:typeof zh={
 language:"Spoken language",file:"Choose video or audio",shared:"Shared assets",share:"Share original",mine:"My business account ID",to:"Recipient business account ID",sent:"Sent",received:"Received",revoke:"Revoke",refresh:"Sync",cancel:"Cancel",get:"Download original",none:"No shared assets",confirm:"The recipient may view and download the original. Revocation cannot recall downloaded copies.",error:"Sync failed. Check your connection, account and media permissions.",nodes:"App nodes",speech:"Transcribe audio",hint:"On-device recognition downloads a model on first use. Up to 10 minutes and 100 MB.",working:"Loading model and transcribing…",fail:"Check your connection, duration and audio track, or choose a local file with speech."
};
const ja:typeof zh={
 language:"音声の言語",file:"動画または音声を選択",shared:"共有素材",share:"原本を共有",mine:"自分のビジネスアカウント ID",to:"相手のビジネスアカウント ID",sent:"共有中",received:"受信",revoke:"共有を解除",refresh:"同期",cancel:"キャンセル",get:"原本を保存",none:"共有素材はありません",confirm:"相手は原本を閲覧、保存できます。共有を解除しても保存済みのコピーは回収できません。",error:"同期に失敗しました。接続とアカウント、素材の権限を確認してください。",nodes:"アプリノード",speech:"自動文字起こし",hint:"端末内で認識します。初回はモデルをダウンロードします。最大10分、100 MB。",working:"モデルの読み込みと文字起こし中…",fail:"接続、長さ、音声トラックを確認するか、音声付きのローカルファイルを選んでください。"
};
export const extras:Record<Locale,typeof zh>={"zh-Hant":zh,"zh-Hans":simplifyChinese(zh),en,ja};
