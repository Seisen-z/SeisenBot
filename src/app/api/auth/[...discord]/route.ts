import { randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
const STATE_COOKIE = "discord_oauth_state";
const STATE_TTL = 600;

function cookieOptions(req: NextRequest) {
  const isSecure =
    process.env.NODE_ENV === "production" ||
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";
  return { path: "/", httpOnly: true, sameSite: "lax" as const, secure: isSecure };
}

function normalizeNextPath(raw?: string | null) {
  if (!raw) return "/";
  try {
    const path = decodeURIComponent(raw);
    if (!path.startsWith("/") || path.startsWith("//") || /[\\\x00-\x1f\x7f]/.test(path)) return "/";
    const target = new URL(path, "https://dashboard.invalid");
    return target.origin === "https://dashboard.invalid" ? target.pathname + target.search + target.hash : "/";
  } catch { return "/"; }
}

function isLocalHost(req: NextRequest) {
  return ["localhost", "127.0.0.1", "0.0.0.0", "[::1]"].includes(req.nextUrl.hostname.toLowerCase());
}

function resolveRedirectUri(req: NextRequest) {
  // Running locally: always come back to the local server, never the prod URL.
  if (isLocalHost(req)) return `${req.nextUrl.origin}/api/auth/discord/callback`;
  const raw = process.env.DISCORD_REDIRECT_URI?.trim();
  if (raw) {
    try {
      const url = new URL(raw);
      if (!["localhost", "127.0.0.1", "0.0.0.0"].includes(url.hostname.toLowerCase())) return raw;
    } catch { /* Use the current origin for local development. */ }
  }
  return `${req.nextUrl.origin}/api/auth/discord/callback`;
}

function finishCallback(req: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, req.url));
  response.cookies.set(STATE_COOKIE, "", { ...cookieOptions(req), maxAge: 0 });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ discord: string[] }> }) {
  const { discord } = await params;
  if (discord.length !== 2 || discord[0] !== "discord") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const action = discord[1];
  if (action === "login") {
    const state = randomBytes(32).toString("hex");
    const next = normalizeNextPath(req.nextUrl.searchParams.get("next"));
    const query = new URLSearchParams({ client_id: CLIENT_ID || "", redirect_uri: resolveRedirectUri(req),
      response_type: "code", scope: "identify guilds", state });
    const response = NextResponse.redirect(`https://discord.com/api/oauth2/authorize?${query}`);
    response.cookies.set(STATE_COOKIE, JSON.stringify({ state, next, issuedAt: Date.now() }),
      { ...cookieOptions(req), maxAge: STATE_TTL });
    response.headers.set("Cache-Control", "no-store");
    return response;
  }
  if (action === "callback") {
    let transaction: { state: string; next: string; issuedAt: number };
    try {
      transaction = JSON.parse(req.cookies.get(STATE_COOKIE)?.value || "null");
      const state = req.nextUrl.searchParams.get("state") || "";
      if (!transaction || !/^[a-f0-9]{64}$/.test(state) || !/^[a-f0-9]{64}$/.test(transaction.state)
        || !timingSafeEqual(Buffer.from(state), Buffer.from(transaction.state))
        || !Number.isFinite(transaction.issuedAt) || Date.now() < transaction.issuedAt
        || Date.now() - transaction.issuedAt > STATE_TTL * 1000) throw new Error("Invalid state");
    } catch { return finishCallback(req, "/login?error=invalid_state"); }
    const code = req.nextUrl.searchParams.get("code");
    if (!code || req.nextUrl.searchParams.has("error")) return finishCallback(req, "/login?error=auth_failed");
    try {
      if (!CLIENT_ID || !CLIENT_SECRET) throw new Error("OAuth configuration missing");
      const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "SeisenHubDashboard/1.0" },
        body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
          grant_type: "authorization_code", code, redirect_uri: resolveRedirectUri(req) }),
      });
      const tokens = await tokenRes.json();
      if (!tokenRes.ok || typeof tokens.access_token !== "string" || !tokens.access_token) throw new Error("Token exchange failed");
      const userRes = await fetch("https://discord.com/api/users/@me", {
        cache: "no-store", signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${tokens.access_token}`, "User-Agent": "SeisenHubDashboard/1.0" },
      });
      if (!userRes.ok) throw new Error("User validation failed");
      const user = await userRes.json();
      if (!/^\d+$/.test(String(user?.id || ""))) throw new Error("Invalid user");
      const expires = Number(tokens.expires_in);
      const maxAge = Number.isFinite(expires) && expires > 0 ? Math.min(Math.floor(expires), 604800) : 3600;
      const response = finishCallback(req, normalizeNextPath(transaction.next));
      response.cookies.set("session_token", tokens.access_token, { ...cookieOptions(req), maxAge });
      response.cookies.set("user_id", String(user.id), { ...cookieOptions(req), maxAge });
      return response;
    } catch { return finishCallback(req, "/login?error=auth_failed"); }
  }
  if (action === "logout") {
    const response = finishCallback(req, "/login");
    for (const name of ["session_token", "user_id"]) response.cookies.set(name, "", { ...cookieOptions(req), maxAge: 0 });
    return response;
  }
  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
