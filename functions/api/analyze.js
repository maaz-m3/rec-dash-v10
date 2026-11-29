
/**
 * TalentLens Cloudflare Pages Function
 * Route: /api/analyze
 *
 * Required secret: GEMINI_API_KEY
 * Optional variable: GEMINI_MODEL
 */

const DEFAULT_MODEL = "gemini-3.8-flash";
const MAX_REQUEST_BYTES = 18 * 1024 * 1024;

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

  if (
    !payload ||
    !Array.isArray(payload.contents) ||
    payload.contents.length === 0
  ) {
    return json({
      error: "The request is missing Gemini contents.",
      code: "INVALID_GEMINI_PAYLOAD"
    }, 400);
  }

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

  try {
    upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(payload)
    });
  } catch (err) {
    return json({
      error: "Could not connect to the Gemini API.",
      code: "GEMINI_NETWORK_ERROR",
      detail: String(err && err.message || err)
    }, 502);
  }

  const responseText = await upstream.text();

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
      : 502);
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
    }, 502);
  }

  return json(responseData, 200);
}
