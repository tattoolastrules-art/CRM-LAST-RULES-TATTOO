import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifySession } from "@/lib/auth";
import { authUrl, hasCreds, DRIVE_SCOPE } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Abre Google para dar permiso de guardar los respaldos en Drive (solo administradores).
export async function GET() {
  const c = await cookies();
  const s = await verifySession(c.get("lr_session")?.value);
  if (!s || s.role !== "admin") return new Response("Solo el administrador", { status: 403 });
  if (!hasCreds()) return new Response("Falta GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET", { status: 400 });
  const nonce = crypto.randomBytes(16).toString("hex");
  const r = NextResponse.redirect(authUrl(DRIVE_SCOPE, `drive.${nonce}`));
  r.cookies.set("g_drive_state", nonce, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return r;
}
