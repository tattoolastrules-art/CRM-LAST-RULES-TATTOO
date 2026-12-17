// Roles y permisos. El administrador crea roles nuevos y enciende o apaga lo que cada uno puede usar.
// «admin» siempre puede todo (no se edita). «artista» (Atención de chats) y «tatuador» vienen de fábrica
// pero se pueden ajustar. Los permisos se revisan en el servidor (verifyPerm) y en el menú.
import { cookies } from "next/headers";
import { loadJSON, saveJSON } from "./store";
import { verifySession, type Session } from "./auth";

export const PERMISOS = [
  { id: "omni", label: "Chats (Omnicanal)", ayuda: "Ver y responder WhatsApp, Instagram y Messenger" },
  { id: "reservas", label: "Reservas", ayuda: "Ver y mover las reservas de la web" },
  { id: "crm", label: "CRM", ayuda: "Tablero del embudo de ventas" },
  { id: "agenda", label: "Ver la Agenda", ayuda: "Entrar a la Agenda y ver las citas" },
  { id: "agenda_todas", label: "Ver la agenda de todos", ayuda: "Apagado: solo ve las citas del tatuador que sea" },
  { id: "agenda_editar", label: "Agendar y editar citas", ayuda: "Crear, cambiar y borrar citas" },
  { id: "planner", label: "Planner", ayuda: "Calendario de contenido y redes" },
  { id: "sitio", label: "Sitio web", ayuda: "Editar la página pública" },
  { id: "funciones", label: "Funciones", ayuda: "Funciones y ayudas del sistema" },
  { id: "flujos", label: "Flujos", ayuda: "Ver los flujos del auto-respondedor" },
] as const;
export type PermisoId = (typeof PERMISOS)[number]["id"];

export interface Rol { id: string; nombre: string; permisos: Record<string, boolean>; fijo?: boolean }

const todos = (v: boolean) => Object.fromEntries(PERMISOS.map((p) => [p.id, v]));
const SEED: Rol[] = [
  { id: "admin", nombre: "Administrador", permisos: todos(true), fijo: true },
  { id: "artista", nombre: "Atención de chats", permisos: todos(true) },
  { id: "tatuador", nombre: "Tatuador", permisos: { ...todos(false), agenda: true } },
];

export async function getRoles(): Promise<Rol[]> {
  const g = await loadJSON<Rol[]>("roles", SEED);
  // el administrador siempre existe y siempre puede todo
  return [SEED[0], ...g.filter((r) => r.id !== "admin")];
}
export async function guardarRoles(r: Rol[]) {
  await saveJSON("roles", r.filter((x) => x.id !== "admin"));
}

/** Permisos efectivos de un rol (admin: todos; rol que ya no existe: ninguno). */
export async function permisosDe(rolId: string): Promise<Record<string, boolean>> {
  if (rolId === "admin") return todos(true);
  const r = (await getRoles()).find((x) => x.id === rolId);
  return r ? { ...todos(false), ...r.permisos } : todos(false);
}

/** Sesión válida cuyo rol tiene el permiso pedido (o null). */
export async function verifyPerm(perm: PermisoId): Promise<(Session & { permisos: Record<string, boolean> }) | null> {
  const c = await cookies();
  const s = await verifySession(c.get("lr_session")?.value);
  if (!s) return null;
  const permisos = await permisosDe(s.role);
  return permisos[perm] ? { ...s, permisos } : null;
}
