import type { Locale } from "./locale";
import { simplifyChinese } from "./simplifyChinese";
const zh = {
  title:"提示詞審查", account:"帳號、信箱或公司", request:"請求、任務或紀錄編號", risks:"只看風險與攔截", search:"查詢", empty:"沒有符合的紀錄", open:"查閱原文", close:"收起原文", negative:"負面提示詞", purpose:"查閱用途", incident:"事件調查", support:"客訴追查", prev:"上一頁", next:"下一頁", busy:"讀取中…", denied:"此帳號只能查詢紀錄摘要。", unavailable:"無法取得紀錄，請重新查詢。", withheld:"因涉及金鑰，已省略原文。", minors:"命中未成年人相關規則", drugs:"命中毒品相關規則", credential:"偵測到金鑰", notice:"送出的提示詞可由獲授權的審查管理員於事後調查時查閱。", record:"紀錄編號", unknown:"結果未確認", blocked:"已攔截", accepted:"已受理", completed:"已完成", failed:"失敗", pending:"已提交"
};
const en: typeof zh = {
  title:"Prompt review",account:"Account, email or company",request:"Request, task or record ID",risks:"Risk and blocked records only",search:"Search",empty:"No matching records",open:"View original",close:"Hide original",negative:"Negative prompt",purpose:"Reason for access",incident:"Incident investigation",support:"Support investigation",prev:"Previous",next:"Next",busy:"Loading…",denied:"This account can view record summaries only.",unavailable:"Could not load records. Try searching again.",withheld:"Original omitted because it contained a credential.",minors:"Matched the minors rule",drugs:"Matched the drugs rule",credential:"Credential detected",notice:"Authorized review administrators can read submitted prompts during a subsequent investigation.",record:"Record ID",unknown:"Outcome unknown",blocked:"Blocked",accepted:"Accepted",completed:"Completed",failed:"Failed",pending:"Submitted"
};
const ja: typeof zh = {
  title:"プロンプト調査",account:"アカウント・メール・会社名",request:"リクエスト・タスク・記録 ID",risks:"リスク・ブロックのみ",search:"検索",empty:"該当する記録はありません",open:"原文を表示",close:"原文を閉じる",negative:"ネガティブプロンプト",purpose:"閲覧目的",incident:"事後調査",support:"問い合わせ調査",prev:"前へ",next:"次へ",busy:"読み込み中…",denied:"このアカウントでは記録の概要のみ閲覧できます。",unavailable:"取得できませんでした。もう一度検索してください。",withheld:"認証情報を含むため原文は保存されていません。",minors:"未成年者に関するルールに該当",drugs:"薬物に関するルールに該当",credential:"認証情報を検出",notice:"送信されたプロンプトは、権限のある審査管理者が事後調査で閲覧できます。",record:"記録 ID",unknown:"結果未確認",blocked:"ブロック済み",accepted:"受付済み",completed:"完了",failed:"失敗",pending:"送信済み"
};
const copy: Record<Locale,typeof zh> = {"zh-Hant":zh,"zh-Hans":simplifyChinese(zh),en,ja};
export const promptReviewCopy = (locale: Locale) => copy[locale];
