import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { verifySession } from "@/lib/auth";
import { authUrl, hasCreds } from "@/lib/google";
import { estado, desconectarEstudio } from "@/lib/gcal-estudio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function admin() {
  const c = await cookies();
  const s = await verifySession(c.get("lr_session")?.value);
  return s && s.role === "admin" ? s : null;
}

// ?conectar=1 → inicia la conexión de la cuenta Google del estudio; si no, informa el estado.
export async function GET(req: Request) {
  if (!(await admin())) return Response.json({ error: "Solo el administrador" }, { status: 403 });
  if (new URL(req.url).searchParams.get("conectar") === "1") {
    if (!hasCreds()) return Response.json({ error: "Falta GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET" }, { status: 400 });
    const state = "est." + randomUUID();
    const res = NextResponse.redirect(authUrl(undefined, state));
    res.cookies.set("g_est_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 600, path: "/" });
    return res;
  }
  const e = await estado();
  return Response.json({ conectado: !!e.rt, calendario: !!e.calId, desde: e.desde || null, configurado: hasCreds() });
}

export async function DELETE() {
  if (!(await admin())) return Response.json({ error: "Solo el administrador" }, { status: 403 });
  await desconectarEstudio();
  return Response.json({ ok: true });
}
