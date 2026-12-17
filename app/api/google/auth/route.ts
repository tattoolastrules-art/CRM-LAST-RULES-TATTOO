import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { authUrl, hasCreds } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!hasCreds()) {
    return NextResponse.json(
      { error: "Falta GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET en .env.local" },
      { status: 400 },
    );
  }
  // «state» aleatorio guardado en una cookie: el callback solo acepta la respuesta de este mismo navegador
  const state = "cal." + randomUUID();
  const res = NextResponse.redirect(authUrl(undefined, state));
  res.cookies.set("g_cal_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 600, path: "/" });
  return res;
}
