
/**
 * TalentLens Cloudflare Pages Function
 * Route: /api/analyze
 *
 * Required secret: GEMINI_API_KEY
 * Optional variable: GEMINI_MODEL
 */

const DEFAULT_MODEL = "gemini-3.8-flash";
const MAX_REQUEST_BYTES = 18 * 1024 * 1024;
const MAX_PARTS = 201;   // the prompt plus a label and an image for up to 100 CVs
const IMAGE_MIME = /^image\/(jpeg|png|webp)$/;
// must match the first words of buildPrompt() in js/03-ai-analysis.js; anything else is not a TalentLens screening
const PROMPT_PREFIX = "You are a rigorous, evidence-led recruitment assessment assistant inside TalentLens.";

// Only a TalentLens screening request is forwarded to Gemini: one user message, text and image parts only,
// the TalentLens prompt first, and the TalentLens response schema. Model, temperature and every other
// setting are fixed here, so the key cannot be used for anything else through this route.
export function checkPayload(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return "The request must be a JSON object.";
  const extra = Object.keys(p).filter(k => !["contents", "generationConfig"].includes(k));
  if (extra.length) return `Unsupported fields: ${extra.join(", ")}.`;
  if (!Array.isArray(p.contents) || p.contents.length !== 1) return "Exactly one content block is expected.";
  const c = p.contents[0];
  if (!c || c.role !== "user" || !Array.isArray(c.parts) || !c.parts.length || c.parts.length > MAX_PARTS) return `The content block must be a user message with 1 to ${MAX_PARTS} parts.`;
  const first = c.parts[0];
  if (!first || typeof first.text !== "string" || !first.text.startsWith(PROMPT_PREFIX)) return "This endpoint only runs TalentLens screenings.";
  for (const part of c.parts) {
    const keys = Object.keys(part || {});
    if (keys.length === 1 && keys[0] === "text" && typeof part.text === "string") continue;
    if (keys.length === 1 && keys[0] === "inlineData" && part.inlineData && IMAGE_MIME.test(String(part.inlineData.mimeType)) && typeof part.inlineData.data === "string" && Object.keys(part.inlineData).length === 2) continue;
    return "Only text parts and JPEG, PNG or WebP image parts are allowed.";
  }
  const schema = p.generationConfig && p.generationConfig.responseSchema;
  if (!schema || schema.type !== "OBJECT" || !schema.properties || !schema.properties.candidates) return "The TalentLens response schema is missing.";
  return "";
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function errorMessage(value) {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch (_) {
    return "Unknown upstream error";
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method.toUpperCase();

  // Frontend health check
  if (method === "GET") {
    return json({
      ok: true,
      configured: Boolean(env.GEMINI_API_KEY),
      provider: "Gemini",
      model: env.GEMINI_MODEL || DEFAULT_MODEL,
      route: "/api/analyze"
    });
  }

  if (method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400"
      }
    });
  }

  if (method === "POST") {   // a browser on another site cannot call this route with a visitor's session
    const origin = request.headers.get("Origin");
    if (origin) {
      let same = false;
      try { same = new URL(origin).host === new URL(request.url).host; } catch (_) {}
      if (!same) return json({ error: "Requests from other sites are not allowed.", code: "FORBIDDEN_ORIGIN" }, 403);
    }
  }

  if (method !== "POST") {
    return json(
      { error: "Method not allowed. Use POST." },
      405,
      { Allow: "GET, POST, OPTIONS" }
    );
  }

  const apiKey = env.GEMINI_API_KEY;

  if (!apiKey) {
    return json({
      error: "Gemini API key is not configured.",
      code: "MISSING_GEMINI_API_KEY",
      hint: "Add GEMINI_API_KEY under Cloudflare Pages > Settings > Variables and Secrets, then redeploy."
    }, 500);
  }

  const contentLength = Number(
    request.headers.get("content-length") || 0
  );

  if (contentLength > MAX_REQUEST_BYTES) {
    return json({
      error: "Request is too large. Reduce the number or size of CV page images.",
      code: "REQUEST_TOO_LARGE"
    }, 413);
  }

  let payload;

  try {
    const raw = await request.text();

    if (
      new TextEncoder().encode(raw).byteLength >
      MAX_REQUEST_BYTES
    ) {
      return json({
        error: "Request is too large.",
        code: "REQUEST_TOO_LARGE"
      }, 413);
    }

    payload = JSON.parse(raw);
  } catch (_) {
    return json({
      error: "Request body must contain valid JSON.",
      code: "INVALID_JSON"
    }, 400);
  }

  const problem = checkPayload(payload);
  if (problem) {
    return json({ error: problem, code: "INVALID_TALENTLENS_PAYLOAD" }, 400);
  }
  const upstreamBody = {
    contents: payload.contents,
    generationConfig: { temperature: 0.1, responseMimeType: "application/json", responseSchema: payload.generationConfig.responseSchema }
  };

  const model = String(
    env.GEMINI_MODEL || DEFAULT_MODEL
  ).trim();

  if (!/^[a-zA-Z0-9._-]+$/.test(model)) {
    return json({
      error: "Invalid GEMINI_MODEL configuration.",
      code: "INVALID_MODEL_CONFIG"
    }, 500);
  }

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let upstream;
  const t0 = Date.now();
  const timing = () => {   // how long Gemini took: in the Cloudflare logs and in a response header the app records
    const ms = Date.now() - t0;
    return { ms, headers: { "X-Gemini-Ms": String(ms), "Server-Timing": `gemini;dur=${ms}` } };
  };
  const logCall = (ms, status) => console.log(JSON.stringify({ event: "gemini_call", ms, status, model, parts: payload.contents[0].parts.length }));

  try {
    upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(upstreamBody)
    });
  } catch (err) {
    logCall(timing().ms, "network_error");
    return json({
      error: "Could not connect to the Gemini API.",
      code: "GEMINI_NETWORK_ERROR",
      detail: String(err && err.message || err)
    }, 502);
  }

  const responseText = await upstream.text();
  const t = timing();
  logCall(t.ms, upstream.status);

  let responseData;

  try {
    responseData = responseText
      ? JSON.parse(responseText)
      : {};
  } catch (_) {
    responseData = {
      raw: responseText.slice(0, 1500)
    };
  }

  if (!upstream.ok) {
    const upstreamMessage =
      responseData?.error?.message ||
      responseData?.message ||
      responseData?.raw ||
      `Gemini returned HTTP ${upstream.status}`;

    return json({
      error: "Gemini API request failed.",
      code: "GEMINI_UPSTREAM_ERROR",
      upstreamStatus: upstream.status,
      detail: errorMessage(upstreamMessage),
      model
    }, upstream.status >= 400 && upstream.status < 600
      ? upstream.status
      : 502, t.headers);
  }

  if (
    !responseData ||
    !Array.isArray(responseData.candidates)
  ) {
    return json({
      error: "Gemini returned an unexpected response format.",
      code: "INVALID_GEMINI_RESPONSE",
      detail: JSON.stringify(responseData).slice(0, 1200),
      model
    }, 502, t.headers);
  }

  return json(responseData, 200, t.headers);
}
