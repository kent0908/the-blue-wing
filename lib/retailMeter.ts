import { canonicalBillingModel } from "./billingModel";
import snapshot, {accountRetailModels} from "./retailTariffs";

type Tier = { inCredits?:boolean; name: string; when: {key:string; op:string; value:string}[]; meters: Record<string, (string | number)[]> };
export type Tariff = { id:string; modality:string; tiers:Tier[] };
export const tariffs: Record<string,Tariff> = snapshot as Record<string,Tariff>;
export function tariffFor(model: string) { return tariffs[canonicalBillingModel(model).toLowerCase()]; }

export function isAccountTariff(model:string){return accountRetailModels.includes(canonicalBillingModel(model).toLowerCase());}

export interface RetailSpec {
  size?:string; imageCount?:number; references?:number; seconds?:number; resolution?:string;
  audio?:boolean; videoInput?:boolean; motion?:boolean; voice?:boolean;
  inputBound?:number; maxTokens?:number; inputVideoSeconds?:number;
}
type Counts = Record<string,number>;
export function inputTokenBudget(messages: {role:string;content:string}[]) {
  return new TextEncoder().encode(JSON.stringify(messages)).length + 32 + messages.length * 16;
}

function imageDimensions(size="") {
  const match = /^(\d+)x(\d+)$/i.exec(size);
  return match ? [Number(match[1]),Number(match[2])] : undefined;
}
function imageBand(size:string) {
  if (/^[124]K$/i.test(size)) return parseInt(size);
  const dims=imageDimensions(size);
  if (!dims) return undefined;
  // Match the dimensions offered in the retail model controls.
  const known: Record<string,number> = {"1024x1024":1,"1024x1792":1,"1024x1536":1,"1152x2048":2,"1440x2560":2,"1728x2304":2,"2048x2048":2,"2160x3840":4};
  return known[dims.sort((a,b)=>a-b).join("x")];
}
const weekdays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
function matchCondition(c:Tier["when"][number], spec:RetailSpec, input:number|undefined, at:Date) {
  let actual:number|undefined, target=Number(c.value);
  switch(c.key) {
    case "Long Image Page Type": actual=2;break; // Only webpage layouts are offered.
    case "Image Resolution": {
      const dims=imageDimensions(spec.size);
      actual=target>10 ? dims && dims[0]*dims[1] : imageBand(spec.size??"");
      break;
    }
    case "Video Resolution":actual=({ "4k":2160,"2k":1440 } as Record<string,number>)[String(spec.resolution).toLowerCase()] ?? parseInt(String(spec.resolution)); break;
    case "Input Tokens": actual=input; break;
    case "Apply day (day of week)": actual=at.getUTCDay();target=weekdays.indexOf(c.value);break;
    case "Apply time (time of day)": {
      const time=/^(\d{2}):(\d{2}) UTC$/.exec(c.value);
      if(!time)return undefined;
      actual=60*at.getUTCHours()+at.getUTCMinutes()+at.getUTCSeconds()/60;
      target=60*Number(time[1])+Number(time[2]);break;
    }
    case "Include Video URL":case "Include Output Audio":case "Include Motion Control":case "Include Voice Control": {
      const values:Record<string,boolean|undefined>={"Include Video URL":spec.videoInput??false,"Include Output Audio":spec.audio,"Include Motion Control":spec.motion??false,"Include Voice Control":spec.voice??false};
      const b=values[c.key];if(b===undefined)return undefined;
      actual=Number(b);target=Number(c.value==="true");break;
    }
    default:return undefined;
  }
  if(actual===undefined||!Number.isFinite(actual)||!Number.isFinite(target))return undefined;
  switch(c.op){case "eq":return actual===target;case "gt":return actual>target;case "lt":return actual<target;case "gte":return actual>=target;case "lte":return actual<=target;default:return undefined;}
}
function select(tariff:Tariff,spec:RetailSpec,input:number|undefined,at:Date) {
  // The condition on the supplier's 720p silent row says 1080p and overlaps another rate.
  if(tariff.id==="kling-3.0" && !spec.audio && ["720p","1080p"].includes(spec.resolution??""))return undefined;
  let fallback:Tier|undefined;
  for(const tier of tariff.tiers){
    if(!tier.when.length){fallback=tier;continue;}
    const checks=tier.when.map(c=>matchCondition(c,spec,input,at));
    if(checks.includes(false))continue;
    if(checks.includes(undefined))return undefined;
    return tier;
  }
  return fallback;
}
// Source rates use decimal USD per one or one million units. Sum exactly in
// millionths of a ten-decimal USD unit before rounding the whole charge once.
export function chargeUnits(tier:Tier,counts:Counts) {
  const scale=BigInt("10000000000000000");
  let sum=BigInt(0);
  for(const [unit,count] of Object.entries(counts)){
    if(!Number.isSafeInteger(count)||count<0)return null;
    if(!count)continue;
    const pair=tier.meters[unit];if(!pair)return null;
    const [whole,decimal=""]=String(pair[0]).split(".");
    if(!/^\d+$/.test(whole)||!/^\d{0,10}$/.test(decimal)||![1,1000000].includes(Number(pair[1])))return null;
    const price=BigInt(whole+decimal.padEnd(10,"0"));
    sum+=price*BigInt(count)*BigInt(1000000/Number(pair[1]));
  }
  const points=Number((sum*BigInt(tier.inCredits?1:400)+scale-BigInt(1))/scale);
  return Number.isSafeInteger(points)?points:null;
}
type Usage = { [key:string]:unknown };
function obj(x:unknown):Usage {return x&&typeof x==="object"?x as Usage:{};}
function count(v:unknown):number{return typeof v==="number" && Number.isSafeInteger(v)&&v>=0?v:NaN;}
function tokenCounts(tier:Tier, usage:Usage,mode:string):Counts|null {
  const input=count(usage.prompt_tokens??usage.input_tokens??(mode==="video"?0:undefined));
  const output=count(usage.completion_tokens??usage.output_tokens);
  const a=obj(usage.prompt_tokens_details??usage.input_tokens_details),b=obj(usage.completion_tokens_details??usage.output_tokens_details);
  const zero=(n:unknown)=>n===undefined?0:count(n);
  const q:Counts={};
  const put=(unit:string,n:number)=>{q[unit]=(q[unit]??0)+n;};
  const cached=zero(a.cached_tokens),writes=zero(a.cache_creation_tokens),ttl=obj(a.cache_creation_token_details);
  const cacheDetails=obj(a.cached_tokens_details??usage.cached_tokens_details);
  // When multiple cache prices apply, a total without the modality breakdown
  // cannot unambiguously price a multimodal cache hit.
  const media=["image","audio","video"] as const;
  let mediaIn=0,mediaCache=0;
  for(const key of media){
    const name=key[0].toUpperCase()+key.slice(1);
    const tokens=zero(a[key+"_tokens"]), cachedMedia=zero(cacheDetails[key+"_tokens"]);
    if(cached&&tokens&&tier.meters["Cache "+name+" Tokens"] && !Object.keys(cacheDetails).length)return null;
    if(cachedMedia>tokens)return null;
    const fresh=tokens-cachedMedia; mediaIn+=fresh;mediaCache+=cachedMedia;
    put(tier.meters["Input "+name+" Tokens"]?"Input "+name+" Tokens":"Input Tokens",fresh);
    put(tier.meters["Cache "+name+" Tokens"]?"Cache "+name+" Tokens":tier.meters["Cache Read Tokens"]?"Cache Read Tokens":"Input Tokens",cachedMedia);
  }
  const short=zero(ttl.ephemeral_5m_input_tokens),long=zero(ttl.ephemeral_1h_input_tokens);
  if(short+long>writes||mediaCache>cached)return null;
  put(tier.meters["Cache Read Tokens"]?"Cache Read Tokens":"Input Tokens",cached-mediaCache);
  put(tier.meters["Cache Write Tokens (5 Minutes)"]?"Cache Write Tokens (5 Minutes)":"Cache Write Tokens",short);
  put(tier.meters["Cache Write Tokens (60 Minutes)"]?"Cache Write Tokens (60 Minutes)":"Cache Write Tokens",long);
  put("Cache Write Tokens",writes-short-long);
  put("Input Tokens",input-mediaIn-cached-writes);
  const reasoning=zero(b.reasoning_tokens);
  // GPT Image has only image output. Gemini can report distinct text and image output.
  const imageOut=tier.meters["Output Image Tokens"] ?
    (b.image_tokens!==undefined?count(b.image_tokens):tier.meters["Output Tokens"]?NaN:output):0;
  put("Output Image Tokens",imageOut);
  put(tier.meters["Reasoning Tokens"]?"Reasoning Tokens":"Output Tokens",reasoning);
  const videoOut=tier.meters["Output Video Tokens"]?count(b.video_tokens):0;
  put("Output Video Tokens",videoOut);
  put("Output Tokens",output-reasoning-imageOut-videoOut);
  return q;
}
export function actualRetailCredits(tariff:Tariff,spec:RetailSpec,receipt:unknown,at:Date):number|null {
  const usage=obj(obj(receipt).usage),input=count(usage.prompt_tokens??usage.input_tokens);
  const tier=select(tariff,spec,Number.isFinite(input)?input:undefined,at);
  if(!tier)return null;
  if(tier.meters["Image Generation"])return chargeUnits(tier,{"Image Generation":spec.imageCount??1,...(tier.meters["Input Image Count"]?{"Input Image Count":spec.references??0}:{})});
  if(tier.meters["Video Seconds"]||tier.meters["Video Total Duration"]){
    const total=!!tier.meters["Video Total Duration"];
    const reported=usage.video_seconds??obj(receipt).seconds;
    const output=reported===undefined?spec.seconds:count(reported);
    const ref=total&&spec.videoInput?spec.inputVideoSeconds:0;
    if(output===undefined||ref===undefined)return null;
    return chargeUnits(tier,{[total?"Video Total Duration":"Video Seconds"]:output+ref});
  }
  const counts=tokenCounts(tier,usage,tariff.modality);
  return counts?chargeUnits(tier,counts):null;
}

export function reserveRetailCredits(tariff:Tariff,spec:RetailSpec,at=new Date()):number|null {
  if(!spec.size && tariff.tiers.every(t=>t.meters["Image Generation"] && t.when.every(c=>c.key==="Image Resolution"))){
    const quotes=tariff.tiers.map(t=>chargeUnits(t,{"Image Generation":spec.imageCount??1,...(t.meters["Input Image Count"]?{"Input Image Count":spec.references??0}:{})}));
    return quotes.every(q=>q!==null)?Math.max(1,...quotes as number[]):null;
  }
  const exact=actualRetailCredits(tariff,spec,{},at);
  if(exact!==null)return Math.max(1,exact);
  // Reservation estimates are upper budgets, never provider-reported usage.
  const allowed=tariff.tiers.filter(t=>t.when.filter(c=>c.key!=="Input Tokens"&&!c.key.startsWith("Apply ")).every(c=>matchCondition(c,spec,undefined,at)===true));
  if(!allowed.length || (tariff.id==="kling-3.0"&&spec.audio!==true&&["720p","1080p"].includes(spec.resolution??"")))return null;
  const bounds=allowed.map(t=>{
    if(t.meters["Video Total Duration"]&&spec.videoInput && spec.inputVideoSeconds===undefined)return null;
    if(!Object.keys(t.meters).some(k=>k.includes("Tokens")))return null;
    const line=(keys:string[],qty:number)=>Math.max(0,...keys.map(k=>Number(t.meters[k][0])/Number(t.meters[k][1])*qty));
    const keys=Object.keys(t.meters);
    const output=tariff.modality==="text"?spec.maxTokens??1024:tariff.modality==="image"?16384*(spec.imageCount??1):
      Math.ceil((({"4k":2160,"2k":1440} as Record<string,number>)[String(spec.resolution).toLowerCase()]??parseInt(spec.resolution??"720"))**2*2*30*((spec.seconds??5)+(spec.videoInput?15:0))/1024);
    const input=tariff.modality==="text"?spec.inputBound??0:tariff.modality==="image"?16000+(spec.references??0)*8192:t.meters["Input Tokens"]?16000+10*8192:0;
    return Math.max(1,Math.ceil((t.inCredits?1:400)*(line(keys.filter(k=>/Input|Cache/.test(k)),input)+line(keys.filter(k=>/Output|Reasoning/.test(k)),output))));
  });
  return bounds.some(x=>x===null)?null:Math.max(...bounds as number[]);
}
