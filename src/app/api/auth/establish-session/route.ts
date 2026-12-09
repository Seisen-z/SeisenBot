import { NextResponse } from "next/server";

// Sessions are established only by the nonce-validated OAuth callback.
export async function POST() {
  return NextResponse.json({ error: "Start a new Discord login" },
    { status: 410, headers: { "Cache-Control": "no-store" } });
}
