import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { agendaDelEquipo, quitarConexion, conectados } from "@/lib/gcal-equipo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function sesion() {
  const c = await cookies();
  return verifySession(c.get("lr_session")?.value);
}

// Agenda de todo el equipo (solo administrador). Los eventos privados salen como «Ocupado».
export async function GET() {
  const s = await sesion();
  if (!s || s.role !== "admin") return Response.json({ error: "Solo el administrador" }, { status: 403 });
  return Response.json({ personas: await agendaDelEquipo() });
}

// Cada persona puede dejar de compartir su agenda; el administrador puede quitar a cualquiera.
export async function DELETE(req: Request) {
  const s = await sesion();
  if (!s) return Response.json({ error: "no_autorizado" }, { status: 403 });
  const email = (new URL(req.url).searchParams.get("email") || s.email).toLowerCase();
  if (email !== s.email.toLowerCase() && s.role !== "admin") return Response.json({ error: "no_autorizado" }, { status: 403 });
  await quitarConexion(email);
  return Response.json({ ok: true });
}

// ¿Yo ya comparto mi agenda con el equipo?
export async function HEAD() {
  const s = await sesion();
  const ok = !!s && !!(await conectados())[s.email.toLowerCase()];
  return new Response(null, { status: ok ? 200 : 204 });
}
