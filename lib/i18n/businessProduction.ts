import type { Locale } from "./locale";
import { simplifyChinese } from "./simplifyChinese";

const zh={
  switchNote:"套用後會切換創作類型並清除原本的素材選取。",hub:"製作中心",gallery:"劇本廣場",apps:"應用",cast:"藝人庫",assets:"資產庫",
  recent:"從我的分鏡選角",newRole:"從資產庫選角",role:"角色名",credit:"沿用角色原圖",pick:"用這張圖", remove:"取消選角",
  rights:"請選擇自有或已獲授權的成人角色原圖。建立工作流後，可在藝人庫再次選用。",
  select:"帶入分鏡台",replace:"取代未儲存的分鏡", empty:"還沒有選角紀錄。",unavailable:"暫時無法讀取，請重新開啟。",close:"關閉",view:"查看分鏡",back:"返回",all:"全部",
  library:"開啟完整資產庫",hint:"這裡選取角色原圖。影片與音訊請到完整資產庫管理。", search:"搜尋應用或用途",none:"找不到符合的應用",clear:"清除搜尋",
  private:"只有本帳號可用",open:"開啟分鏡台", required:"請指定至少一個出鏡鏡頭，或取消選角。", castNote:"勾選的鏡頭會用這張圖生成分鏡，再用分鏡作影片首幀。"
};
type Labels=typeof zh;
const en:Labels={
  switchNote:"Applying switches editors and clears the current reference selection.",hub:"Production",gallery:"Scripts",apps:"Apps",cast:"Cast",assets:"Assets",recent:"Cast from my projects",newRole:"Cast from assets",role:"Character name",credit:"Use cast portrait",pick:"Use portrait",remove:"Remove cast",
  rights:"Use an original or licensed portrait of an adult character. Save a workflow to reuse the portrait here.",
  select:"Use in storyboard",replace:"Replace unsaved shots",empty:"No cast yet.",unavailable:"Could not load. Reopen to retry.",close:"Close",view:"Read shots",back:"Back",all:"All",
  library:"Open full library",hint:"Pick a portrait here. Manage audio and video in the full library.",search:"Search apps and tasks",none:"No matching apps",clear:"Clear search",
  private:"Private to your account",open:"Open storyboard",required:"Use the portrait in at least one shot or remove it.",castNote:"Selected shots use the portrait to create a still, then animate that still."
};
const ja:Labels={
  switchNote:"適用すると制作の種類が変わり、素材の選択が解除されます。",hub:"制作室",gallery:"脚本集",apps:"アプリ",cast:"キャスト",assets:"素材庫",recent:"自分の絵コンテから",newRole:"素材から選ぶ",role:"役名",credit:"人物画像を使う",pick:"この画像を使う",remove:"配役を解除",
  rights:"権利を持つ成人キャラクターの原画を選択してください。保存したワークフローから再利用できます。",
  select:"絵コンテに取り込む",replace:"未保存のカットを置換",empty:"まだ配役がありません。",unavailable:"読み込めません。開き直してください。",close:"閉じる",view:"カットを見る",back:"戻る",all:"すべて",
  library:"素材庫を開く",hint:"ここで人物画像を選択します。動画と音声は素材庫で管理します。",search:"アプリや用途を検索",none:"アプリが見つかりません",clear:"検索をクリア",
  private:"自分のアカウントのみ",open:"絵コンテを開く",required:"少なくとも1カットに配役するか、解除してください。",castNote:"選択したカットは人物画像から絵を作り、その絵から動画にします。"
};
export const productionCopy:Record<Locale,Labels>={"zh-Hant":zh,"zh-Hans":simplifyChinese(zh),en,ja};
export type Sample={name:string;category:string;look:string;scenes:string[];poster:string};
