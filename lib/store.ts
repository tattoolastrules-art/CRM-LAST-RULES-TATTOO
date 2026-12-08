// Capa de almacenamiento: Supabase si hay SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY,
// si no, archivos JSON en data/ (para probar en local sin tocar producción).
//
// Supabase (dic-2026, reemplaza a Neon): se habla con su API REST (PostgREST) con
// fetch, sin dependencias. Tablas en supabase/schema.sql:
//   kv      → datos pequeños por clave (content, users, leads, citas, flujos…)
//   convos  → una fila por conversación (ver lib/convos.ts)
//   media   → fotos de los chats, aparte (ver /api/media/[id])

import { promises as fs } from "fs";
import path from "path";

const SB_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

// LR_LOCAL=1 (solo en este PC, p. ej. para grabar tutoriales con datos de prueba): nunca toca la base real
export const usingSupabase = !!(SB_URL && SB_KEY) && process.env.LR_LOCAL !== "1";

// Llamada a la API REST de Supabase. Lanza error si la respuesta no es 2xx.
export async function sb<T = unknown>(
  ruta: string,
  init: { method?: string; body?: unknown; prefer?: string } = {},
): Promise<T> {
  const r = await fetch(`${SB_URL}/rest/v1/${ruta}`, {
    method: init.method || "GET",
    headers: {
      apikey: SB_KEY,
      // llave secreta nueva (sb_secret_…) va solo en apikey; la antigua service_role es un JWT
      ...(SB_KEY.startsWith("eyJ") ? { Authorization: `Bearer ${SB_KEY}` } : {}),
      "Content-Type": "application/json",
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const txt = await r.text();
  return (txt ? JSON.parse(txt) : null) as T;
}

const enc = encodeURIComponent;

function fileFor(key: string) {
  return path.join(process.cwd(), "data", key + ".json");
}
async function saveFile(key: string, value: unknown) {
  const f = fileFor(key);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, JSON.stringify(value, null, 2), "utf8");
}

export async function loadJSON<T>(key: string, seed: T): Promise<T> {
  if (usingSupabase) {
    const rows = await sb<{ value: T }[]>(`kv?key=eq.${enc(key)}&select=value`);
    if (rows.length) return rows[0].value;
    // primera vez: siembra el valor inicial (si otro proceso ya lo hizo, no lo pisa)
    await sb("kv", { method: "POST", body: { key, value: seed }, prefer: "resolution=ignore-duplicates" });
    return seed;
  }
  try {
    return JSON.parse(await fs.readFile(fileFor(key), "utf8")) as T;
  } catch {
    await saveFile(key, seed);
    return seed;
  }
}

export async function saveJSON<T>(key: string, value: T): Promise<void> {
  if (usingSupabase) {
    await sb("kv", {
      method: "POST",
      body: { key, value, updated_at: new Date().toISOString() },
      prefer: "resolution=merge-duplicates,return=minimal",
    });
    return;
  }
  await saveFile(key, value);
}
