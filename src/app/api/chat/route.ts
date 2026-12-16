import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { runTool, toolJsonSchemas, TOOL_NAMES } from "@/lib/tools";
import { runOffline, OFFLINE_HELP } from "@/lib/offline";
import { isValidAddress } from "@/lib/chain";
import { CHAIN_NAME } from "@/lib/constants";
import { raysEnforced, chargeMessage, UNITS_PER_RAY } from "@/lib/rays";
import { sessionWallet, clientIp } from "@/lib/session";

export const maxDuration = 300;

const MODEL = process.env.SUNDIAL_MODEL || "claude-opus-5-5";

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(20000) })).min(1).max(60),
  agent: z.object({
    id: z.string().max(64),
    name: z.string().max(60),
    instructions: z.string().max(8000),
    tools: z.array(z.string()).max(30),
    handoffs: z.array(z.string()).max(10).optional(),
  }),
  roster: z.array(z.object({ id: z.string(), name: z.string(), role: z.string() })).max(30).optional(),
  wallet: z.string().nullable().optional(),
});

type Event =
  | { type: "mode"; mode: "claude" | "gemini" | "offline" }
  | { type: "text"; delta: string }
  | { type: "tool_start"; id: string; name: string; input: unknown }
  | { type: "tool_end"; id: string; output: string; isError?: boolean }
  | { type: "action"; action: unknown }
  | { type: "error"; message: string }
  | { type: "done" };

export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (e) {
    return Response.json({ error: "Bad request", detail: String(e) }, { status: 400 });
  }
  const wallet = body.wallet && isValidAddress(body.wallet) ? body.wallet : null;
  const allowed = body.agent.tools.filter((t) => (TOOL_NAMES as string[]).includes(t));
  const ctx = { wallet };

  // Rays: charge one message before running the model (signed-in wallet balance, or the guest daily allowance).
  let raysLeft: string | null = null;
  if (raysEnforced()) {
    const signedIn = sessionWallet(req);
    try {
      const c = await chargeMessage({ wallet: signedIn, ip: clientIp(req) }, `message to ${body.agent.name}`);
      if (!c.ok) return Response.json({
        error: c.guest ? "You've used today's free messages. Connect and sign in with your wallet to keep chatting." : "You're out of Rays. Top up on the Rays page to keep chatting.",
        code: c.guest ? "GUEST_LIMIT" : "NO_RAYS",
      }, { status: 402 });
      raysLeft = c.guest ? `guest:${c.left}` : (Number(c.left) / UNITS_PER_RAY).toFixed(2);
    } catch (e) {
      return Response.json({ error: `Couldn't check your Rays: ${errorText(e)}` }, { status: 503 });
    }
  }

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (e: Event) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) {
          await withClaude(body, allowed, ctx, send);
        } else if (process.env.GEMINI_API_KEY) {
          await withGemini(body, allowed, ctx, send);
        } else {
          await offline(body, allowed, ctx, send);
        }
      } catch (e) {
        send({ type: "error", message: errorText(e) });
      } finally {
        send({ type: "done" });
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", ...(raysLeft ? { "x-rays-left": raysLeft } : {}) } });
}

function errorText(e: unknown) {
  if (e instanceof Anthropic.AuthenticationError) return "The AI key on the server is invalid.";
  if (e instanceof Anthropic.RateLimitError) return "The AI is rate limited right now. Try again in a moment.";
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach the AI service.";
  if (e instanceof Anthropic.APIError) return `AI error ${e.status}: ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}

async function offline(body: z.infer<typeof Body>, allowed: string[], ctx: { wallet: string | null }, send: (e: Event) => void) {
  send({ type: "mode", mode: "offline" });
  const last = body.messages[body.messages.length - 1].content;
  const res = await runOffline(last, allowed, ctx).catch((e) => ({ error: String(e) }) as const);
  if (!res) { send({ type: "text", delta: OFFLINE_HELP }); return; }
  if ("error" in res) { send({ type: "error", message: res.error }); return; }
  res.plan.steps.forEach((s, i) => {
    const id = `off_${i}`;
    send({ type: "tool_start", id, name: s.tool, input: s.input });
    send({ type: "tool_end", id, output: res.results[i].text, isError: res.results[i].isError });
    if (res.results[i].action) send({ type: "action", action: res.results[i].action });
  });
  send({ type: "text", delta: res.reply });
}

function systemPrompt(body: z.infer<typeof Body>, ctx: { wallet: string | null }) {
  const roster = (body.roster ?? []).map((a) => `- @${a.id} (${a.name}): ${a.role}`).join("\n");
  return [
    body.agent.instructions,
    `\nYou are the agent "${body.agent.name}" inside Sundial, a wallet app for ${CHAIN_NAME} (fees and rent in SOL; swaps via Jupiter).`,
    ctx.wallet ? `The connected wallet is ${ctx.wallet}.` : "No wallet is connected yet. Read-only research works; anything involving the person's balances or transactions needs them to connect (top-right button).",
    roster ? `Other agents the person can switch to with @id:\n${roster}` : "",
  ].join("\n");
}

async function withClaude(body: z.infer<typeof Body>, allowed: string[], ctx: { wallet: string | null }, send: (e: Event) => void) {
  send({ type: "mode", mode: "claude" });
  const client = new Anthropic();
  const system = systemPrompt(body, ctx);
  const tools: Anthropic.Beta.BetaTool[] = toolJsonSchemas(allowed).map((t) => ({ ...t, input_schema: t.input_schema as Anthropic.Beta.BetaTool.InputSchema, eager_input_streaming: true }));
  const messages: Anthropic.Beta.BetaMessageParam[] = body.messages.map((m) => ({ role: m.role, content: m.content }));

  for (let turn = 0; turn < 8; turn++) {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      system,
      tools,
      messages,
      output_config: { effort: "medium" },
      cache_control: { type: "ephemeral" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    stream.on("text", (delta) => send({ type: "text", delta }));
    const msg = await stream.finalMessage();

    if (msg.stop_reason === "refusal") { send({ type: "text", delta: "\n\nI can't help with that request." }); return; }
    const toolUses = msg.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (msg.stop_reason === "max_tokens" && toolUses.length) { send({ type: "error", message: "The reply was cut off. Try a shorter request." }); return; }
    if (!toolUses.length) return;

    messages.push({ role: "assistant", content: msg.content as Anthropic.Beta.BetaContentBlockParam[] });
    const results = await Promise.all(toolUses.map(async (tu) => {
      send({ type: "tool_start", id: tu.id, name: tu.name, input: tu.input });
      const r = await runTool(tu.name, tu.input, ctx);
      send({ type: "tool_end", id: tu.id, output: r.text.slice(0, 4000), isError: r.isError });
      if (r.action) send({ type: "action", action: r.action });
      return { type: "tool_result" as const, tool_use_id: tu.id, content: r.text.slice(0, 12000), is_error: r.isError || undefined };
    }));
    messages.push({ role: "user", content: results });
    send({ type: "text", delta: "\n\n" });
  }
}

/* ── Google Gemini (free tier) via its REST API ─────────────────────────── */

/** Tried in order: the free tier's models get overloaded (503) or rate-limited (429), and old ones get retired (404). */
/* Flash-Lite answers in 1-3s on the free tier; full Flash often queues for 30-70s, so it isn't used by default. */
const GEMINI_MODELS = [...new Set([process.env.GEMINI_MODEL || "gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"])];
const GEMINI_TIMEOUT_MS = 20000;

type GeminiPart = { text?: string; thought?: boolean; functionCall?: { id?: string; name: string; args?: Record<string, unknown> }; functionResponse?: unknown; thoughtSignature?: string };
type GeminiContent = { role: "user" | "model"; parts: GeminiPart[] };

/** Gemini accepts JSON Schema via `parametersJsonSchema`, minus a few keywords it doesn't know. */
function geminiSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(geminiSchema);
  if (!schema || typeof schema !== "object") return schema;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) if (k !== "$schema") out[k] = geminiSchema(v);
  return out;
}

async function withGemini(body: z.infer<typeof Body>, allowed: string[], ctx: { wallet: string | null }, send: (e: Event) => void) {
  send({ type: "mode", mode: "gemini" });
  const functionDeclarations = toolJsonSchemas(allowed).map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: geminiSchema(t.input_schema) }));
  const contents: GeminiContent[] = body.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  let m = 0; // index of the model that is answering; once one works, stay on it for the rest of the reply
  const call = async () => {
    for (let attempt = 0; ; attempt++) {
      const last = m === GEMINI_MODELS.length - 1;
      let res: Response;
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODELS[m])}:generateContent`, {
        signal: AbortSignal.timeout(last ? 45000 : GEMINI_TIMEOUT_MS),
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt(body, ctx) }] },
          contents,
          ...(functionDeclarations.length ? { tools: [{ functionDeclarations }] } : {}),
          generationConfig: { maxOutputTokens: 8192 },
        }),
        });
      } catch (e) {
        if (!last && e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) { m++; attempt = -1; continue; }
        if (e instanceof Error && e.name === "TimeoutError") throw new Error("The free AI is busy right now. Try again in a minute.");
        throw e;
      }
      const busy = res.status === 503 || res.status === 429 || res.status === 500;
      if ((busy || res.status === 404) && m < GEMINI_MODELS.length - 1) {
        if (busy && attempt === 0) { await new Promise((r) => setTimeout(r, 1200)); continue; } // one quick retry on the same model
        m++; attempt = -1; continue;
      }
      return res;
    }
  };

  for (let turn = 0; turn < 8; turn++) {
    const res = await call();
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      if (res.status === 429 || res.status === 503) throw new Error("The free AI is busy right now. Try again in a minute.");
      if (res.status === 400 && /API key/i.test(detail)) throw new Error("The Gemini key on the server is invalid.");
      if (res.status === 401 || res.status === 403) throw new Error("The Gemini key on the server is invalid or not allowed.");
      throw new Error(`AI error ${res.status}: ${detail.slice(0, 300)}`);
    }
    const data = (await res.json()) as { candidates?: { content?: GeminiContent; finishReason?: string }[]; promptFeedback?: { blockReason?: string } };
    const cand = data.candidates?.[0];
    if (!cand?.content?.parts?.length) {
      send({ type: "text", delta: data.promptFeedback?.blockReason || cand?.finishReason === "SAFETY" ? "I can't help with that request." : "I didn't get a reply. Please try again." });
      return;
    }
    const parts = cand.content.parts;
    const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("");
    if (text) send({ type: "text", delta: text });
    const calls = parts.filter((p) => p.functionCall).map((p) => p.functionCall!);
    if (!calls.length) return;

    // Send the model's turn back unchanged (it may carry thought signatures), then the tool results.
    contents.push({ role: "model", parts });
    const responses = await Promise.all(calls.map(async (c, i) => {
      const id = c.id || `g${turn}_${i}`;
      send({ type: "tool_start", id, name: c.name, input: c.args ?? {} });
      const r = await runTool(c.name, c.args ?? {}, ctx);
      send({ type: "tool_end", id, output: r.text.slice(0, 4000), isError: r.isError });
      if (r.action) send({ type: "action", action: r.action });
      return { functionResponse: { ...(c.id ? { id: c.id } : {}), name: c.name, response: r.isError ? { error: r.text.slice(0, 12000) } : { result: r.text.slice(0, 12000) } } };
    }));
    contents.push({ role: "user", parts: responses });
    if (text) send({ type: "text", delta: "\n\n" });
  }
}
