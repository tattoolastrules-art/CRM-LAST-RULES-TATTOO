import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { exchangeCode } from "@/lib/google";
import { verifySession } from "@/lib/auth";
import { conectarDrive } from "@/lib/respaldo";
import { guardarEstudio } from "@/lib/gcal-estudio";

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

  // Calendario del estudio (lo conecta el administrador con la cuenta Google del estudio)
  if (state.startsWith("est.")) {
    const c = await cookies();
    const s = await verifySession(c.get("lr_session")?.value);
    if (!code || s?.role !== "admin" || c.get("g_est_state")?.value !== state) return NextResponse.redirect(new URL("/os?estudio=error", url.origin));
    try {
      const t = await exchangeCode(code);
      if (!t.refresh_token) return NextResponse.redirect(new URL("/os?estudio=error", url.origin));
      await guardarEstudio(t.refresh_token);
      const r = NextResponse.redirect(new URL("/os?estudio=ok", url.origin));
      r.cookies.delete("g_est_state");
      return r;
    } catch {
      return NextResponse.redirect(new URL("/os?estudio=error", url.origin));
    }
  }

  if (!code) {
    return NextResponse.redirect(new URL("/?gcal=error", url.origin));
  }
  // Anti-CSRF: el «state» tiene que coincidir con el que se guardó al iniciar la conexión
  const esperado = (await cookies()).get("g_cal_state")?.value;
  if (!esperado || state !== esperado) {
    return NextResponse.redirect(new URL("/?gcal=error", url.origin));
  }

  try {
    const tokens = await exchangeCode(code);
    if (tokens.error || !tokens.access_token) {
      return NextResponse.redirect(new URL("/?gcal=error", url.origin));
    }
    const res = NextResponse.redirect(new URL("/?gcal=connected", url.origin));
    res.cookies.delete("g_cal_state");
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
