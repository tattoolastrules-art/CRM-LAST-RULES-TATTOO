import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { getRoles, guardarRoles, PERMISOS, type Rol } from "@/lib/roles";
import { getUsers } from "@/lib/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function admin() {
  const c = await cookies();
  const s = await verifySession(c.get("lr_session")?.value);
  return s && s.role === "admin" ? s : null;
}

// Lista de roles con sus permisos (solo administrador)
export async function GET() {
  if (!(await admin())) return Response.json({ error: "Solo el administrador" }, { status: 403 });
  return Response.json({ roles: await getRoles(), permisos: PERMISOS });
}

// upsert: crea o edita un rol · delete: borra un rol creado (no los de fábrica ni uno con usuarios)
export async function POST(req: Request) {
  if (!(await admin())) return Response.json({ error: "Solo el administrador" }, { status: 403 });
  const b = await req.json();
  const roles = (await getRoles()).filter((r) => r.id !== "admin");
  if (b.action === "upsert" && b.rol) {
    const nombre = String(b.rol.nombre || "").trim().slice(0, 40);
    if (!nombre) return Response.json({ error: "Ponle un nombre al rol" }, { status: 400 });
    const id = String(b.rol.id || "").trim() || "r" + Math.random().toString(36).slice(2, 8);
    if (id === "admin") return Response.json({ error: "El rol Administrador no se edita" }, { status: 400 });
    const permisos = Object.fromEntries(PERMISOS.map((p) => [p.id, !!b.rol.permisos?.[p.id]]));
    const i = roles.findIndex((r) => r.id === id);
    const nuevo: Rol = { id, nombre, permisos };
    if (i >= 0) roles[i] = nuevo; else roles.push(nuevo);
    await guardarRoles(roles);
  } else if (b.action === "delete" && b.id) {
    if (["admin", "artista", "tatuador"].includes(String(b.id))) return Response.json({ error: "Los roles de fábrica no se borran (sí se pueden ajustar)" }, { status: 400 });
    if ((await getUsers()).some((u) => u.role === b.id)) return Response.json({ error: "Hay usuarios con este rol: cámbialos de rol primero" }, { status: 400 });
    await guardarRoles(roles.filter((r) => r.id !== b.id));
  } else return Response.json({ error: "acción inválida" }, { status: 400 });
  return Response.json({ roles: await getRoles(), permisos: PERMISOS });
}
