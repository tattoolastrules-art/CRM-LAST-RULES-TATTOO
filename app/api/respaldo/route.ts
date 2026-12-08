import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { estadoPublico, respaldar } from "@/lib/respaldo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function admin() {
  const c = await cookies();
  const s = await verifySession(c.get("lr_session")?.value);
  return s && s.role === "admin" ? s : null;
}

// Estado de los respaldos en Drive (solo administradores).
export async function GET() {
  if (!(await admin())) return Response.json({ error: "Solo el administrador" }, { status: 403 });
  return Response.json(await estadoPublico());
}

// "Respaldar ahora": respaldo completo + archivos nuevos.
export async function POST() {
  if (!(await admin())) return Response.json({ error: "Solo el administrador" }, { status: 403 });
  const r = await respaldar({ forzar: true, segundos: 240 });
  return Response.json({ ...r, estado: await estadoPublico() }, { status: r.ok ? 200 : 500 });
}
