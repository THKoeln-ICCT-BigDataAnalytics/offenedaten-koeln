// Cloudflare Worker: CORS-Proxy zwischen der GitHub-Pages-App und der KI:connect.nrw-API.
// Deployt unter https://offenedaten-koeln.leonard-traeger.workers.dev
//
// - Leitet nur die zwei Endpunkte und Modelle weiter, die die App nutzt.
// - Reicht den API-Key des Nutzers (Authorization-Header) unverändert durch.
// - Optionaler Demo-Modus für Vorführungen: Schickt die App keinen Key mit, nutzt der
//   Worker einen temporären Key, aber nur bis zu einem festgelegten Ablaufzeitpunkt.
//   Einrichten im Cloudflare-Dashboard unter Worker > Settings > Variables and Secrets:
//     DEMO_API_KEY         Typ "Secret": der temporäre KI:connect-API-Key
//     DEMO_KEY_EXPIRES_AT  Typ "Text":   Ablaufzeitpunkt, z. B. 2026-12-05T18:00:00+01:00
//   Ohne gültigen Ablaufzeitpunkt (oder danach) bleibt der Demo-Modus aus.
//   Nach der Vorführung DEMO_API_KEY wieder löschen.
// - Antwortet nur Browsern von den erlaubten Origins mit CORS-Headern.
// - Protokolliert weder Header noch Inhalte (der API-Key steht im Header).

const UPSTREAM = "https://chat.kiconnect.nrw";

const ALLOWED_ORIGINS = new Set([
  "https://thkoeln-icct-bigdataanalytics.github.io",
  // "http://localhost:5173", // nur einkommentieren, um den Worker lokal zu testen
]);

const ALLOWED_PATHS = new Set(["/api/v1/embeddings", "/api/v1/chat/completions"]);

const ALLOWED_MODELS = new Set(["qwen-qwen3-embedding-8b", "mistralai-mistral-small-4-119b-2603"]);

// Reranker-Anfragen enthalten bis zu Top-K Beschreibungen; 512 KB reichen großzügig.
const MAX_BODY_BYTES = 512 * 1024;

export default {
  async fetch(request, env = {}) {
    const origin = request.headers.get("Origin") || "";
    if (!ALLOWED_ORIGINS.has(origin)) {
      return new Response("Forbidden", { status: 403 });
    }

    const cors = corsHeaders(origin);
    const { pathname } = new URL(request.url);

    // Preflight: der Browser fragt vor dem POST, ob Authorization/Content-Type erlaubt sind.
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405, cors);
    }
    if (!ALLOWED_PATHS.has(pathname)) {
      return jsonResponse({ error: "Not found" }, 404, cors);
    }

    // Eigener Key des Nutzers hat Vorrang; sonst ggf. der temporäre Demo-Key.
    let authorization = request.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) {
      if (!demoModeActive(env)) {
        return jsonResponse({ error: "Missing API key" }, 401, cors);
      }
      authorization = `Bearer ${env.DEMO_API_KEY}`;
    }

    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) {
      return jsonResponse({ error: "Request too large" }, 413, cors);
    }

    let model;
    try {
      model = JSON.parse(body).model;
    } catch {
      return jsonResponse({ error: "Invalid JSON" }, 400, cors);
    }
    if (!ALLOWED_MODELS.has(model)) {
      return jsonResponse({ error: "Model not allowed" }, 400, cors);
    }

    let upstream;
    try {
      upstream = await fetch(UPSTREAM + pathname, {
        method: "POST",
        headers: {
          Authorization: authorization,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body,
      });
    } catch {
      return jsonResponse({ error: "KI:connect API not reachable" }, 502, cors);
    }

    // Status und Inhalt der API unverändert zurückgeben, ergänzt um die CORS-Header.
    const headers = new Headers(cors);
    headers.set("Content-Type", upstream.headers.get("Content-Type") || "application/json");
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};

function demoModeActive(env) {
  if (!env.DEMO_API_KEY) return false;
  const expiresAt = Date.parse(env.DEMO_KEY_EXPIRES_AT || "");
  return Number.isFinite(expiresAt) && Date.now() < expiresAt;
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}
