// Bridge between The Legendary Twelve and Claude.
// Holds the API key as a Cloudflare secret so it never appears in the public app.
// Secrets: ANTHROPIC_API_KEY, APP_PASSCODE
import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-opus-5-6";
const MAX_CHARS = 60000;

const obj = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: "string" };
const lookup = { type: "array", items: obj({ source: str, query: str }) };
const SCHEMAS = {
  chat: obj({
    reply: str,
    facts: { type: "array", items: str },
    taught: { anyOf: [obj({ title: str, text: str }), { type: "null" }] },
    lookup,
  }),
  group: obj({ messages: { type: "array", items: obj({ who: str, text: str }) }, lookup }),
};

// Any site may call this, because the passcode (not the web address) is what protects it.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};
const send = (status, body) => Response.json(body, { status, headers: CORS });
const fail = (status, error) => send(status, { error });

async function samePasscode(given, wanted) {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([given, wanted].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s))));
  return crypto.subtle.timingSafeEqual(a, b);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "POST") return fail(405, "The bridge is running. Put this address in the app.");
    if (!env.ANTHROPIC_API_KEY || !env.APP_PASSCODE) return fail(500, "The bridge is missing ANTHROPIC_API_KEY or APP_PASSCODE in Cloudflare.");

    // Counted before the passcode check, so guessing is limited too.
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!(await env.LIMIT.limit({ key: ip })).success) return fail(429, "Too many messages in a minute. Wait a moment.");
    const given = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
    if (!(await samePasscode(given, env.APP_PASSCODE))) return fail(401, "Wrong passcode.");
    if (!(await env.LIMIT.limit({ key: "everyone" })).success) return fail(429, "Too many messages in a minute. Wait a moment.");

    let body;
    try { body = await request.json(); } catch { return fail(400, "Bad request."); }
    const { kind, system, user } = body || {};
    if (!Object.hasOwn(SCHEMAS, kind) || typeof system !== "string" || typeof user !== "string" || !user) return fail(400, "Bad request.");
    if (system.length + user.length > MAX_CHARS) return fail(413, "That message is too long.");

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, timeout: 60_000, maxRetries: 1 });
    try {
      const msg = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 8000,
        system,
        messages: [{ role: "user", content: user }],
        output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMAS[kind] } },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
      if (msg.stop_reason !== "end_turn") return fail(502, "Claude didn’t finish that answer (" + msg.stop_reason + ").");
      const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      return send(200, JSON.parse(text));
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) return fail(502, "The Claude API key was rejected. Check ANTHROPIC_API_KEY in Cloudflare.");
      if (e instanceof Anthropic.RateLimitError) return fail(429, "Claude is rate limited right now. Try again in a minute.");
      if (e instanceof Anthropic.APIConnectionError) return fail(504, "Claude took too long to answer.");
      if (e instanceof Anthropic.APIError) {
        console.error("claude", e.status, e.message);
        return fail(502, /credit balance/i.test(e.message) ? "The Claude API account is out of credit." : "Claude returned an error (" + e.status + ").");
      }
      console.error("bridge", e);
      return fail(502, "Claude’s answer couldn’t be read.");
    }
  },
};
