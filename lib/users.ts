// Usuarios del sistema (login + roles). Almacén JSON data/users.json.
// Roles: "admin" (control total) · "artista" (atención de chats: sin usuarios ni claves) ·
// "tatuador" (solo ve la Agenda: no entra a chats, reservas ni nada más).
// Migrable a Neon después.

import crypto from "crypto";
import { hashPassword } from "./auth";
import { loadJSON, saveJSON } from "./store";
import { getRoles } from "./roles";
import { getContent } from "./content";

export type Role = string; // «admin», «artista», «tatuador» o el id de un rol creado en la pestaña Roles
export interface User {
  id: string; email: string; name: string; role: Role; passHash: string; activo: boolean;
  agendaEmail?: string; // correo de Google al que le llega su agenda (invitación a sus citas)
  maestroId?: string; // para el rol «tatuador»: cuál tatuador del Sitio es (solo ve sus citas)
}

// Sin contraseña al inicio: cada quien la define (el admin en el primer acceso,
// y luego el admin asigna las de los artistas).
const SEED: User[] = [
  { id: "chato", email: "chato@lastrulestattoo.com", name: "Chato (PRODY-G)", role: "admin", passHash: "", activo: true },
  { id: "alejandro", email: "alejandro@lastrulestattoo.com", name: "Alejandro Martín", role: "admin", passHash: "", activo: true },
  { id: "jose", email: "jose@lastrulestattoo.com", name: "José Méndez", role: "artista", passHash: "", activo: true },
];

function save(u: User[]) {
  return saveJSON("users", u);
}

export async function getUsers(): Promise<User[]> {
  const users = await loadJSON("users", SEED);
  if (migrado) return users;
  migrado = true;
  return migrarRolesV1(users).catch(() => users);
}

// Migración única (18-dic-2026, pedido de Chato): solo Yami y Gabriel son «Atención de chats»; todos los
// demás usuarios que no son administrador pasan a «Tatuador» (solo su agenda) y, si su nombre coincide con
// un solo tatuador del Sitio, quedan ligados a él. Alejandro puede cambiarlo después en Usuarios.
let migrado = false;
const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
async function migrarRolesV1(users: User[]): Promise<User[]> {
  if (await loadJSON<boolean>("migracion_roles_v1", false)) return users;
  let tat: { id: string; nombre: string }[] = [];
  try { tat = ((await getContent()).tatuadores || []) as { id: string; nombre: string }[]; } catch { /* sin Sitio: no se liga */ }
  const atencion = /yam|gabriel/i;
  const out = users.map((u) => {
    if (u.role !== "artista" || atencion.test(sinTildes(u.name + " " + u.email))) return u;
    const primero = sinTildes(u.name).split(/\s+/)[0] || "";
    const cand = primero.length > 2 ? tat.filter((x) => sinTildes(x.nombre).includes(primero)) : [];
    return { ...u, role: "tatuador", ...(cand.length === 1 && !u.maestroId ? { maestroId: cand[0].id } : {}) } as User;
  });
  await saveJSON("users", out);
  await saveJSON("migracion_roles_v1", true);
  return out;
}

export async function findByEmail(email: string): Promise<User | undefined> {
  const e = (email || "").trim().toLowerCase();
  return (await getUsers()).find((u) => u.email.toLowerCase() === e);
}

export async function upsertUser(item: Partial<User> & { password?: string }) {
  const users = await getUsers();
  const rolesOk = (await getRoles()).map((r) => r.id);
  const id = item.id || crypto.randomBytes(4).toString("hex");
  const i = users.findIndex((u) => u.id === id);
  const passHash = item.password ? hashPassword(item.password) : undefined;
  const clean = { ...item };
  delete (clean as { password?: string }).password;
  if (i >= 0) {
    if (clean.role && !rolesOk.includes(String(clean.role))) delete clean.role;
    users[i] = { ...users[i], ...clean, id, ...(passHash ? { passHash } : {}) } as User;
  } else {
    users.unshift({
      id, email: item.email || "", name: item.name || "",
      role: (rolesOk.includes(String(item.role)) ? String(item.role) : "artista"), passHash: passHash || "", activo: item.activo ?? true,
      ...(item.maestroId ? { maestroId: String(item.maestroId).slice(0, 40) } : {}),
      ...(item.agendaEmail ? { agendaEmail: String(item.agendaEmail).trim().toLowerCase().slice(0, 120) } : {}),
    });
  }
  await save(users);
  return users;
}

export async function deleteUser(id: string) {
  const users = (await getUsers()).filter((u) => u.id !== id);
  await save(users);
  return users;
}

export async function setPassword(id: string, password: string) {
  const users = await getUsers();
  const u = users.find((x) => x.id === id);
  if (u) { u.passHash = hashPassword(password); await save(users); }
  return users;
}

export function publicUser(u: User) {
  return { id: u.id, email: u.email, name: u.name, role: u.role, activo: u.activo, hasPassword: !!u.passHash, maestroId: u.maestroId || "", agendaEmail: u.agendaEmail || "" };
}
