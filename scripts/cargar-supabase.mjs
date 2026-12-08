// Arranque de la base nueva en Supabase con lo que se pudo rescatar (dic-2026),
// mientras Neon sigue pausado. Solo escribe claves que AÚN NO existen: nunca pisa
// lo que el equipo ya haya cambiado en el CRM.
//   node --env-file=.env.local scripts/cargar-supabase.mjs
const URL_ = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!URL_ || !KEY) { console.error("Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local"); process.exit(1); }
const H = { apikey: KEY, "Content-Type": "application/json", ...(KEY.startsWith("eyJ") ? { Authorization: `Bearer ${KEY}` } : {}) };

async function existe(key) {
  const r = await fetch(`${URL_}/rest/v1/kv?key=eq.${encodeURIComponent(key)}&select=key`, { headers: H });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
  return (await r.json()).length > 0;
}
async function poner(key, value) {
  if (await existe(key)) { console.log(`= ${key}: ya existe, no se toca`); return; }
  const r = await fetch(`${URL_}/rest/v1/kv`, { method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ key, value }) });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
  console.log(`+ ${key}: cargado`);
}

// 1) Contenido del sitio: la copia publicada en lastrulestattoo.com
const web = await (await fetch("https://lastrulestattoo.com/data/content.json?ts=" + Date.now())).json();
for (const t of web.tatuadores || []) if (t.id === "badchico") t.activo = false; // ya estaba oculto en el CRM
await poner("content", web);

// 2) Equipo: sin contraseñas (las claves viejas quedaron en Neon).
//    Admins: crean la suya en el primer ingreso. Artistas: se la asigna un admin.
await poner("users", [
  { id: "chato", email: "chato@lastrulestattoo.com", name: "Chato (PRODY-G)", role: "admin", passHash: "", activo: true },
  { id: "alejandro", email: "alejandro@lastrulestattoo.com", name: "Alejandro Martín", role: "admin", passHash: "", activo: true },
  { id: "jose", email: "jose@lastrulestattoo.com", name: "José Méndez", role: "artista", passHash: "", activo: true },
  { id: "fabiandm", email: "fabiandm@lastrulestattoo.com", name: "Fabián", role: "artista", passHash: "", activo: true },
  { id: "juanbautista", email: "juanbautista@lastrulestattoo.com", name: "Juan Bautista", role: "artista", passHash: "", activo: true },
]);
console.log("Listo.");
