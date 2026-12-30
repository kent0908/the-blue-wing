import type { Locale } from "./i18n/locale";
import type { Sample } from "./i18n/businessProduction";
import { simplifyChinese } from "./i18n/simplifyChinese";

const zh:Sample[]=[
  {name:"河岸留聲",category:"短劇",look:"入夜的河堤，藍調天光，橙色路燈。錄音師腰間掛著舊卡帶機。",poster:"canvas-color", scenes:[
    "錄音師走到舊渡口，按下播放鍵。對岸最後一盞燈滅了。",
    "特寫。卡帶轉軸倒轉，水面上熄掉的燈影一點點亮回來。",
    "錄音師摘下耳機。對岸傳來自己的聲音，問她今天回不回家。"]},
  {name:"慢一秒",category:"品牌廣告",look:"午後修錶店，淺木工作檯，斜照的日光。銀殼機械錶，深藍指針。",poster:"canvas-storyboard", scenes:[
    "修錶師屏住呼吸，把最後一枚齒輪放上軸心。",
    "微距，藍色秒針向前跳了一格。玻璃反光掠過細緻的金屬拉絲。",
    "修錶師離開桌前。腕錶留在右側的一束光裡，左側留白。"]},
  {name:"回聲洞口",category:"遊戲預告",look:"橘色暮光與黑曜石洞壁。探險家提著一盞青色油燈。",poster:"silhouette",scenes:[
    "探險家站在洞口，輕敲燈罩，三點青光飛入深處。",
    "俯瞰深淵。無數沉睡的石階依次點亮，拼成一座倒掛的橋。",
    "探險家抬頭。橋的另一頭，巨大的眼睛緩緩睜開。"]}
];
const en:Sample[]=[
  {name:"River Tape",category:"Short film",look:"Blue hour. Amber lights on the river. A sound engineer carries an old tape deck.",poster:"canvas-color",scenes:["She presses play at the empty pier. The last light across the river goes out.","Close on the reels spinning backwards. The reflection slowly returns.","She takes off her headphones. Her own voice calls from the far bank, asking if she is coming home."]},
  {name:"One Second Late",category:"Commercial",look:"Afternoon sun on a watchmaker’s oak bench. A silver mechanical watch with blue hands.",poster:"canvas-storyboard",scenes:["The watchmaker holds her breath and seats the last gear.","Macro. The blue hand ticks once. Light sweeps the brushed metal.","She steps away. The watch sits in a pool of light on the right. Leave space on the left."]},
  {name:"Echo Gate",category:"Game trailer",look:"Amber dusk against obsidian. An explorer carries a cyan lamp.",poster:"silhouette",scenes:["At the cave mouth she taps the lamp. Three sparks fly inside.","Overhead. Sleeping steps light up into an inverted bridge.","She looks up. A vast eye opens across the bridge."]}
];
const ja:Sample[]=[
  {name:"川辺のテープ",category:"短編映画",look:"日暮れの川辺、青い空と橙色の街灯。録音技師は古いテープレコーダーを持つ。",poster:"canvas-color",scenes:["古い船着場で再生ボタンを押す。対岸の最後の明かりが消える。","リールの逆回転を接写。水面に光が戻る。","技師がヘッドホンを外す。対岸から自分の声が、今日は帰るのかと尋ねる。"]},
  {name:"一秒だけ",category:"広告",look:"午後の時計店。木の作業台に斜光。青い針と銀のケースの機械式時計。",poster:"canvas-storyboard",scenes:["時計職人が息を止め、最後の歯車を置く。","青い秒針が動く。金属の細い筋を光が横切る。","職人は席を離れる。右側の時計に光が残る。左は余白。"]},
  {name:"残響の門",category:"ゲーム予告",look:"夕焼けと黒曜石の洞窟。探検家は青緑のランプを持つ。",poster:"silhouette",scenes:["入口でランプを叩く。三つの火花が奥へ飛ぶ。","俯瞰。階段が次々に点灯し、逆さの橋を作る。","探検家が見上げる。橋の向こうで巨大な目が開く。"]}
];
export function samples(locale:Locale){
  return locale==="zh-Hans"?simplifyChinese(zh):locale==="en"?en:locale==="ja"?ja:zh;
}
