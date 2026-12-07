import type { Locale } from "./locale";
import { simplifyChinese } from "./simplifyChinese";

const zh = {
  blocked: "請移除提示詞中的金鑰或調整不支援的內容後再送出。", nav: "Sand AI 批次影片", label: "Sand AI API Key", save: "儲存金鑰", forget: "移除此裝置的金鑰",
  saved: "金鑰已加密儲存在此瀏覽器，效期 30 天。", docs: "Sand AI 批次文件", keyLink: "取得 Sand AI 金鑰",
  prompts: "鏡頭描述，每行一支影片", example: "晨光下，一艘渡船緩緩靠岸。", spec: "MAGI-2 · 5 秒 · 16:9 · 1080p",
  terms: "每批最多 50 支，由你的 Sand AI 帳號按派送項目計費。處理期限 72 小時。", submit: "送出付費批次",
  invalid: "請填 1–50 行，每行最多 15,000 字，全文最多 60,000 位元組。", keyError: "請檢查或更換 Sand AI 金鑰。",
  denied: "請確認你的 Sand AI 組織已開通 Batch API 權限。", failed: "請求未完成", retry: "請保留相同內容再試，系統會沿用這次提交編號。",
  id: "批次編號", find: "查詢批次", end: "已結束", run: "處理中", paused: "餘額不足，已暫停", expired: "批次已到期",
  success: "成功", fail: "失敗", pending: "等候中", results: "下載結果清單", video: "開啟影片", recent: "這部裝置的最近批次",
  check: "檢查結果", empty: "目前還沒有已完成的項目。", large: "請下載清單查看完整結果。", unknown: "尚未確認",
};
const en: typeof zh = {
  blocked: "Remove credentials or unsupported content from the prompts and try again.", nav: "Sand AI video batches", label: "Sand AI API key", save: "Save key", forget: "Remove key from this device",
  saved: "Key saved encrypted in this browser for 30 days.", docs: "Sand AI batch documentation", keyLink: "Get a Sand AI key",
  prompts: "Shot descriptions, one video per line", example: "A ferry glides into the harbor at dawn.", spec: "MAGI-2 · 5 sec · 16:9 · 1080p",
  terms: "Up to 50 clips per batch. Sand AI bills your account per dispatched item. Processing window: 72 hours.", submit: "Submit paid batch",
  invalid: "Enter 1–50 lines, up to 15,000 characters per line and 60,000 bytes total.", keyError: "Check or replace your Sand AI key.",
  denied: "Check that your Sand AI organization has Batch API access.", failed: "Request incomplete", retry: "Retry with the same text to reuse this submission ID.",
  id: "Batch ID", find: "Look up batch", end: "Finished", run: "Processing", paused: "Paused for insufficient credits", expired: "Batch expired",
  success: "Succeeded", fail: "Failed", pending: "Pending", results: "Download results", video: "Open video", recent: "Recent batches on this device",
  check: "View results", empty: "No items have settled yet.", large: "Download the manifest for the full results.", unknown: "Unconfirmed",
};
const ja: typeof zh = {
  blocked: "プロンプトのキーや未対応の内容を取り除いてください。", nav: "Sand AI 動画バッチ", label: "Sand AI API キー", save: "キーを保存", forget: "この端末からキーを削除",
  saved: "キーはこのブラウザに暗号化して30日間保存されます。", docs: "Sand AI バッチの仕様", keyLink: "Sand AI キーを取得",
  prompts: "ショットの説明（1行につき動画1本）", example: "朝日を浴びながら、渡し船がゆっくりと岸に近づく。", spec: "MAGI-2 · 5秒 · 16:9 · 1080p",
  terms: "1バッチにつき最大50本。処理に送られた項目ごとにSand AIが課金します。処理期限は72時間です。", submit: "有料バッチを送信",
  invalid: "1〜50行、1行15,000文字以内、合計60,000バイト以内で入力してください。", keyError: "Sand AI キーを確認してください。",
  denied: "Sand AI 組織の Batch API 利用権限を確認してください。", failed: "リクエスト未完了", retry: "同じ内容で再試行すると同じ送信IDが使用されます。",
  id: "バッチID", find: "バッチを照会", end: "完了", run: "処理中", paused: "残高不足で一時停止", expired: "期限切れ",
  success: "成功", fail: "失敗", pending: "待機中", results: "結果一覧を保存", video: "動画を開く", recent: "この端末の最近のバッチ",
  check: "結果を見る", empty: "完了した項目はまだありません。", large: "全結果を確認するには一覧を保存してください。", unknown: "未確認",
};
const copy = { "zh-Hant": zh, "zh-Hans": simplifyChinese(zh), en, ja };
export const sandBatchCopy = (locale: Locale) => copy[locale];
