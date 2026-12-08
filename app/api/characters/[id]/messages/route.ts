import { inputTokenBudget } from "@/lib/retailMeter";
import { companionVoiceSettings } from "@/lib/companionVoices";
import { decisionEnabled } from "@/lib/companionDecisionProvider";
import { recordDecisionShadow } from "@/lib/companionDecisionShadow";
import { openingSuggestions, recoverStoryReply, STORY_MESSAGE_PREFIX } from "@/lib/officialCompanionStory";
import { paidCall, refundCharge, settleRetailReceipt } from "@/lib/creditTransactions";
import { after as afterResponse, NextRequest, NextResponse } from "next/server";
import { requireAdultUser } from "@/lib/apiauth";
import { listMessageAudio } from "@/lib/characterAudio";
import { speechConfigured } from "@/lib/speech";
import { createChatCompletion } from "@/lib/siraya";
import { errorResponse } from "@/lib/errors";
import { getBalance, creditCost } from "@/lib/credits";
import { HISTORY_FETCH_LIMIT, withinHistoryBudget } from "@/lib/chatHistoryBudget";
import {
  getCharacter,
  listMessages,
  addMessage,
  getPersona,
  buildSystemPrompt,
  buildMemoryUpdatePrompt,
  recordTurn,
  updateMemorySummary,
  characterLevel,
  MEMORY_REFRESH_EVERY,
} from "@/lib/characters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_TOKENS = 700;
// How much prior conversation rides along each turn. Was a flat 20 messages;
// now a token budget, because SIRAYA serves prompt caching automatically and a
// companion chat is the ideal shape for it — see lib/chatHistoryBudget.ts for
// the measurements and the margin arithmetic that sets the number.

function parseId(id: string) {
  const n = parseInt(id, 10);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** GET /api/characters/:id/messages — full chat history with this character. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const r = await requireAdultUser(req);
  if ("error" in r) return r.error;

  const id = parseId((await ctx.params).id);
  if (id === null) return NextResponse.json({ error: { message: "角色 id 不正確", code: "bad_id" } }, { status: 400 });

  const character = await getCharacter(r.user.id, id);
  if (!character) return NextResponse.json({ error: { message: "找不到這個角色", code: "not_found" } }, { status: 404 });

  const [rows, audio] = await Promise.all([listMessages(id), listMessageAudio(r.user.id, id)]);
  return NextResponse.json({
    suggestions: rows.at(-1)?.suggestions ?? (character.official_key && rows.length === 0 ? openingSuggestions(character.official_key) : []),
    // already-generated speech, so the chat can show "replay" instead of a
    // priced "read aloud" button without one request per bubble
    audio,
    voiceName: character.voice_name ?? null,
    speechLanguage: companionVoiceSettings(character).language,
    speechEnabled: speechConfigured(),
    messages: rows.map((m) => ({ id: String(m.id), role: m.role, content: m.content, createdAt: m.created_at })),
  });
}

/** POST /api/characters/:id/messages — body: { content }. Sends the message, returns the character's reply. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const r = await requireAdultUser(req);
  if ("error" in r) return r.error;

  const id = parseId((await ctx.params).id);
  if (id === null) return NextResponse.json({ error: { message: "角色 id 不正確", code: "bad_id" } }, { status: 400 });

  const character = await getCharacter(r.user.id, id);
  if (!character) return NextResponse.json({ error: { message: "找不到這個角色", code: "not_found" } }, { status: 404 });

  const maxTokens = character.official_key ? 1200 : MAX_TOKENS;
  const body = await req.json().catch(() => ({}));
  const content = String(body?.content ?? "").trim().slice(0, 4000);
  if (!content) {
    return NextResponse.json({ error: { message: "訊息不能是空的", code: "empty_message" } }, { status: 400 });
  }

  try {
    const [persona, allRecent] = await Promise.all([getPersona(r.user.id), listMessages(id, HISTORY_FETCH_LIMIT)]);
    const history = withinHistoryBudget(allRecent);

    const messages = [
      { role: "system" as const, content: buildSystemPrompt(character, persona) },
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: "user" as const, content },
    ];

    const retail={maxTokens,inputBound:inputTokenBudget(messages)};
    const cost=await creditCost({kind:"text",model:character.model,...retail});
    const balance=await getBalance(r.user.id);
    if(balance<cost) return NextResponse.json(
      {error:{message:`點數不足：這則訊息需要 ${cost} 點，你目前有 ${balance} 點。`,code:"insufficient_credits"}},
      {status:402}
    );
    const { result: json, chargeId } = await paidCall(r.user.id, cost, "text", character.model, () =>
      createChatCompletion({ model: character.model, messages, max_tokens: maxTokens }),{retail}
    );
    const rawReply = json?.choices?.[0]?.message?.content;
    const structured = character.official_key && typeof rawReply === "string" ? recoverStoryReply(rawReply) : null;
    const reply = character.official_key ? structured?.reply : rawReply;
    if (!reply) {
      console.warn("companion_reply_invalid", { model: character.model, finishReason: json?.choices?.[0]?.finish_reason ?? null, contentLength: typeof rawReply === "string" ? rawReply.length : 0, hasReasoning: Boolean(json?.choices?.[0]?.message?.reasoning_content), official: Boolean(character.official_key) });
      // HTTP 200 but no reply content — same real gap as /api/chat: paidCall
      // already reserved the charge, no exception was thrown for it to
      // auto-refund. Refund explicitly.
      await refundCharge(r.user.id, chargeId);
      return NextResponse.json({ error: { message: json?.choices?.[0]?.finish_reason === "length" ? "角色回覆達到長度上限，未完成的訊息已退還點數，請再試一次" : "角色回覆為空或格式不完整，已退還點數，請再試一次", code: "empty_reply" } }, { status: 502 });
    }

    // Persist both sides only after a successful reply — a failed call leaves
    // no half-written turn behind. Same refund gap as /api/chat (found on the
    // same 2026-09-07 re-audit) — a DB failure here, after the charge above
    // already succeeded, previously had no refund path.
    const gain = character.official_key ? 0 : 1;
    const before = characterLevel(character);
    let saved: Awaited<ReturnType<typeof addMessage>>;
    let affection: number;
    let turnCount: number;
    try {
      await addMessage(id, "user", content);
      saved = await addMessage(id, "assistant", structured?.suggestions.length === 3 ? STORY_MESSAGE_PREFIX + JSON.stringify({ reply: structured.reply, suggestions: structured.suggestions.map((s) => s.text) }) : String(reply), companionVoiceSettings(character).language);
      const turn = await recordTurn(id, gain);
      affection = turn.affection;
      turnCount = turn.turnCount;
    } catch (err) {
      await refundCharge(r.user.id, chargeId);
      throw err;
    }
    const settled=await settleRetailReceipt(r.user.id,chargeId,json);
    const after = characterLevel({ ...character, affection });
    if (decisionEnabled(Number(saved.id))) afterResponse(() => recordDecisionShadow(id, Number(saved.id)));

    // Long-term memory: every MEMORY_REFRESH_EVERY turns, compress the recent
    // conversation into the rolling summary. Never let this block or fail the
    // reply the user is waiting on. after() shares maxDuration and is best-effort,
    // not a durable queue; failed refreshes retain the previous summary.
    if (turnCount % MEMORY_REFRESH_EVERY === 0) {
      afterResponse(async () => {
        try {
          const recent = await listMessages(id, MEMORY_REFRESH_EVERY * 2);
          const memPrompt = buildMemoryUpdatePrompt(character, recent);
          const memJson = await createChatCompletion({
            model: character.model,
            messages: [{ role: "user", content: memPrompt }],
            max_tokens: 400,
          });
          const summary = memJson?.choices?.[0]?.message?.content;
          if (summary) await updateMemorySummary(id, String(summary), character.memory_summary);
        } catch (err) {
          console.error("character memory summary refresh failed:", err);
        }
      });
    }

    return NextResponse.json({
      reply: { id: String(saved.id), role: "assistant", content: String(reply), createdAt: saved.created_at },
      suggestions: structured?.suggestions ?? [],
      creditsSpent:settled.credits,reservedCredits:cost,billingStatus:settled.credits===null?"pending":"settled",
      creditsBalance: await getBalance(r.user.id),
      affection: {
        value: affection,
        gain,
        level: after.name,
        unlock: after.unlock,
        progressPct: after.progressPct,
        nextMin: after.nextMin,
        leveledUp: after.index > before.index,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

