import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { exchangeCode } from "@/lib/google";
import { verifySession } from "@/lib/auth";
import { conectarDrive } from "@/lib/respaldo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") || "";

  // Permiso de Drive para los respaldos (lo pidió un admin desde Sistema)
  if (state.startsWith("drive.")) {
    const c = await cookies();
    const s = await verifySession(c.get("lr_session")?.value);
    const ok = code && s?.role === "admin" && c.get("g_drive_state")?.value === state.slice(6);
    if (!ok) return NextResponse.redirect(new URL("/os?drive=error", url.origin));
    try {
      const t = await exchangeCode(code);
      if (!t.refresh_token || !t.access_token) return NextResponse.redirect(new URL("/os?drive=error", url.origin));
      await conectarDrive(t.refresh_token, t.access_token);
      const r = NextResponse.redirect(new URL("/os?drive=ok", url.origin));
      r.cookies.delete("g_drive_state");
      return r;
    } catch {
      return NextResponse.redirect(new URL("/os?drive=error", url.origin));
    }
  }

  if (!code) {
    return NextResponse.redirect(new URL("/?gcal=error", url.origin));
  }

  try {
    const tokens = await exchangeCode(code);
    if (tokens.error || !tokens.access_token) {
      return NextResponse.redirect(new URL("/?gcal=error", url.origin));
    }
    const res = NextResponse.redirect(new URL("/?gcal=connected", url.origin));
    res.cookies.set("g_at", tokens.access_token, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: tokens.expires_in ?? 3600,
      path: "/",
    });
    if (tokens.refresh_token) {
      res.cookies.set("g_rt", tokens.refresh_token, {
        httpOnly: true,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 60, // 60 días
        path: "/",
      });
    }
    return res;
  } catch {
    return NextResponse.redirect(new URL("/?gcal=error", url.origin));
  }
}
