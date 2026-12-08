// Pasa TODO lo que quedó en Neon a Supabase, cuando Neon vuelva a responder
// (su cuota gratis se reinicia el 1 de cada mes).
//   node --env-file=.env.local scripts/migrar-neon-a-supabase.mjs          → solo muestra qué haría
//   node --env-file=.env.local scripts/migrar-neon-a-supabase.mjs --si     → copia
// Reglas: chats, leads, citas, comentarios y eventos se MEZCLAN con lo nuevo de
// Supabase (no se pierde nada de lo que llegó mientras Neon estaba pausado).
// Lo demás (usuarios, contenido, flujos, ajustes…) solo se copia si en Supabase
// no existe todavía, salvo los usuarios: se recuperan sus contraseñas viejas
// para quien aún no haya creado una nueva.
import { neon } from "@neondatabase/serverless";
const COPIAR = process.argv.includes("--si");
const URL_ = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!process.env.DATABASE_URL || !URL_ || !KEY) { console.error("Faltan DATABASE_URL (Neon) y/o SUPABASE_* en .env.local"); process.exit(1); }
const H = { apikey: KEY, "Content-Type": "application/json", ...(KEY.startsWith("eyJ") ? { Authorization: `Bearer ${KEY}` } : {}) };
const sb = async (ruta, init = {}) => {
  const r = await fetch(`${URL_}/rest/v1/${ruta}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
};
const leerKv = async (key) => (await sb(`kv?key=eq.${encodeURIComponent(key)}&select=value`))[0]?.value;
const ponerKv = (key, value) => COPIAR && sb("kv", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }) });
const clave = (x) => String(x.id ?? x.endpoint ?? JSON.stringify(x));
const porId = (a = [], b = []) => { const m = new Map(); for (const x of [...a, ...b]) if (x && typeof x === "object") m.set(clave(x), { ...(m.get(clave(x)) || {}), ...x }); return [...m.values()]; };

const sql = neon(process.env.DATABASE_URL);
const filas = await sql`SELECT key, value FROM app_data`;
console.log(`Neon: ${filas.length} claves. ${COPIAR ? "COPIANDO" : "Simulación (agrega --si para copiar)"}`);

for (const { key, value } of filas) {
  if (key === "convos") {
    let n = 0, fotos = 0;
    for (const c of value || []) {
      const actual = (await sb(`convos?id=eq.${encodeURIComponent(c.id)}&select=data`))[0]?.data;
      // fotos viejas (dataURL) → tabla media
      for (const m of c.messages || []) {
        const d = typeof m.img === "string" && m.img.match(/^data:([^;]+);base64,(.+)$/);
        if (d) {
          fotos++;
          const id = crypto.randomUUID();
          if (COPIAR) await sb("media", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id, mime: d[1], data: d[2] }) });
          m.img = `/api/media/${id}`;
        }
      }
      const msgs = porId(c.messages, actual?.messages).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(-80);
      const data = { ...c, ...(actual || {}), messages: msgs, lastAt: msgs.at(-1)?.at || c.lastAt };
      if (COPIAR) await sb("convos", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ id: c.id, data, last_at: data.lastAt, updated_at: new Date().toISOString() }) });
      n++;
    }
    console.log(`convos: ${n} chats (${fotos} fotos)`);
    continue;
  }
  const actual = await leerKv(key);
  if (["leads", "citas", "comments", "meta_events", "tiktok_events", "planner", "custom_flows", "push_subs"].includes(key) && Array.isArray(value)) {
    const mezcla = porId(value, actual || []);
    console.log(`${key}: Neon ${value.length} + Supabase ${(actual || []).length} → ${mezcla.length}`);
    await ponerKv(key, mezcla);
  } else if (key === "users" && Array.isArray(value) && Array.isArray(actual)) {
    const viejos = new Map(value.map((u) => [String(u.email).toLowerCase(), u]));
    const mezcla = actual.map((u) => (!u.passHash && viejos.get(String(u.email).toLowerCase())?.passHash ? { ...u, passHash: viejos.get(String(u.email).toLowerCase()).passHash } : u));
    for (const u of value) if (!mezcla.some((x) => String(x.email).toLowerCase() === String(u.email).toLowerCase())) mezcla.push(u);
    console.log(`users: ${mezcla.length} (contraseñas viejas recuperadas: ${mezcla.filter((u, i) => u.passHash && !actual[i]?.passHash).length})`);
    await ponerKv(key, mezcla);
  } else if (actual === undefined) {
    console.log(`${key}: no existe en Supabase → se copia`);
    await ponerKv(key, value);
  } else {
    console.log(`${key}: ya existe en Supabase → se deja lo nuevo`);
  }
}
console.log("Listo.");
