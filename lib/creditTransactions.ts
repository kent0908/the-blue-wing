import { serverTariff } from "./rateCard";
import { actualRetailCredits, type RetailSpec, type Tariff } from "./retailMeter";
import type { VercelPoolClient } from "@vercel/postgres";
import { alertGenerationFailure } from "./alerts";
import { sql } from "./db";
import { replayCredits, type CreditEvent } from "./creditReplay";
import { SirayaApiError } from "./siraya";
import { randomUUID } from "node:crypto";
import { markUsageRefunded, recordUsageEvent, quoteCost } from "./crm";
import { withBillingCharge } from "./billingContext";
import { countInFlightVideoJobs, MAX_CONCURRENT_VIDEO_JOBS } from "./videoConcurrency";

export async function creditTransaction<T>(userId:number, fn:(c:VercelPoolClient)=>Promise<T>):Promise<T> {
  const c=await sql.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT id FROM users WHERE id=$1 FOR UPDATE",[userId]);
    const result=await fn(c);
    await c.query("COMMIT");
    return result;
  } catch(e) {await c.query("ROLLBACK");throw e;} finally {c.release();}
}
export async function ledgerBalance(c:{query: (q:string,p:unknown[])=>Promise<{rows:unknown[]}>}, userId:number) {
  const result=await c.query("SELECT id,delta,reason,ref,created_at,expires_at FROM credit_ledger WHERE user_id=$1 ORDER BY created_at,id",[userId]);
  return replayCredits(result.rows as CreditEvent[]);
}
export async function refundCharge(userId:number, chargeId:string) {
  return creditTransaction(userId,async c=>{
    const {rows}=await c.query("SELECT * FROM credit_ledger WHERE id=$1 AND user_id=$2 AND delta<0",[chargeId,userId]);
    const charge=rows[0];
    if (!charge) return;
    const existing=await c.query("SELECT 1 FROM credit_ledger WHERE user_id=$1 AND ((reason='charge_refund' AND ref=$2) OR (reason='video_refund' AND ref=$3)) LIMIT 1",[userId,chargeId,charge.ref]);
    if(existing.rows.length)return;
    const partial=await c.query("SELECT COALESCE(SUM(delta),0) AS total FROM credit_ledger WHERE user_id=$1 AND ref=$2 AND reason='charge_partial_refund'",[userId,chargeId]);
    const remaining=-Number(charge.delta)-Number(partial.rows[0]?.total??0);
    if(remaining>0)await c.query("INSERT INTO credit_ledger(user_id,delta,reason,ref) VALUES($1,$2,'charge_refund',$3)",[userId,remaining,chargeId]);
    if(charge.retail_meter) await c.query("UPDATE credit_ledger SET retail_meter=retail_meter || $1::jsonb WHERE id=$2",[JSON.stringify({status:"refunded",credits:0}),chargeId]);
    await markUsageRefunded(chargeId);
  });
}
/**
 * Reserve before paid I/O, refund automatically if the call itself throws.
 *
 * Used to only auto-refund a SirayaApiError in the 4xx range — the reasoning
 * ("unknown provider outcome remains debited for reconciliation") makes
 * sense for a genuinely async job whose completion can still be reconciled
 * later (video's own /api/videos/[id] route does exactly that, separately,
 * when SIRAYA itself reports "failed"). But every one of these calls
 * (image, image-edit, text, and the video *submission* request itself) is a
 * single synchronous round trip: if it throws — a real 5xx from SIRAYA, a
 * network failure, a timeout, a malformed response — there is no async job
 * to reconcile against later and no other code path that will ever refund
 * this charge. A real user report (2026-09-06: "扣款但沒有任何影片生成成功")
 * plus a code audit turned up exactly this gap — leaving a 5xx/network
 * failure un-refunded meant a permanent, unrecoverable credit loss for a
 * request that (as far as we can tell) was never fulfilled. Refunding on
 * ANY thrown error, regardless of status/type, is the safer default: the
 * small risk of refunding a request SIRAYA secretly did fulfill (we'd have
 * no way to serve that result to the user anyway, since we only get it via
 * this same response) is far better than guaranteed, silent credit loss.
 *
 * Returns the ledger row id alongside the result so a caller can also
 * refund explicitly for its OWN kind of "no exception, but nothing usable
 * came back" case (e.g. an empty image array from a moderation soft-block) —
 * paidCall can't know what "usable" means for every kind, so that decision
 * stays with the caller.
 */
/**
 * Reserve `cost` credits, run the provider call, refund on failure. `ref` is
 * the model id. `usage` (optional) describes the units for the CRM cost
 * report — images: count, video: seconds + resolution, text: 1k-token
 * blocks; omitted, units are derived from the credits (see lib/crm.ts).
 */
export async function paidCall<T>(userId:number,cost:number,kind:string,ref:string,call:(chargeId:string)=>Promise<T>,usage?:{retail?:RetailSpec;units?:number;resolution?:string|null;chargedCredits?:(result:T)=>number}):Promise<{result:T,chargeId:string}> {
  if(!Number.isSafeInteger(cost)||cost<=0)throw new SirayaApiError(400,"無效的計費數量");
  const tariff=usage?.retail ? await serverTariff(ref) : undefined;
  const chargeId=await creditTransaction(userId,async c=>{
    if(await ledgerBalance(c,userId)<cost)throw new SirayaApiError(402,"點數不足，其他生成可能已預扣點數");
    if(kind==="video" && await countInFlightVideoJobs(userId,c)>=MAX_CONCURRENT_VIDEO_JOBS) {
      throw new SirayaApiError(429,"同時最多四個影片生成，請等候現有任務完成","rate_limit_error","too_many_concurrent");
    }
    const {rows}=await c.query("INSERT INTO credit_ledger(user_id,delta,reason,ref) VALUES($1,$2,$3,$4) RETURNING id",[userId,-cost,kind,kind==="video"?"pending:"+randomUUID():ref]);
    if (tariff && usage?.retail) {
      const meter={tariff,spec:usage.retail,status:"pending",version:"2026-12-08"};
      await c.query("UPDATE credit_ledger SET retail_meter=$1::jsonb WHERE id=$2",[JSON.stringify(meter),rows[0].id]);
    }
    return String(rows[0].id);
  });
  const quote = await quoteCost(ref, cost, usage).catch(() => null);
  let result:T;
  let chargedCredits=cost;
  try {
    result=await withBillingCharge(chargeId, () => call(chargeId));
    chargedCredits=usage?.chargedCredits?.(result)??cost;
    if(!Number.isSafeInteger(chargedCredits)||chargedCredits<0||chargedCredits>cost)throw new SirayaApiError(500,"無效的點數結算");
  } catch(e) {
    await refundCharge(userId,chargeId);
    alertGenerationFailure(kind,ref,e);
    throw e;
  }
  await recordUsageEvent({userId,chargeId,kind,model:ref,credits:chargedCredits,units:usage?.units,resolution:usage?.resolution,providerResponse:result,quote});
  if(kind==="video") {
    const id=(result as {id?:unknown})?.id;
    if(id) {
      try {
        await sql.query("UPDATE credit_ledger SET ref=$1 WHERE id=$2 AND user_id=$3",[String(id),chargeId,userId]);
      } catch (error) {
        // Without this binding no polling endpoint can find or refund the
        // paid job. Roll back this known charge rather than lose its identity.
        await refundCharge(userId, chargeId);
        throw error;
      }
    }
  }
  return {result,chargeId};
}

/** Settle a bounded reservation once, under the same per-user ledger lock. */
export async function settleCharge(userId:number,chargeId:string,actualCost:number) {
 return creditTransaction(userId,async c=>{
  const {rows}=await c.query("SELECT delta FROM credit_ledger WHERE id=$1 AND user_id=$2 AND delta<0",[chargeId,userId]);
  if(!rows.length||!Number.isSafeInteger(actualCost)||actualCost<0||actualCost>-rows[0].delta)throw new SirayaApiError(500,'無效的點數結算');
  return settleLocked(c,userId,chargeId,-rows[0].delta,actualCost);
 });
}

async function settleLocked(c:VercelPoolClient,userId:number,chargeId:string,reserved:number,actualCost:number){
  const refunded=await c.query("SELECT COALESCE(SUM(delta),0) AS total FROM credit_ledger WHERE user_id=$1 AND ref=$2 AND reason IN ('charge_refund','charge_partial_refund')",[userId,chargeId]);
  const difference=reserved-actualCost-Number(refunded.rows[0].total);
  if(difference>0)await c.query("INSERT INTO credit_ledger(user_id,delta,reason,ref) VALUES($1,$2,'charge_partial_refund',$3)",[userId,difference,chargeId]);
  // Net retail credits only. Keep vendor receipts, quoted units and cost
  // snapshots intact: refunding site credits does not refund vendor spend.
  const netCredits=Math.max(0,reserved-Number(refunded.rows[0].total)-Math.max(0,difference));
  await c.query("UPDATE usage_events SET credits=$1 WHERE charge_id=$2 AND user_id=$3 AND status='charged'",[netCredits,chargeId,userId]);
  return Math.max(0,difference);
}

/** Settle only from a stored, server-selected tariff and verified delivery. */
export async function settleRetailReceipt(userId:number,chargeId:string,receipt:unknown,deliveredImages?:number,outputSize?:string) {
  return creditTransaction(userId,async c=>{
    const {rows}=await c.query("SELECT delta,created_at,retail_meter FROM credit_ledger WHERE id=$1 AND user_id=$2 AND delta<0",[chargeId,userId]);
    const row=rows[0];
    if(!row?.retail_meter)return {metered:false,credits:null,refunded:0};
    const entry=row.retail_meter as {status:string;credits?:number;tariff:Tariff;spec:RetailSpec};
    if(entry.status!=="pending")return {metered:true,credits:entry.credits??0,refunded:0};
    const reserved=-Number(row.delta);
    const spec={...entry.spec};
    if(outputSize)spec.size=outputSize;
    if(deliveredImages!==undefined){
      if(!Number.isSafeInteger(deliveredImages)||deliveredImages<1||deliveredImages>(spec.imageCount??1))throw new Error("Invalid image delivery count");
      spec.imageCount=deliveredImages;
    }
    const actual=actualRetailCredits(entry.tariff,spec,receipt,new Date(row.created_at));
    // Preserve the reservation and original tariff for reconciliation when a
    // receipt is incomplete or the provider exceeded the authorised budget.
    if(actual===null||actual>reserved){
      const reason=actual===null?"missing_usage":"above_reservation";
      await c.query("UPDATE credit_ledger SET retail_meter=retail_meter || $1::jsonb WHERE id=$2",[JSON.stringify({reason,actual,delivered:true,deliveredImages}),chargeId]);
      return {metered:true,credits:null,refunded:0};
    }
    const refunded=await settleLocked(c,userId,chargeId,reserved,actual);
    await c.query("UPDATE credit_ledger SET retail_meter=retail_meter || $1::jsonb WHERE id=$2",[JSON.stringify({status:"settled",credits:actual,deliveredImages}),chargeId]);
    return {metered:true,credits:actual,refunded};
  });
}

/** Console usage splits cache tokens out of prompt_tokens. Only restore the
 * OpenAI shape for plain text and unambiguous cache meters. The discounted
 * Console USD amount is deliberately excluded from this query. */
export async function reconcileRetailUsage(scope:string) {
  const {rows}=await sql.query(`select cl.id,cl.user_id,b.usage,cl.retail_meter
    from credit_ledger cl join siraya_billing_records b on b.charge_id=cl.id
    where cl.retail_meter->>'status'='pending' and cl.retail_meter->>'delivered'='true'
      and cl.retail_meter->'tariff'->>'modality' in ('text','video')
      and b.scope_account_id=$1 and b.match_state='matched' and b.status='success'
      and lower(b.model)=lower(cl.retail_meter->'tariff'->>'id')
      and 1=(select count(*) from siraya_billing_records x where x.charge_id=cl.id and x.scope_account_id=$1)
    order by coalesce(cl.retail_meter->>'checkedAt',''),cl.id limit 200`,[scope]);
  let settled=0;
  for(const row of rows){
    await sql.query("update credit_ledger set retail_meter=retail_meter || jsonb_build_object('checkedAt',now()) where id=$1 and user_id=$2",[row.id,row.user_id]);
    if(row.retail_meter.tariff.modality==="video"){
      if(Number.isSafeInteger(row.usage.completion_tokens)||Number.isSafeInteger(row.usage.video_seconds)){
        const fee=await settleRetailReceipt(Number(row.user_id),String(row.id),{usage:row.usage});
        if(fee.credits!==null)settled++;
      }
      continue;
    }
    const u=row.usage,cache=u.cache_read_tokens??0,write=u.cache_write_tokens??0;
    if(!Number.isSafeInteger(u.prompt_tokens)||!Number.isSafeInteger(u.completion_tokens))continue;
    const inclusive=u.prompt_tokens+cache+write;
    if(inclusive+u.completion_tokens!==u.total_tokens)continue;
    const receipt={usage:{prompt_tokens:inclusive,completion_tokens:u.completion_tokens,
      prompt_tokens_details:{cached_tokens:cache,cache_creation_tokens:write},
      completion_tokens_details:{reasoning_tokens:u.reasoning_tokens??0}}};
    const result=await settleRetailReceipt(Number(row.user_id),String(row.id),receipt);
    if(result.credits!==null)settled++;
  }
  return settled;
}
