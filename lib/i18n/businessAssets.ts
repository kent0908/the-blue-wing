import type { Locale } from "./locale";
import { simplifyChinese } from "./simplifyChinese";

const zh = {
  checkAudio: "檢查音訊中…",
  recoverAudio: "恢復上傳",
  retryAudio: "重新上傳",
  resumeNote: "恢復時會驗證原檔並登錄到 SIRAYA。",
  resumePrivate: "恢復時會驗證原檔並存入商務素材庫。",
  audioPending: "上傳尚未確認",
  audioFormat: "無法辨識音訊或檔案損壞。請匯出為 MP3 或 WAV 後重新上傳。",
  audioIncomplete: "音檔不完整或格式資訊不符，請重新上傳。",
  audioMissing: "找不到原音檔，請重新上傳。",
  audioUnavailable: "暫時無法讀取原音檔，請稍後點「恢復上傳」。",
  audioInterrupted: "傳輸中斷，請先恢復上傳。若找不到原檔，請重新上傳。",
  audioNew: "請選擇音檔並確認上傳。舊紀錄會保留。",
  loadFailed: "素材服務讀取失敗，請重新整理後再試。",
  requestLimited: "操作太頻繁，請稍候再重新整理素材。",
  sessionExpired: "登入已過期，請重新登入後再試。",
  temporarilyUnavailable: "素材服務暫時無法使用，請稍後重新整理。",
  expiredStatus: "已過期，請重新選擇檔案",
  featureInactive: "此 SIRAYA 帳號尚未開通素材 API，請聯絡 SIRAYA 開通。",
  keyRejected: "SIRAYA 不接受目前的 API 金鑰，請確認金鑰有效且屬於已開通素材功能的帳號。",
  permissionDenied: "目前金鑰沒有素材登錄權限。請確認使用已開通素材功能的 Root Account 金鑰。",
  providerInvalid: "SIRAYA 判定登錄資料或檔案不符合要求，原檔仍保留。",
  rateLimited: "SIRAYA 暫時限制素材請求頻率，請稍後再試，避免連續上傳。",
  providerAuth: "SIRAYA 的上游素材服務授權失敗，請聯絡 SIRAYA 查詢。",
  originalImageFormats: "支援 JPEG、PNG 與 WebP。",
  viewImage: "預覽 {name}", playPreview: "播放 {name}", closePreview: "關閉預覽", previewUnavailable: "暫時無法預覽",
  wanAudioInvalid: "參照音訊須為 MP3／WAV，每段 1–15 秒。",
  title: "素材庫", upload: "上傳素材", choose: "選擇檔案", replaceFiles: "換一批", queued: "待上傳",
  uploadSelected: "上傳 {n} 個檔案", uploading: "上傳中…", registering: "登錄中…", uploadHelp: "格式與上傳須知",
  limits: "一次最多 6 個：圖片小於 30 MB、影片 50 MB、音訊 15 MB。",
  imageLimits: "一次最多 6 張，每張小於 30 MB。",
  formats: "圖片 PNG／JPEG／WebP／GIF；影片 MP4／MOV；音訊 MP3／WAV。",
  converting: "正在把 GIF 轉成 MP4…", wanFormats: "支援圖片、MP4／MOV 及 MP3／WAV。動態 GIF 會轉成 MP4。影片每段最多 50 MB，音訊最多 15 MB。", wanOriginalRequired: "請上傳影片或圖片原檔再選取。", wanVideoInvalid: "影片須為 MP4／MOV，每段 1–15 秒、至少 16 fps、各邊 240–4,096 px，長寬比不超過 8:1。", wanGifUnsupported: "這個瀏覽器無法轉換 GIF。可改用支援 H.264 編碼的瀏覽器，或上傳 MP4。",
  imageFormats: "支援 PNG、JPEG、WebP、GIF。",
  noGeneration: "素材私密保存。上傳不會送出生成，儲存費用以供應商帳單為準。",
  consent: "我有權使用這些素材及其中的人物肖像。",
  all: "全部", image: "圖片", video: "影片", audio: "音訊", source: "素材類型",
  status: "素材狀態", allStatus: "所有狀態", active: "可使用", processing: "處理中", failed: "登錄未完成", created: "等待上傳", unknown: "待確認",
  search: "搜尋素材名稱", searchButton: "搜尋", refresh: "重新整理", refreshOne: "更新狀態", loading: "讀取中…", more: "載入更多",
  empty: "還沒有素材", noResults: "找不到符合條件的素材", count: "顯示 {count} 個素材", select: "選取", selected: "已選取",
  readyOnly: "登錄完成後才能作為影片參照。", nativeRequired: "請上傳原圖後再選取。", pendingTitle: "待確認的上傳", recover: "查詢狀態",
  uncertain: "上傳結果待確認。請先查詢下方紀錄。", privateReady: "原檔已保存",
  storageOnly: "原檔可用於支援此格式的模型。Seedance 影片參照需另行登錄。",
  providerNotice: "素材登錄須使用已開通素材功能的 SIRAYA Root Account 金鑰。影片參照以 SIRAYA 審核結果為準。",
  keyNeeded: "請先連接 SIRAYA 金鑰。", keyLink: "連接金鑰", storageUnavailable: "原檔儲存服務目前無法使用，請聯絡管理員。",
  serviceUnavailable: "暫時無法讀取 SIRAYA 素材，請稍後重新整理。",
  invalidFile: "檔案不符合格式或大小限制。", tooLarge: "檔案超過大小上限。", tooMany: "一次最多上傳 6 個檔案。",
  changed: "金鑰或權限已變更，請重新整理。", error: "操作未完成，請重試。", limit: "待處理上傳已達上限，請先查詢既有紀錄。",
  expired: "上傳授權已過期，請重新選擇檔案。", missing: "找不到完整原檔，請確認上傳是否完成。", rejected: "SIRAYA 未接受登錄，請確認權限與檔案規格。",
  removeFile: "移除檔案", native: "商務原檔", provider: "SIRAYA 素材", capacity: "已達參照上限",
  uploadFinished: "原檔已上傳。可在素材列表查看狀態。", progress: "上傳進度", original: "使用原圖",
  deleteUpload: "刪除上傳紀錄", deleteOriginal: "刪除原檔", deleteProvider: "刪除 SIRAYA 素材",
  deleteUploadHelp: "工作室會刪除這筆紀錄和已收到的原檔。若 SIRAYA 已收到副本，副本仍會保留。",
  deleteOriginalHelp: "原檔將永久刪除，使用它的草稿須重新選取素材。SIRAYA 副本會保留。",
  deleteProviderHelp: "這會從你的 SIRAYA 帳號永久刪除素材。使用它的草稿須重新選取素材；商務原檔會保留。",
  cancelDelete: "取消", confirmDelete: "確認刪除", deleting: "刪除中…", deleted: "已刪除。",
  deleteBusy: "上傳仍在處理，請更新狀態後再試。", deleteMissing: "找不到素材，請重新整理列表。", deleteFailed: "無法確認刪除結果，請重新整理列表後再試。",
};
export type BusinessAssetsCopy = { [K in keyof typeof zh]: string };
const en: BusinessAssetsCopy = {
  checkAudio: "Checking audio…",
  recoverAudio: "Resume upload",
  retryAudio: "Upload again",
  resumeNote: "Resuming verifies the stored file and registers it with SIRAYA.",
  resumePrivate: "Resuming verifies the stored file for your studio library.",
  audioPending: "Upload unconfirmed",
  audioFormat: "Unreadable audio. Export as MP3 or WAV and upload again.",
  audioIncomplete: "Audio is incomplete or its file details do not match. Upload again.",
  audioMissing: "No stored audio found. Upload again.",
  audioUnavailable: "Cannot read the stored audio right now. Try Resume upload later.",
  audioInterrupted: "Transfer interrupted. Resume first, then upload again if the file is missing.",
  audioNew: "Choose an audio file and confirm. The old record will be kept.",
  loadFailed: "Could not load the asset service. Refresh and try again.",
  requestLimited: "Too many requests. Wait before refreshing the assets.",
  sessionExpired: "Your session expired. Sign in again.",
  temporarilyUnavailable: "The asset service is temporarily unavailable. Refresh later.",
  expiredStatus: "Expired — select the file again",
  featureInactive: "The asset API is not enabled for this SIRAYA account. Contact SIRAYA to enable it.",
  keyRejected: "SIRAYA rejected the API key. Check that it is valid and belongs to an account with asset access.",
  permissionDenied: "This key has no asset registration permission. Use a Root Account key with asset access enabled.",
  providerInvalid: "SIRAYA rejected the registration data or file format. Your original is still saved.",
  rateLimited: "SIRAYA is rate limiting asset requests. Wait before trying again.",
  providerAuth: "SIRAYA's upstream asset service failed authentication. Contact SIRAYA for assistance.",
  originalImageFormats: "JPEG, PNG, and WebP are supported.",
  viewImage: "Preview {name}", playPreview: "Play {name}", closePreview: "Close preview", previewUnavailable: "Preview unavailable",
  wanAudioInvalid: "Use an MP3 or WAV audio reference of 1–15 seconds.",
  title: "Asset library", upload: "Upload assets", choose: "Choose files", replaceFiles: "Replace files", queued: "Files to upload",
  uploadSelected: "Upload {n} selected", uploading: "Uploading…", registering: "Registering…", uploadHelp: "Formats and upload details",
  limits: "Up to 6 files: images under 30 MB, video up to 50 MB, audio up to 15 MB.",
  imageLimits: "Up to 6 images, under 30 MB each.",
  formats: "Images: PNG, JPEG, WebP, GIF. Video: MP4, MOV. Audio: MP3, WAV.",
  converting: "Converting GIF to MP4…", wanFormats: "Upload images, MP4/MOV or MP3/WAV. Animated GIFs convert to MP4. Each video can be up to 50 MB and each audio file up to 15 MB.", wanOriginalRequired: "Upload the original file to select it.", wanVideoInvalid: "Use a 1–15 second MP4 or MOV at 16 fps or higher, 240–4,096 px per side, and at most an 8:1 aspect ratio.", wanGifUnsupported: "This browser cannot convert GIF. Use a browser with H.264 encoding or upload MP4.",
  imageFormats: "PNG, JPEG, WebP or GIF.",
  noGeneration: "Assets are stored privately. Uploads do not start generation. Storage fees follow your provider invoice.",
  consent: "I have permission to use these files and any depicted likenesses.",
  all: "All", image: "Images", video: "Video", audio: "Audio", source: "Asset type",
  status: "Asset status", allStatus: "All statuses", active: "Ready", processing: "Processing", failed: "Registration incomplete", created: "Awaiting upload", unknown: "Unconfirmed",
  search: "Search assets by name", searchButton: "Search", refresh: "Refresh", refreshOne: "Refresh status", loading: "Loading…", more: "Load more",
  empty: "No assets yet", noResults: "No matching assets", count: "{count} assets shown", select: "Select", selected: "Selected",
  readyOnly: "Registration must finish before use as a video reference.", nativeRequired: "Upload the original image to select it.", pendingTitle: "Unconfirmed uploads", recover: "Check status",
  uncertain: "Upload unconfirmed. Check its record below first.", privateReady: "Original saved",
  storageOnly: "The original is ready for compatible models. Seedance video references require registration.",
  providerNotice: "Registration requires a SIRAYA Root Account key with asset access. SIRAYA reviews assets for video references.",
  keyNeeded: "Connect your SIRAYA key first.", keyLink: "Connect key", storageUnavailable: "Original file storage is unavailable. Contact an administrator.",
  serviceUnavailable: "Could not load SIRAYA assets. Refresh and try again later.",
  invalidFile: "The file does not meet format or size limits.", tooLarge: "The file exceeds its size limit.", tooMany: "Upload up to 6 files at once.",
  changed: "Your key or access changed. Refresh the studio.", error: "Could not complete this action. Try again.", limit: "Upload limit reached. Check pending records first.",
  expired: "Upload authorization expired. Select the file again.", missing: "Original file not found. Check that uploading has finished.", rejected: "SIRAYA declined registration. Check your access and file specs.",
  removeFile: "Remove file", native: "Business original", provider: "SIRAYA asset", capacity: "Reference limit reached",
  uploadFinished: "Original uploaded. Check its status in the library.", progress: "Upload progress", original: "Use original",
  deleteUpload: "Delete upload", deleteOriginal: "Delete original", deleteProvider: "Delete SIRAYA asset",
  deleteUploadHelp: "This removes the upload record and any original received by the studio. Any copy already received by SIRAYA stays in your account.",
  deleteOriginalHelp: "This permanently deletes the original. Drafts that use it need a new reference. Any SIRAYA copy stays in your account.",
  deleteProviderHelp: "This permanently removes the asset from your SIRAYA account. Drafts that use it need a new reference. The studio keeps any original.",
  cancelDelete: "Cancel", confirmDelete: "Confirm deletion", deleting: "Deleting…", deleted: "Deleted.",
  deleteBusy: "The upload is still processing. Refresh its status and try again.", deleteMissing: "Asset not found. Refresh the library.", deleteFailed: "Could not confirm deletion. Refresh the library and try again.",
};
const ja: BusinessAssetsCopy = {
  checkAudio: "音声を確認中…",
  recoverAudio: "アップロードを再開",
  retryAudio: "再アップロード",
  resumeNote: "保存した音声を検証して SIRAYA に登録します。",
  resumePrivate: "保存した音声を検証して素材ライブラリに追加します。",
  audioPending: "アップロード未確認",
  audioFormat: "音声を読み取れません。MP3 または WAV で書き出して再アップロードしてください。",
  audioIncomplete: "音声が不完全か、形式が一致しません。再アップロードしてください。",
  audioMissing: "元の音声がありません。再アップロードしてください。",
  audioUnavailable: "音声を一時的に読み取れません。後でもう一度再開してください。",
  audioInterrupted: "転送が中断されました。まず再開し、音声がない場合は再アップロードしてください。",
  audioNew: "音声を選び、アップロードを確認してください。元の記録は残ります。",
  loadFailed: "素材サービスを読み込めません。更新して再試行してください。",
  requestLimited: "リクエストが多すぎます。しばらく待ってから更新してください。",
  sessionExpired: "ログインの有効期限が切れました。再度ログインしてください。",
  temporarilyUnavailable: "素材サービスを一時的に利用できません。しばらくしてから更新してください。",
  expiredStatus: "有効期限切れです。ファイルを選び直してください",
  featureInactive: "この SIRAYA アカウントでは素材 API が未開通です。SIRAYA に開通をご依頼ください。",
  keyRejected: "SIRAYA が API キーを拒否しました。キーの有効性と素材機能の権限をご確認ください。",
  permissionDenied: "このキーには素材登録権限がありません。素材機能が有効な Root Account のキーをご確認ください。",
  providerInvalid: "SIRAYA が登録データまたはファイル形式を受け付けませんでした。元ファイルは保存されています。",
  rateLimited: "SIRAYA が素材リクエストを制限しています。しばらく待ってからお試しください。",
  providerAuth: "SIRAYA の上流素材サービスで認証エラーが発生しました。SIRAYA にお問い合わせください。",
  originalImageFormats: "JPEG、PNG、WebP に対応しています。",
  viewImage: "{name} をプレビュー", playPreview: "{name} を再生", closePreview: "プレビューを閉じる", previewUnavailable: "プレビューできません",
  wanAudioInvalid: "音声参照は1〜15秒の MP3／WAV を使用してください。",
  title: "素材ライブラリ", upload: "素材をアップロード", choose: "ファイルを選択", replaceFiles: "ファイルを選び直す", queued: "アップロード待ち",
  uploadSelected: "{n}件をアップロード", uploading: "アップロード中…", registering: "登録中…", uploadHelp: "形式とアップロードの詳細",
  limits: "最大6件。画像は30 MB未満、映像は50 MB、音声は15 MBまで。",
  imageLimits: "画像は最大6枚、1枚あたり30 MB未満。",
  formats: "画像：PNG・JPEG・WebP・GIF。映像：MP4・MOV。音声：MP3・WAV。",
  converting: "GIF を MP4 に変換中…", wanFormats: "画像、MP4／MOV、MP3／WAV に対応。アニメーション GIF は MP4 に変換します。動画は1本50 MB、音声は15 MBまでです。", wanOriginalRequired: "元のファイルをアップロードして選択してください。", wanVideoInvalid: "1〜15秒の MP4／MOV、16 fps 以上、各辺240〜4,096 px、縦横比は最大8:1です。", wanGifUnsupported: "このブラウザーは GIF を変換できません。H.264 対応ブラウザーか MP4 をご利用ください。",
  imageFormats: "PNG・JPEG・WebP・GIFに対応。",
  noGeneration: "素材は非公開です。アップロードで生成は開始されません。保存料金は提供元の請求書をご確認ください。",
  consent: "素材と写っている人物の肖像を使う権利があります。",
  all: "すべて", image: "画像", video: "映像", audio: "音声", source: "素材の種類",
  status: "素材の状態", allStatus: "すべての状態", active: "利用可能", processing: "処理中", failed: "登録未完了", created: "アップロード待ち", unknown: "未確認",
  search: "素材名で検索", searchButton: "検索", refresh: "更新", refreshOne: "状態を更新", loading: "読み込み中…", more: "さらに表示",
  empty: "素材はまだありません", noResults: "条件に合う素材がありません", count: "{count}件を表示", select: "選択", selected: "選択済み",
  readyOnly: "映像の参照に使うには登録完了が必要です。", nativeRequired: "元画像をアップロードしてから選択してください。", pendingTitle: "確認待ちのアップロード", recover: "状態を確認",
  uncertain: "結果を確認できません。下の記録を先に確認してください。", privateReady: "原本を保存済み",
  storageOnly: "対応モデルで元ファイルを使用できます。Seedance の映像参照には登録が必要です。",
  providerNotice: "登録には素材機能が有効な SIRAYA Root Account のキーが必要です。映像参照用の素材は SIRAYA が審査します。",
  keyNeeded: "先に SIRAYA キーを接続してください。", keyLink: "キーを接続", storageUnavailable: "元ファイルの保存サービスを利用できません。管理者にお問い合わせください。",
  serviceUnavailable: "SIRAYA 素材を一時的に読み込めません。しばらくしてから更新してください。",
  invalidFile: "ファイル形式か容量が対応条件を満たしていません。", tooLarge: "ファイルが容量上限を超えています。", tooMany: "一度に最大6件までアップロードできます。",
  changed: "キーまたは権限が変わりました。画面を更新してください。", error: "操作を完了できませんでした。再試行してください。", limit: "処理待ちの上限に達しました。既存の記録を確認してください。",
  expired: "アップロード権限が失効しました。ファイルを再選択してください。", missing: "原本が見つかりません。アップロードが完了したかご確認ください。", rejected: "SIRAYA が登録を受け付けませんでした。権限とファイル仕様をご確認ください。",
  removeFile: "ファイルを外す", native: "ビジネス原本", provider: "SIRAYA 素材", capacity: "参照素材が上限に達しました",
  uploadFinished: "原本をアップロードしました。素材一覧で状態を確認できます。", progress: "アップロードの進捗", original: "元画像を使う",
  deleteUpload: "アップロード記録を削除", deleteOriginal: "元ファイルを削除", deleteProvider: "SIRAYA 素材を削除",
  deleteUploadHelp: "記録と、スタジオが受け取った元ファイルを削除します。SIRAYA に送信済みのコピーは残ります。",
  deleteOriginalHelp: "元ファイルを完全に削除します。この素材を使う下書きでは参照を選び直してください。SIRAYA 側のコピーは残ります。",
  deleteProviderHelp: "SIRAYA アカウントから素材を完全に削除します。この素材を使う下書きでは参照を選び直してください。スタジオ内の元ファイルは残ります。",
  cancelDelete: "キャンセル", confirmDelete: "削除する", deleting: "削除中…", deleted: "削除しました。",
  deleteBusy: "アップロード処理中です。状態を更新してから再試行してください。", deleteMissing: "素材が見つかりません。一覧を更新してください。", deleteFailed: "削除を確認できませんでした。一覧を更新してから再試行してください。",
};
const COPY: Record<Locale, BusinessAssetsCopy> = { "zh-Hant": zh, "zh-Hans": simplifyChinese(zh), en, ja };
export function businessAssetsCopy(locale: Locale): BusinessAssetsCopy { return COPY[locale]; }
export function businessAssetsError(t: BusinessAssetsCopy, code?: string): string {
  if (code === "business_asset_load_failed") return t.loadFailed;
  if (code === "rate_limited") return t.requestLimited;
  if (code === "unauthorized") return t.sessionExpired;
  if (code === "db_unavailable" || code === "unavailable") return t.temporarilyUnavailable;
  if (code === "business_asset_feature_inactive") return t.featureInactive;
  if (code === "business_asset_key_rejected") return t.keyRejected;
  if (code === "business_asset_permission_denied") return t.permissionDenied;
  if (code === "business_asset_provider_invalid") return t.providerInvalid;
  if (code === "business_asset_rate_limit") return t.rateLimited;
  if (code === "business_asset_provider_auth") return t.providerAuth;
  if (code === "business_asset_delete_busy") return t.deleteBusy;
  if (code === "business_asset_delete_missing" || code === "not_found") return t.deleteMissing;
  if (code === "business_asset_delete_failed") return t.deleteFailed;
  if (code === "wan_video_invalid") return t.wanVideoInvalid;
  if (code === "audio_format_invalid") return t.audioFormat;
  if (code === "audio_incomplete") return t.audioIncomplete;
  if (code === "audio_storage_unavailable") return t.audioUnavailable;
  if (code === "audio_interrupted") return t.audioInterrupted;
  if (code === "wan_audio_invalid") return t.wanAudioInvalid;
  if (code === "wan_gif_unsupported") return t.wanGifUnsupported;
  if (code === "business_asset_upload_uncertain") return t.uncertain;
  if (code === "business_asset_storage_unavailable") return t.storageUnavailable;
  if (code === "business_asset_upload_too_large") return t.tooLarge;
  if (code === "business_asset_upload_limit") return t.limit;
  if (code === "business_asset_upload_expired") return t.expired;
  if (code === "business_asset_upload_missing") return t.missing;
  if (code === "business_asset_upload_rejected") return t.rejected;
  if (code && /credential_required|credential_unavailable/.test(code)) return t.keyNeeded;
  if (code && /changed|suspended|not_approved|unauthorized/.test(code)) return t.changed;
  if (code && /business_asset_unavailable/.test(code)) return t.serviceUnavailable;
  if (code && /invalid|bad_|conflict/.test(code)) return t.invalidFile;
  return t.error;
}
