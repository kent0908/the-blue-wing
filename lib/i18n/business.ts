import type { Locale } from "./locale";
import { simplifyChinese } from "./simplifyChinese";

const zh = {
  invalidReference: "參考素材無法使用。請核對檔案規格及素材權限。",
  duplicateSeedanceReference: "同一份素材已加入兩次。請移除商務原檔，保留 SIRAYA 素材，並確認提示詞的參考編號。",
  providerContentPolicy: "SIRAYA 因內容政策拒絕這筆請求或成品。",
  providerUnauthorized: "SIRAYA 拒絕這組金鑰的請求。請核對金鑰與模型權限。",
  providerQuota: "SIRAYA 回報額度不足或已達請求頻率上限。",
  providerRejected: "SIRAYA 拒絕這次請求，詳細原因未能確認。請帶請求編號聯絡客服。",
  providerFailed: "SIRAYA 回報生成失敗，詳細原因未能確認。",
  seedancePerson: "SIRAYA 判定參考素材可能含真人。請確認素材使用權與登錄審核狀態，或更換素材。",
  seedancePending: "SIRAYA 正在審核素材，尚未送出生成。請稍後確認狀態。",
  seedanceFailed: "SIRAYA 素材登錄未通過，請檢查或更換素材。尚未送出生成。",
  seedanceUnknown: "無法確認登錄結果。請先到 SIRAYA 資產庫查詢，避免重複上傳。",
  problemReference: "檢查素材",
  autoRegister: "送出前自動登錄至 SIRAYA 資產庫，全部通過審核才開始生成。",
  registerBusy: "正在核對與登錄 SIRAYA 素材…",
  legacyId: "舊 ID 仍可使用。若要取得 UUID，請重新上傳原檔，待審核通過後選用新素材。",
  copyAssetId: "複製 ID",
  assetIdCopied: "已複製",
  providerInvalidInput: "SIRAYA 回報輸入或參數無效。請核對所選模式、解析度、秒數和素材規格。",
  providerModeMismatch: "SIRAYA 判定的影片任務類型與所選模式不符。請核對提示詞和參照素材是否符合所選模式。",
  providerModelNotFound: "SIRAYA 找不到這個模型。請更新模型清單，再選用目前可用的模型。",
  providerRateLimit: "已達 SIRAYA 的請求頻率上限。請稍後再送出。",
  providerTimeout: "SIRAYA 回報這個任務處理逾時。請先查詢原任務與用量，再決定是否重試。",
  providerCancelled: "SIRAYA 回報這個任務已取消。",
  resultMissing: "藍翼未取得可用的成品。請先查原有請求。",
  imageResultMissing: "SIRAYA 已回應，但沒有回傳圖片。請以請求編號查詢供應商紀錄；HTTP 200 不代表圖片已生成。",
  imageResponseInvalid: "SIRAYA 的回應不含可辨識的圖片資料。請提供請求編號給客服，確認原請求結果。",
  imageSourceRejected: "SIRAYA 已回傳圖片來源，但藍翼無法安全讀取。請提供請求編號給客服確認圖片來源。",
  submissionInterrupted: "任務在送達供應商前中斷，可以重新送出。",
  assetServiceUnavailable: "目前金鑰無法讀取 SIRAYA 素材。請使用已開通 Asset API 的 Root Account Key。",
  minimaxH3References: "參考圖額外費用：H3 原廠前 5 張不加收，第 6 張起每張 USD 0.04。這是原廠參考規則，SIRAYA 的實際費用與折扣仍以你的帳單為準。", minimaxH3MaxReferences: "參考圖額外費用：H3 Max 原廠前 2 張不加收，第 3 張起每張 USD 0.074。這是原廠參考規則，SIRAYA 的實際費用與折扣仍以你的帳單為準。",
  keyValidationFailed: "無法使用這組金鑰取得模型，請確認金鑰權限與額度。尚未送出生成。", keyChanged: "金鑰已變更。請重新整理並確認新的金鑰後，再開始創作。", concurrency: "同時處理的任務已達上限。請先查詢現有工作，等待完成後再試。", storageWaiting: "成果保存暫時無法完成。請查詢原有工作，無需再次生成。", modelUnavailable: "此模型尚未開放或未完成串接驗證，請選擇其他模型。", contentBlocked: "藍翼的內容檢查未通過，這筆生成未送出。",
  nav: "商務工作室", adminNav: "商務權限", adminHint: "BYOK · 申請審核", title: "讓創作，依你的方式發生。", description: "核准後即可連接 SIRAYA 金鑰，管理商務作品。", eyebrow: "THE BLUE WING / BUSINESS ATELIER", workspace: "商務工作室", applyTitle: "申請使用", applyText: "填寫團隊名稱與用途。", company: "團隊或公司名稱", useCase: "預計如何使用", companyPlaceholder: "你的工作室名稱", useCasePlaceholder: "創作類型、使用規模，以及想完成的事情…", apply: "送出申請", reapply: "更新並重新送審", applying: "正在送出…", status: "使用權限", noApplication: "尚未申請", pending: "審核中", approved: "已核准", rejected: "待補充資料", suspended: "已暫停", pendingText: "申請已送達。管理員核准後，這裡將開放金鑰設定與創作功能。", rejectedText: "請參考審核回覆，補充資料後重新送出。", suspendedText: "此工作室權限已暫停，請聯絡管理員確認。現有資料不會因此公開。", reviewNote: "審核回覆", refresh: "重新整理", loading: "正在準備工作室…", login: "登入後申請", loginText: "使用你的藍翼帳號申請，商務權限會獨立審核。", verifyEmail: "請先完成 Email 驗證，再提出申請。", loginTitle: "你的下一個作品，從這裡開始。", independent: "獨立的使用權限", independentText: "商務工作室需額外核准；一般創作與商務權限分開管理。", ownKey: "自己的金鑰", ownKeyText: "使用你自己的 SIRAYA 帳號額度。金鑰加密保存，僅由後端呼叫。", ownCosts: "清楚的費用邊界", ownCostsText: "生成費用由你的 API 供應商計收，不扣藍翼點數。請於供應商後台設定額度。", createTab: "創作", keyTab: "連接金鑰", historyTab: "作品與紀錄", keyTitle: "接上你自己的創作額度。", keyText: "使用 SIRAYA 生成用金鑰（sk-）。", keyLabel: "金鑰名稱", apiKey: "SIRAYA API Key", keyPlaceholder: "貼上 sk-… 金鑰", saveKey: "儲存金鑰", replaceKey: "更新金鑰", saving: "儲存中…", configured: "已連接", notConfigured: "尚未連接", last4: "尾碼", keySaved: "金鑰已儲存。", keyDeleted: "金鑰已移除，新的生成將無法送出。", deleteKey: "移除金鑰", deleteTitle: "移除這組金鑰？", deleteText: "新的生成將停止使用這組金鑰。已提交的任務可能已由供應商計費，移除金鑰不會取消既有費用。", encryptionUnavailable: "金鑰加密服務尚未就緒，請聯絡管理員。", writeOnly: "金鑰加密儲存，之後只顯示尾碼。", keyNeeded: "請先連接自己的 API Key，再開始創作。", keyFormat: "請輸入有效的 SIRAYA sk-… 金鑰。", catalogNotice: "模型清單以平台已驗證的串接能力為準。是否可用、額度與內容規範，仍依你的供應商帳號決定。", image: "圖片", video: "影片", text: "文字", model: "選擇模型", prompt: "提示詞", promptPlaceholder: "描述你想生成的內容", promptLimit: "最多 12,000 字", size: "圖片尺寸", resolution: "解析度", duration: "秒數", aspect: "畫幅", audio: "生成原生音訊", references: "參考素材", referenceText: "從自己的素材庫選擇，最多 {n} 張。", noAssets: "還沒有圖片素材，可先到素材庫上傳。", assetsLink: "開啟素材庫", generate: "檢查生成設定", generating: "正在提交…", emptyModels: "目前沒有可用的模型。請稍後重新整理，或確認金鑰與帳號權限。", nsfw: "成人模型 · 18+", standard: "一般模型", adultTitle: "成人模型，需要先確認年齡。", adultText: "這些模型僅供 18 歲以上使用。請填寫真實出生日期；未成年、非自願與違法內容均不可使用。供應商的內容規範仍適用。", birthday: "出生日期", year: "年", month: "月", day: "日", confirmAge: "確認年齡", underAge: "你目前無法使用成人模型。一般模型不受影響。", adultPrivacy: "這是出生日期聲明，不是身分證件驗證。日期不會公開顯示。", confirmTitle: "確認生成", confirmText: "費用從你的 SIRAYA 帳號扣除。", providerBilling: "費用由 SIRAYA 計收", noCredits: "不使用藍翼點數", noQuote: "實際金額以 SIRAYA 帳單為準。", cancel: "返回調整", confirm: "開始生成", submittingNotice: "已送出。可在作品與紀錄查看進度。", uncertain: "回應尚未確認。請查詢原有請求，確認結果前不要再次生成，避免重複費用。", checkOriginal: "查詢原有請求", checking: "查詢中…", manualRefresh: "查詢狀態不會重新生成或再次扣費。", historyTitle: "創作留下的痕跡。", emptyHistory: "尚無作品", emptyHistoryText: "完成的作品會顯示在這裡。", completed: "已完成", processing: "製作中", submitting: "正在提交", failed: "生成未完成", unknown: "待確認", view: "查看作品", download: "下載", createdAt: "建立時間", modelUsed: "使用模型", promptUsed: "創作描述", requestId: "請求編號", copy: "複製", copied: "已複製", keyWarning: "請勿將 API Key 填入提示詞或角色描述。", error: "暫時無法完成，請稍後再試。", unavailable: "服務暫時無法連線，請重新整理狀態。", accessDenied: "商務權限已變更，請重新整理。", conflict: "資料已由其他管理員更新。請重新整理後再審閱。", rateLimited: "請求過於頻繁，請稍後再試。", invalidRequest: "請檢查欄位與模型支援的參數，再重新送出。", ageRequired: "請先完成成人年齡聲明。", reviewTitle: "把工作室交給合適的創作者。", reviewDescription: "每一次核准都只開放商務工作室，不會變更一般會員方案與點數。完整金鑰不會出現在後台。", all: "全部", search: "搜尋團隊、Email", emptyApplications: "目前沒有符合條件的申請。", notePlaceholder: "留下讓申請者看得懂的回覆…", approve: "核准使用", reject: "請補充資料", suspend: "暫停權限", approveAgain: "恢復使用", reviewConfirm: "確認更新商務權限？", reviewConfirmText: "變更會立即套用至新的 API 請求。暫停不會取消已提交至供應商的工作。", saveReview: "確認更新", applicant: "申請人", appliedAt: "申請日期", updatedAt: "最近更新", refreshed: "已更新狀態。", adminOnly: "此頁僅供管理員使用。", back: "回到工作室", noPaidPreview: "儲存金鑰及查詢狀態不會送出付費生成。", maxDuration: "此模型的可用秒數", removeReference: "移除參考素材", selectReference: "選取參考素材", dismiss: "關閉", secureNotice: "商務作品與生成紀錄不會加入公開展示。", billingNotice: "供應商可能對失敗或已接受的請求計費。請以供應商紀錄對帳。", more: "載入更多紀錄", filter: "篩選申請狀態",
};
export type BusinessCopy = { [K in keyof typeof zh]: string };
const en: BusinessCopy = {
  invalidReference: "A reference could not be used. Check its format and your access.",
  duplicateSeedanceReference: "The same reference was added twice. Remove the studio original, keep the SIRAYA asset, and check the reference numbers in your prompt.",
  providerContentPolicy: "SIRAYA blocked the request or output under its content policy.",
  providerUnauthorized: "SIRAYA rejected this key. Check the key and model permissions.",
  providerQuota: "SIRAYA reported insufficient balance or a request rate limit.",
  providerRejected: "SIRAYA rejected this request. The exact cause is unconfirmed. Share the request ID with support.",
  providerFailed: "SIRAYA reported a generation failure without a confirmed cause.",
  seedancePerson: "SIRAYA detected a possible real person in the reference. Check usage rights and approval, or replace it.",
  seedancePending: "SIRAYA is reviewing this asset. Generation has not started. Check again later.",
  seedanceFailed: "SIRAYA registration failed. Check or replace the reference. Generation has not started.",
  seedanceUnknown: "Registration is unconfirmed. Check SIRAYA assets before uploading again.",
  problemReference: "Check reference",
  autoRegister: "References are registered in SIRAYA before submission. Generation starts only after all are approved.",
  registerBusy: "Checking and registering SIRAYA assets…",
  legacyId: "Legacy IDs still work. For a UUID, upload the original again and select the new asset after approval.",
  copyAssetId: "Copy ID",
  assetIdCopied: "Copied",
  providerInvalidInput: "SIRAYA reported invalid input or settings. Check the mode, resolution, duration, and reference requirements.",
  providerModeMismatch: "The video task type identified by SIRAYA differs from the selected mode. Check that your prompt and references match the mode.",
  providerModelNotFound: "SIRAYA could not find this model. Refresh the model list and choose an available model.",
  providerRateLimit: "SIRAYA’s request rate limit was reached. Wait before submitting again.",
  providerTimeout: "SIRAYA reported that this job timed out. Check the original job and usage before deciding whether to retry.",
  providerCancelled: "SIRAYA reported that this job was cancelled.",
  resultMissing: "The Blue Wing did not receive a usable result. Check the original request first.",
  imageResultMissing: "SIRAYA responded without an image. Check the provider record using the request ID; HTTP 200 does not confirm image generation.",
  imageResponseInvalid: "SIRAYA's response did not contain recognizable image data. Share the request ID with support to check the original result.",
  imageSourceRejected: "SIRAYA returned an image source that The Blue Wing cannot safely read. Share the request ID with support to verify the source.",
  submissionInterrupted: "The job stopped before it reached the provider. You can submit it again.",
  assetServiceUnavailable: "This key cannot access SIRAYA assets. Use a Root Account key with the Asset API enabled.",
  minimaxH3References: "Extra reference-image costs: MiniMax lists the first 5 H3 images at no extra charge, then USD 0.04 per image. These are original-provider reference rules; your SIRAYA invoice determines actual charges and discounts.", minimaxH3MaxReferences: "Extra reference-image costs: MiniMax lists the first 2 H3 Max images at no extra charge, then USD 0.074 per image. These are original-provider reference rules; your SIRAYA invoice determines actual charges and discounts.",
  keyValidationFailed: "This key could not retrieve models. Check its permissions and balance. No generation was submitted.", keyChanged: "Your key changed. Refresh and confirm the new key before creating.", concurrency: "The concurrent job limit has been reached. Check existing jobs and wait for one to finish.", storageWaiting: "Result storage is temporarily unavailable. Check the existing job without generating again.", modelUnavailable: "This model is unavailable or its integration has not been verified. Choose another model.", contentBlocked: "The Blue Wing content check blocked this request before submission.",
  nav: "Business atelier", adminNav: "Business access", adminHint: "BYOK · Applications", title: "Create on your own terms.", description: "Connect your SIRAYA key after approval to create and manage business projects.", eyebrow: "THE BLUE WING / BUSINESS ATELIER", workspace: "Business atelier", applyTitle: "Request access", applyText: "Enter your team name and intended use.", company: "Team or company", useCase: "How will you use the workspace?", companyPlaceholder: "Your studio name", useCasePlaceholder: "Your creative practice, expected usage and what you want to make…", apply: "Send application", reapply: "Update and resubmit", applying: "Sending…", status: "Workspace access", noApplication: "Not applied", pending: "In review", approved: "Approved", rejected: "More information needed", suspended: "Suspended", pendingText: "Your application is with us. Key settings and creation will open once an administrator approves it.", rejectedText: "Review the response, add the requested information and resubmit.", suspendedText: "Workspace access is suspended. Contact an administrator. Your existing work remains private.", reviewNote: "Review response", refresh: "Refresh", loading: "Preparing your workspace…", login: "Sign in to apply", loginText: "Apply with your Blue Wing account. Business access is reviewed separately.", verifyEmail: "Verify your email before applying.", loginTitle: "Your next work starts here.", independent: "Separate access", independentText: "Business approval is separate from your standard membership and creative tools.", ownKey: "Your own key", ownKeyText: "Use your own SIRAYA account balance. Keys are encrypted and used only by the server.", ownCosts: "A clear billing boundary", ownCostsText: "Your API provider bills generation directly. No Blue Wing points are spent. Set limits in your provider console.", createTab: "Create", keyTab: "Connect key", historyTab: "Work & history", keyTitle: "Connect your own creative balance.", keyText: "Use a SIRAYA generation key (sk-).", keyLabel: "Key name", apiKey: "SIRAYA API key", keyPlaceholder: "Paste your sk-… key", saveKey: "Save key", replaceKey: "Update key", saving: "Saving…", configured: "Connected", notConfigured: "Not connected", last4: "Ending in", keySaved: "Key saved.", keyDeleted: "Key removed. New generations can no longer be submitted.", deleteKey: "Remove key", deleteTitle: "Remove this key?", deleteText: "New generations will stop using this key. Your provider may already have billed submitted jobs; removing a key does not cancel those charges.", encryptionUnavailable: "Key encryption is not ready. Contact an administrator.", writeOnly: "The key is encrypted. Only its last four characters are shown.", keyNeeded: "Connect your API key before creating.", keyFormat: "Enter a valid SIRAYA sk-… key.", catalogNotice: "This list includes integrations verified by the platform. Availability, balance and content rules still depend on your provider account.", image: "Image", video: "Video", text: "Text", model: "Choose a model", prompt: "Prompt", promptPlaceholder: "Describe what to create", promptLimit: "Up to 12,000 characters", size: "Image size", resolution: "Resolution", duration: "Seconds", aspect: "Aspect ratio", audio: "Generate native audio", references: "References", referenceText: "Choose up to {n} images from your own library.", noAssets: "No reference images yet. Upload some to your library first.", assetsLink: "Open asset library", generate: "Review generation", generating: "Submitting…", emptyModels: "No models are available. Refresh later or check your key and account permissions.", nsfw: "Adult model · 18+", standard: "Standard model", adultTitle: "Confirm your age to use adult models.", adultText: "These models are for adults aged 18 and over. Declare your real date of birth. Content involving minors, non-consensual or unlawful acts is not permitted. Provider content rules still apply.", birthday: "Date of birth", year: "Year", month: "Month", day: "Day", confirmAge: "Confirm age", underAge: "Adult models are unavailable to you. Standard models remain available.", adultPrivacy: "This is a date-of-birth declaration, not identity verification. Your date is not displayed publicly.", confirmTitle: "Confirm generation", confirmText: "Charges apply to your SIRAYA account.", providerBilling: "Billed by SIRAYA", noCredits: "No Blue Wing points", noQuote: "See your SIRAYA bill for the final cost.", cancel: "Keep editing", confirm: "Generate", submittingNotice: "Submitted. Follow progress in Work & history.", uncertain: "The outcome is not confirmed. Check the existing request before generating again to avoid duplicate charges.", checkOriginal: "Check existing request", checking: "Checking…", manualRefresh: "Checking status never generates again or submits another charge.", historyTitle: "Traces of the work you make.", emptyHistory: "No work yet", emptyHistoryText: "Completed work appears here.", completed: "Complete", processing: "Rendering", submitting: "Submitting", failed: "Generation unsuccessful", unknown: "Unconfirmed", view: "View work", download: "Download", createdAt: "Created", modelUsed: "Model", promptUsed: "Description", requestId: "Request ID", copy: "Copy", copied: "Copied", keyWarning: "Never include an API key in a prompt or character description.", error: "Could not complete this action. Try again later.", unavailable: "The service is temporarily unavailable. Refresh the status.", accessDenied: "Business access has changed. Refresh the page.", conflict: "Another administrator updated this record. Refresh before reviewing it again.", rateLimited: "Too many requests. Please wait before trying again.", invalidRequest: "Check the fields and the model's supported parameters before submitting again.", ageRequired: "Complete the adult age declaration first.", reviewTitle: "Open a workspace for the right makers.", reviewDescription: "Approval opens only the business workspace. It does not change standard memberships or points. Full API keys never appear here.", all: "All", search: "Search team or email", emptyApplications: "No applications match these filters.", notePlaceholder: "Leave a clear response for the applicant…", approve: "Approve access", reject: "Request information", suspend: "Suspend access", approveAgain: "Restore access", reviewConfirm: "Update business access?", reviewConfirmText: "Changes apply immediately to new API requests. Suspension does not cancel jobs already submitted to the provider.", saveReview: "Confirm update", applicant: "Applicant", appliedAt: "Applied", updatedAt: "Last updated", refreshed: "Status updated.", adminOnly: "Administrators only.", back: "Back to workspace", noPaidPreview: "Saving a key and checking status never submits a paid generation.", maxDuration: "Available duration for this model", removeReference: "Remove reference", selectReference: "Choose reference", dismiss: "Close", secureNotice: "Business work and history are never added to public showcases.", billingNotice: "Your provider may bill failed or accepted requests. Reconcile costs against the provider's records.", more: "Load more history", filter: "Filter application status",
};
const ja: BusinessCopy = {
  invalidReference: "参照素材を使用できません。ファイル形式とアクセス権を確認してください。",
  duplicateSeedanceReference: "同じ参照素材が二重に追加されています。元ファイルを外して SIRAYA 素材を残し、プロンプト内の参照番号を確認してください。",
  providerContentPolicy: "SIRAYA のコンテンツポリシーにより、リクエストまたは生成結果が拒否されました。",
  providerUnauthorized: "SIRAYA がキーを拒否しました。キーとモデルの利用権限を確認してください。",
  providerQuota: "SIRAYA から残高不足またはリクエスト頻度の上限が報告されました。",
  providerRejected: "SIRAYA がリクエストを拒否しました。詳しい原因は確認できていません。リクエスト ID を添えてサポートにお問い合わせください。",
  providerFailed: "SIRAYA から生成失敗の通知がありましたが、原因は確認できていません。",
  seedancePerson: "SIRAYA は参照素材に実在の人物が写っている可能性を検出しました。使用権と審査状況を確認するか、素材を変更してください。",
  seedancePending: "SIRAYA の素材審査中です。生成はまだ開始されていません。後ほどご確認ください。",
  seedanceFailed: "SIRAYA の素材登録に失敗しました。素材を確認または変更してください。生成は未送信です。",
  seedanceUnknown: "登録結果が不明です。再アップロードの前に SIRAYA の素材一覧をご確認ください。",
  problemReference: "要確認の素材",
  autoRegister: "送信前に SIRAYA に自動登録し、全素材の承認後に生成を開始します。",
  registerBusy: "SIRAYA の素材を確認・登録中…",
  legacyId: "旧 ID も使用できます。UUID が必要な場合は原本を再アップロードし、承認後に新しい素材を選択してください。",
  copyAssetId: "ID をコピー",
  assetIdCopied: "コピーしました",
  providerInvalidInput: "入力または設定が無効と SIRAYA から報告されました。モード、解像度、秒数、参照素材の要件を確認してください。",
  providerModeMismatch: "SIRAYA が判定した映像タスクの種類が、選択したモードと一致しません。プロンプトと参照素材を確認してください。",
  providerModelNotFound: "SIRAYA でこのモデルが見つかりませんでした。一覧を更新して利用可能なモデルを選んでください。",
  providerRateLimit: "SIRAYA のリクエスト頻度の上限に達しました。時間をおいてから送信してください。",
  providerTimeout: "このジョブはタイムアウトしたと SIRAYA から報告されました。再実行の前に元のジョブと使用量を確認してください。",
  providerCancelled: "このジョブはキャンセルされたと SIRAYA から報告されました。",
  resultMissing: "藍翼が利用可能な結果を取得できませんでした。まず元のリクエストを確認してください。",
  imageResultMissing: "SIRAYA は応答しましたが、画像が返されませんでした。リクエスト番号で提供元の記録を確認してください。HTTP 200 は画像生成の完了を意味しません。",
  imageResponseInvalid: "SIRAYA の応答に認識可能な画像データがありません。リクエスト番号をサポートに伝え、元の結果をご確認ください。",
  imageSourceRejected: "SIRAYA は画像の取得元を返しましたが、藍翼では安全に読み込めません。リクエスト番号をサポートに伝え、取得元をご確認ください。",
  submissionInterrupted: "提供元に届く前にジョブが中断されました。再送信できます。",
  assetServiceUnavailable: "このキーで SIRAYA 素材を取得できません。Asset API を有効にした Root Account キーを使用してください。",
  minimaxH3References: "参考画像の追加料金：MiniMax の公表条件では H3 は最初の5枚が追加料金なし、6枚目から1枚 USD 0.04。これは原提供元の参考条件です。SIRAYA の実際の料金と割引は請求書で確認してください。", minimaxH3MaxReferences: "参考画像の追加料金：MiniMax の公表条件では H3 Max は最初の2枚が追加料金なし、3枚目から1枚 USD 0.074。これは原提供元の参考条件です。SIRAYA の実際の料金と割引は請求書で確認してください。",
  keyValidationFailed: "このキーでモデルを取得できません。権限と残高を確認してください。生成は送信していません。", keyChanged: "キーが変更されました。再読み込みして新しいキーを確認してから制作してください。", concurrency: "同時処理の上限に達しています。既存の処理を確認し、完了をお待ちください。", storageWaiting: "成果の保存を一時的に利用できません。再生成せずに既存の処理を確認してください。", modelUnavailable: "このモデルは未公開または接続未検証です。別のモデルを選択してください。", contentBlocked: "藍翼のコンテンツチェックにより、生成リクエストは送信されませんでした。",
  nav: "ビジネスアトリエ", adminNav: "ビジネス権限", adminHint: "BYOK · 申請審査", title: "あなたの方法で、作品をつくる。", description: "承認後に SIRAYA キーを接続し、制作と作品管理ができます。", eyebrow: "THE BLUE WING / BUSINESS ATELIER", workspace: "ビジネスアトリエ", applyTitle: "利用申請", applyText: "チーム名と用途を入力してください。", company: "チーム・会社名", useCase: "利用目的", companyPlaceholder: "スタジオ名", useCasePlaceholder: "制作分野、想定利用量、つくりたい作品について…", apply: "申請する", reapply: "更新して再申請", applying: "送信中…", status: "利用権限", noApplication: "未申請", pending: "審査中", approved: "承認済み", rejected: "追加情報が必要", suspended: "利用停止中", pendingText: "申請を受け付けました。管理者の承認後、キー設定と制作が利用できます。", rejectedText: "審査コメントを確認し、情報を補って再申請してください。", suspendedText: "制作室の権限は停止されています。管理者へお問い合わせください。既存の作品は公開されません。", reviewNote: "審査コメント", refresh: "更新", loading: "制作室を準備しています…", login: "ログインして申請", loginText: "藍翼アカウントで申請できます。ビジネス権限は個別に審査されます。", verifyEmail: "申請前にメール認証を完了してください。", loginTitle: "次の作品は、ここから。", independent: "独立した利用権限", independentText: "通常の会員機能とは別に、ビジネス制作室の承認が必要です。", ownKey: "自分のキーを接続", ownKeyText: "ご自身の SIRAYA 残高を使用。キーは暗号化し、サーバーからのみ呼び出します。", ownCosts: "明確な費用の境界", ownCostsText: "生成費用は API 提供元が直接請求。藍翼ポイントは使いません。提供元で利用上限を設定してください。", createTab: "制作", keyTab: "キーの接続", historyTab: "作品と履歴", keyTitle: "自分の制作残高を、ここにつなぐ。", keyText: "SIRAYA の生成用キー（sk-）を使用してください。", keyLabel: "キー名", apiKey: "SIRAYA API キー", keyPlaceholder: "sk-… キーを貼り付け", saveKey: "キーを保存", replaceKey: "キーを更新", saving: "保存中…", configured: "接続済み", notConfigured: "未接続", last4: "末尾", keySaved: "キーを保存しました。", keyDeleted: "キーを削除しました。新しい生成は送信できません。", deleteKey: "キーを削除", deleteTitle: "このキーを削除しますか？", deleteText: "新しい生成でこのキーを使わなくなります。送信済みの処理はすでに請求されている場合があり、キーの削除で費用は取り消されません。", encryptionUnavailable: "キー暗号化の準備ができていません。管理者へお問い合わせください。", writeOnly: "キーを暗号化し、末尾4文字のみ表示します。", keyNeeded: "制作前に API キーを接続してください。", keyFormat: "有効な SIRAYA sk-… キーを入力してください。", catalogNotice: "プラットフォームで接続を確認したモデルを掲載しています。利用可否、残高、コンテンツ規約は提供元アカウントに依存します。", image: "画像", video: "映像", text: "テキスト", model: "モデルを選択", prompt: "プロンプト", promptPlaceholder: "生成したい内容を入力", promptLimit: "最大12,000文字", size: "画像サイズ", resolution: "解像度", duration: "秒数", aspect: "画角", audio: "ネイティブ音声を生成", references: "参考素材", referenceText: "ご自身の素材庫から最大{n}枚を選択。", noAssets: "参考画像がありません。素材庫にアップロードしてください。", assetsLink: "素材庫を開く", generate: "生成設定を確認", generating: "送信中…", emptyModels: "利用可能なモデルがありません。後ほど更新するか、キーと権限を確認してください。", nsfw: "成人向けモデル · 18+", standard: "一般モデル", adultTitle: "成人向けモデルの利用前に年齢確認を。", adultText: "18歳以上の方のみ利用できます。実際の生年月日を申告してください。未成年、同意のない行為、違法な内容は禁止です。提供元の規約も適用されます。", birthday: "生年月日", year: "年", month: "月", day: "日", confirmAge: "年齢を確認", underAge: "成人向けモデルは利用できません。一般モデルは引き続き利用できます。", adultPrivacy: "生年月日の申告であり、身分証明書による確認ではありません。日付は公開しません。", confirmTitle: "生成を確認", confirmText: "ご自身の SIRAYA アカウントに請求されます。", providerBilling: "SIRAYA が請求", noCredits: "藍翼ポイント不使用", noQuote: "実際の料金は SIRAYA の請求をご確認ください。", cancel: "編集に戻る", confirm: "生成する", submittingNotice: "送信しました。「作品と履歴」で進捗を確認できます。", uncertain: "結果を確認できません。重複請求を避けるため、再生成前に既存のリクエストを確認してください。", checkOriginal: "既存のリクエストを確認", checking: "確認中…", manualRefresh: "状態の確認で再生成や追加請求は発生しません。", historyTitle: "制作の軌跡を、ここに。", emptyHistory: "作品はまだありません", emptyHistoryText: "完成した作品がここに表示されます。", completed: "完了", processing: "制作中", submitting: "送信中", failed: "生成できませんでした", unknown: "未確認", view: "作品を見る", download: "ダウンロード", createdAt: "作成日時", modelUsed: "使用モデル", promptUsed: "作品の説明", requestId: "リクエスト ID", copy: "コピー", copied: "コピー済み", keyWarning: "API キーをプロンプトや人物設定に書き込まないでください。", error: "操作を完了できませんでした。後ほどお試しください。", unavailable: "一時的に接続できません。状態を再確認してください。", accessDenied: "ビジネス権限が変更されました。再読み込みしてください。", conflict: "別の管理者が更新しました。再読み込みして確認してください。", rateLimited: "リクエストが多すぎます。しばらくしてからお試しください。", invalidRequest: "入力内容とモデルが対応する設定を確認してください。", ageRequired: "成人年齢の申告を先に完了してください。", reviewTitle: "制作室を、次のつくり手へ。", reviewDescription: "承認はビジネス制作室だけに適用され、通常の会員プランやポイントは変わりません。完全なキーは管理画面に表示されません。", all: "すべて", search: "チーム・メールを検索", emptyApplications: "該当する申請はありません。", notePlaceholder: "申請者に分かりやすい返信を…", approve: "利用を承認", reject: "情報追加を依頼", suspend: "利用を停止", approveAgain: "利用を再開", reviewConfirm: "ビジネス権限を更新しますか？", reviewConfirmText: "変更は新しい API リクエストに直ちに適用されます。停止しても提供元に送信済みの処理は取り消されません。", saveReview: "更新を確定", applicant: "申請者", appliedAt: "申請日", updatedAt: "最終更新", refreshed: "状態を更新しました。", adminOnly: "管理者専用です。", back: "制作室に戻る", noPaidPreview: "キーの保存と状態確認で有料生成は送信されません。", maxDuration: "このモデルで利用可能な秒数", removeReference: "参考素材を外す", selectReference: "参考素材を選択", dismiss: "閉じる", secureNotice: "ビジネス作品と履歴を公開展示に追加することはありません。", billingNotice: "失敗したリクエストや受理済みのリクエストに費用が発生する場合があります。提供元の履歴と照合してください。", more: "履歴をさらに読み込む", filter: "申請状態で絞り込み",
};
const COPY: Record<Locale, BusinessCopy> = { "zh-Hant": zh, "zh-Hans": simplifyChinese(zh), en, ja };
export function businessCopy(locale: Locale): BusinessCopy { return COPY[locale]; }
export function businessError(copy: BusinessCopy, code?: string): string {
  if (code && /^business_asset_(?:unavailable|feature_inactive|permission_denied|key_rejected|provider_auth)$/.test(code)) return copy.assetServiceUnavailable;
  if (code === "business_asset_provider_invalid" || code === "business_asset_upload_rejected") return copy.seedanceFailed;
  if (code === "business_asset_upload_uncertain") return copy.seedanceUnknown;
  if (code && /adult|age_required|age_unverified/.test(code)) return copy.ageRequired;
  if (code === "credential_validation_failed") return copy.keyValidationFailed;
  if (code === "credential_changed") return copy.keyChanged;
  if (code === "encryption_unavailable") return copy.encryptionUnavailable;
  if (code === "too_many_concurrent") return copy.concurrency;
  if (code === "storage_unavailable") return copy.storageWaiting;
  if (code === "model_unavailable") return copy.modelUnavailable;
  if (code === "prompt_blocked") return copy.contentBlocked;
  if (code === "invalid_reference") return copy.invalidReference;
  if (code === "duplicate_seedance_reference") return copy.duplicateSeedanceReference;
  if (code === "provider_content_policy") return copy.providerContentPolicy;
  if (code === "provider_unauthorized") return copy.providerUnauthorized;
  if (code === "provider_quota") return copy.providerQuota;
  if (code === "provider_rejected") return copy.providerRejected;
  if (code === "provider_failed") return copy.providerFailed;
  if (code === "seedance_real_person") return copy.seedancePerson;
  if (code === "seedance_registration_pending") return copy.seedancePending;
  if (code === "seedance_registration_failed") return copy.seedanceFailed;
  if (code === "seedance_registration_unknown") return copy.seedanceUnknown;
  if (code === "provider_invalid_input") return copy.providerInvalidInput;
  if (code === "provider_mode_mismatch") return copy.providerModeMismatch;
  if (code === "provider_model_not_found") return copy.providerModelNotFound;
  if (code === "provider_rate_limit") return copy.providerRateLimit;
  if (code === "provider_timeout") return copy.providerTimeout;
  if (code === "provider_cancelled") return copy.providerCancelled;
  if (code === "result_missing") return copy.resultMissing;
  if (code === "image_result_missing") return copy.imageResultMissing;
  if (code === "image_response_invalid") return copy.imageResponseInvalid;
  if (code === "image_source_rejected") return copy.imageSourceRejected;
  if (code === "submission_interrupted") return copy.submissionInterrupted;
  if (code === "outcome_unknown") return copy.uncertain;
  if (code && /conflict|stale/.test(code)) return copy.conflict;
  if (code && /key_required|credential_missing|credential_required|credential_unavailable/.test(code)) return copy.keyNeeded;
  if (code && /rate_limit/.test(code)) return copy.rateLimited;
  if (code && /business_required|not_approved|suspended|access_denied/.test(code)) return copy.accessDenied;
  if (code && /invalid|bad_|unsupported/.test(code)) return copy.invalidRequest;
  return copy.error;
}
