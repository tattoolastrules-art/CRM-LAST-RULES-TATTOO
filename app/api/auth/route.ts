import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { findByEmail, setPassword, getUsers } from "@/lib/users";
import { verifyPassword, signSession, verifySession } from "@/lib/auth";
import { permisosDe } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WEEK = 1000 * 60 * 60 * 24 * 7;

export async function GET() {
  const c = await cookies();
  const s = await verifySession(c.get("lr_session")?.value);
  if (!s) return NextResponse.json({ user: null });
  const { isOwnerEmail } = await import("@/lib/owner");
  const owner = await isOwnerEmail(s.email);
  return NextResponse.json({ user: { email: s.email, role: s.role, name: s.name, owner, permisos: await permisosDe(s.role) } });
}

export async function POST(req: Request) {
  const b = await req.json();

  if (b.action === "logout") {
    const r = NextResponse.json({ ok: true });
    r.cookies.delete("lr_session");
    return r;
  }

  // Primer acceso del admin: fija su contraseña si aún no tiene.
  if (b.action === "setup-admin") {
    // Solo mientras NINGÚN admin tenga contraseña (primer arranque). Después, un
    // admin con sesión le pone la clave a los demás desde Equipo: así nadie puede
    // "reclamar" una cuenta de admin vacía con solo saber el correo.
    const u = await findByEmail(b.email);
    const yaHayAdmin = (await getUsers()).some((x) => x.role === "admin" && x.passHash);
    if (!u || u.role !== "admin" || u.passHash || yaHayAdmin) {
      return NextResponse.json({ error: "No disponible" }, { status: 400 });
    }
    if (!b.password || b.password.length < 6) {
      return NextResponse.json({ error: "Mínimo 6 caracteres" }, { status: 400 });
    }
    await setPassword(u.id, b.password);
  }

  const user = await findByEmail(b.email);
  if (!user || !user.activo) return NextResponse.json({ error: "Usuario no encontrado o inactivo" }, { status: 401 });
  if (!user.passHash) {
    return NextResponse.json(
      { error: "sin_contraseña", needsSetup: user.role === "admin" },
      { status: 401 },
    );
  }
  if (!verifyPassword(b.password || "", user.passHash)) {
    return NextResponse.json({ error: "Contraseña incorrecta" }, { status: 401 });
  }

  const token = await signSession({ email: user.email, role: user.role, name: user.name, exp: Date.now() + WEEK });
  // owner va también aquí: sin él, el menú «Sistema» no salía hasta recargar la página
  const { isOwnerEmail } = await import("@/lib/owner");
  const owner = await isOwnerEmail(user.email);
  const r = NextResponse.json({ user: { email: user.email, role: user.role, name: user.name, owner, permisos: await permisosDe(user.role) } });
  r.cookies.set("lr_session", token, { httpOnly: true, sameSite: "lax", maxAge: WEEK / 1000, path: "/" });
  return r;
}
