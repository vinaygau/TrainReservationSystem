const { createHash, createHmac, randomBytes } = require("node:crypto");

const API_BASE = "https://ir.railcore.tech/v1";
const recentRequests = new Map();
const ONE_MINUTE = 60_000;

function reply(res, status, body) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.status(status).json(body);
}

function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function validateTrain(value) {
  return typeof value === "string" && /^[A-Z0-9]{4,6}$/i.test(value);
}

function rateLimit(req, res) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const ip = forwarded || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const previous = recentRequests.get(ip) || [];
  const current = previous.filter((time) => now - time < ONE_MINUTE);
  if (current.length >= 30) {
    res.setHeader("Retry-After", "60");
    reply(res, 429, { success: false, error: { code: "APP_RATE_LIMITED", message: "Too many requests. Please wait a minute and try again." } });
    return false;
  }
  current.push(now);
  recentRequests.set(ip, current);
  return true;
}

function buildQuery(params) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  }
  return query;
}

function signedHeaders(method, path, query, key, signingSecret) {
  const headers = { "X-RailCore-Key": key, Accept: "application/json" };
  if (!signingSecret) return headers;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = randomBytes(16).toString("hex");
  const bodyHash = createHash("sha256").update("").digest("hex");
  const payload = [method, path, query, bodyHash, timestamp, nonce].join("\n");
  const signature = createHmac("sha256", signingSecret).update(payload).digest("base64");
  headers["X-RailCore-Timestamp"] = timestamp;
  headers["X-RailCore-Nonce"] = nonce;
  headers["X-RailCore-Signature"] = signature;
  return headers;
}

function requestSpec(query) {
  const action = query.action;
  const train = String(query.train || "").toUpperCase();

  if (action === "stations") {
    const q = String(query.q || "").trim();
    if (q.length < 2 || q.length > 80) return { error: [400, "INVALID_STATION_QUERY", "Enter at least two characters to search stations."] };
    const params = buildQuery({ q, limit: Math.max(1, Math.min(10, Number(query.limit) || 7)) });
    return { path: "/stations/search", params };
  }

  if (action === "search") {
    const from = String(query.from || "").toUpperCase();
    const to = String(query.to || "").toUpperCase();
    if (!/^[A-Z0-9]{2,8}$/.test(from) || !/^[A-Z0-9]{2,8}$/.test(to) || from === to || !validDate(query.date)) {
      return { error: [400, "INVALID_JOURNEY", "Choose two valid station codes and a valid journey date."] };
    }
    const params = buildQuery({ from, to, date: query.date, quota: ["GN", "TQ"].includes(query.quota) ? query.quota : "GN", match: query.match === "city" ? "city" : "station" });
    return { path: "/journeys/search", params };
  }

  if (["schedule", "coach", "live"].includes(action)) {
    if (!validateTrain(train)) return { error: [400, "INVALID_TRAIN_NUMBER", "Enter a valid 4–6 character train number."] };
    if (action === "schedule") return { path: `/trains/${encodeURIComponent(train)}/schedule`, params: buildQuery({ include_intermediate: "true" }) };
    if (action === "coach") return { path: `/trains/${encodeURIComponent(train)}/coach-position`, params: buildQuery({}) };
    if (!validDate(query.date)) return { error: [400, "INVALID_RUN_DATE", "Choose a valid run date."] };
    return { path: `/trains/${encodeURIComponent(train)}/live`, params: buildQuery({ date: query.date }) };
  }

  if (action === "availability") {
    const from = String(query.from || "").toUpperCase();
    const to = String(query.to || "").toUpperCase();
    const travelClass = String(query.class || "").toUpperCase();
    if (!validateTrain(train) || !/^[A-Z0-9]{2,8}$/.test(from) || !/^[A-Z0-9]{2,8}$/.test(to) || from === to || !validDate(query.date) || !/^[A-Z0-9]{2,4}$/.test(travelClass)) {
      return { error: [400, "INVALID_AVAILABILITY_QUERY", "The train, route, class, or journey date is invalid."] };
    }
    const params = buildQuery({ train_number: train, from, to, date: query.date, class: travelClass, quota: ["GN", "TQ"].includes(query.quota) ? query.quota : "GN" });
    return { path: "/availability/seats", params };
  }

  return { error: [400, "UNKNOWN_ACTION", "That railway data operation is not available."] };
}

const publicError = (status, code) => {
  const messages = {
    INVALID_API_KEY: "The RailCore key is invalid or revoked. Check the server environment variable.",
    API_KEY_DISABLED: "The RailCore key is disabled.",
    API_KEY_EXPIRED: "The RailCore key has expired.",
    SIGNATURE_INVALID: "This RailCore plan requires a signing secret. Configure RAILCORE_HMAC_SECRET on the server.",
    SCOPE_MISSING: "The RailCore key does not include permission for this data.",
    PLAN_ENDPOINT_DISABLED: "This operation is not included in the current RailCore plan.",
    CREDITS_EXHAUSTED: "The RailCore request allowance is exhausted.",
    RATE_LIMITED: "RailCore is rate limiting requests. Please wait and try again.",
    NO_TRAINS_FOUND: "No trains were found for this station pair and date.",
    TRAIN_NOT_FOUND: "The provider could not find that train.",
    UPSTREAM_UNAVAILABLE: "RailCore's railway data source is temporarily unavailable.",
    UPSTREAM_TIMEOUT: "Railway data took too long to respond. Try again shortly.",
  };
  return { success: false, error: { code: code || "RAILCORE_ERROR", message: messages[code] || (status >= 500 ? "Railway data is temporarily unavailable." : "Railway data request was rejected.") } };
};

module.exports = async function railcore(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return reply(res, 405, { success: false, error: { code: "METHOD_NOT_ALLOWED", message: "Use GET for railway information." } });
  }
  if (!rateLimit(req, res)) return;

  const key = process.env.RAILCORE_KEY;
  if (!key) return reply(res, 503, { success: false, error: { code: "RAILCORE_NOT_CONFIGURED", message: "Live railway search is not configured yet. Set RAILCORE_KEY in the server environment." } });

  const spec = requestSpec(req.query || {});
  if (spec.error) {
    const [status, code, message] = spec.error;
    return reply(res, status, { success: false, error: { code, message } });
  }

  const query = spec.params.toString();
  const url = `${API_BASE}${spec.path}${query ? `?${query}` : ""}`;
  try {
    const upstream = await fetch(url, {
      method: "GET",
      headers: signedHeaders("GET", `/v1${spec.path}`, query, key, process.env.RAILCORE_HMAC_SECRET),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const body = await upstream.json().catch(() => ({}));
    if (!upstream.ok || body.success === false) {
      const code = body.error?.code || body.code;
      return reply(res, upstream.status, publicError(upstream.status, code));
    }
    const remaining = upstream.headers.get("x-railcore-credits-remaining");
    const requestId = upstream.headers.get("x-railcore-request-id");
    if (remaining) res.setHeader("X-RailCore-Credits-Remaining", remaining);
    if (requestId) res.setHeader("X-RailCore-Request-ID", requestId);
    return reply(res, 200, body);
  } catch (error) {
    const timeout = error?.name === "TimeoutError" || error?.name === "AbortError";
    return reply(res, 503, { success: false, error: { code: timeout ? "UPSTREAM_TIMEOUT" : "UPSTREAM_UNAVAILABLE", message: timeout ? "Railway data took too long to respond. Try again shortly." : "Railway data is temporarily unavailable." } });
  }
};
