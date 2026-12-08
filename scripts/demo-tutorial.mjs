// Datos de PRUEBA para grabar el tutorial del CRM en este PC (modo LR_LOCAL=1).
// Clientes, chats y citas inventados. Escribe data/*.json (carpeta ignorada por git)
// y una clave de prueba en data/.demo-clave (solo sirve en localhost).
//   node scripts/demo-tutorial.mjs
import { mkdir, writeFile } from "node:fs/promises";
import crypto from "node:crypto";

await mkdir("data", { recursive: true });
const w = (k, v) => writeFile(`data/${k}.json`, JSON.stringify(v, null, 1));
const hace = (min) => new Date(Date.now() - min * 60000).toISOString();
const dia = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

// Clave de prueba (aleatoria, solo local)
const clave = crypto.randomBytes(9).toString("base64url");
const salt = crypto.randomBytes(16).toString("hex");
const hash = salt + ":" + crypto.scryptSync(clave, salt, 32).toString("hex");
await writeFile("data/.demo-clave", clave);

await w("users", [
  { id: "chato", email: "chato@lastrulestattoo.com", name: "Chato (PRODY-G)", role: "admin", passHash: hash, activo: true },
  { id: "alejandro", email: "alejandro@lastrulestattoo.com", name: "Alejandro Martín", role: "admin", passHash: hash, activo: true },
  { id: "jose", email: "jose@lastrulestattoo.com", name: "José Méndez", role: "artista", passHash: hash, activo: true },
  { id: "fabian", email: "fabian@lastrulestattoo.com", name: "Fabián", role: "artista", passHash: hash, activo: true },
]);

const lead = (id, nombre, contacto, servicio, presupuesto, idea, estado, origen, min, extra = {}) => ({
  id, nombre, contacto, servicio, presupuesto, idea, fecha: hace(min), estado, origen, notas: "", maestro: "", fechaCita: "", ...extra,
});
await w("leads", [
  lead("d1", "Valentina Ríos", "573001112233", "Alejandro Martín", "$1,500 - $3,000 USD (Tatuaje)", "León realista en el antebrazo", "nuevo", "web", 12, { fuente: "google · pauta · diciembre" }),
  lead("d2", "Camilo Ortega", "573004445566", "WhatsApp", "", "Cover up de un tribal en la espalda", "nuevo", "whatsapp", 45, { fuente: "Anuncio · Cover up diciembre" }),
  lead("d3", "Laura Pineda", "laura.pineda", "Instagram · DM", "", "Fine line de flores en la clavícula", "contactado", "instagram", 180),
  lead("d4", "Andrés Gómez", "573007778899", "José Méndez", "$500 - $1,500 USD (Tatuaje)", "Lettering en el pecho", "agendado", "web", 1440, { maestro: "José Méndez", fechaCita: dia(3) + "T15:00" }),
  lead("d5", "Sofía Martínez", "573002223344", "Piercing / Perforación", "Cotización Piercing", "Helix en oro", "contactado", "web", 2880),
  lead("d6", "Juan Herrera", "573009990011", "WhatsApp", "", "Preguntó precios y no volvió a escribir", "descartado", "whatsapp", 9000),
]);

const m = (sender, text, min, extra = {}) => ({ id: "m" + min + sender, sender, text, at: hace(min), ...extra });
await w("convos", [
  { id: "573001112233", nombre: "Valentina Ríos", canal: "whatsapp", lastAt: hace(12), unread: true, fuente: "Web · google · pauta · diciembre",
    messages: [m("coleccionista", "¡Hola! Quiero cotizar un tatuaje, ¿me ayudas?\n\n(Vengo de la web · google · pauta · diciembre)", 14), m("ana", "¡Hola Valentina! 🖤 Bienvenida a LAST RULES. Cuéntame tu idea: zona, tamaño y estilo.", 13), m("coleccionista", "Un león realista en el antebrazo, como de 15 cm", 12)] },
  { id: "573004445566", nombre: "Camilo Ortega", canal: "whatsapp", lastAt: hace(40), unread: false, fuente: "Anuncio · Cover up diciembre",
    asignado: { email: "alejandro@lastrulestattoo.com", nombre: "Alejandro Martín", at: hace(42) },
    messages: [m("coleccionista", "Vi el anuncio del cover up. Tengo un tribal viejo en la espalda", 45), m("equipo", "¡Hola Camilo! Claro que sí, mándanos una foto del tribal y te asesoramos 🖤", 42, { por: "Alejandro Martín" }), m("coleccionista", "Listo, ya te la mando", 40)] },
  { id: "laura.pineda", nombre: "Laura Pineda", canal: "instagram", lastAt: hace(180), unread: false,
    asignado: { email: "jose@lastrulestattoo.com", nombre: "José Méndez", at: hace(185) },
    messages: [m("coleccionista", "Hola, ¿hacen fine line?", 190), m("equipo", "¡Hola Laura! Sí, es una de nuestras especialidades ✨ ¿Qué diseño tienes en mente?", 185, { por: "José Méndez" }), m("coleccionista", "Unas flores pequeñas en la clavícula", 180)] },
  { id: "573009990011", nombre: "Juan Herrera", canal: "whatsapp", lastAt: hace(3000), unread: false,
    messages: [m("coleccionista", "¿Cuánto cuesta un tatuaje pequeño?", 3010), m("ana", "¡Hola Juan! Depende del tamaño y el estilo. ¿Qué idea tienes?", 3000)] },
]);

const cita = (id, maestroId, coleccionista, pieza, d, start, durHours, tipo, abono, estilo) => ({ id, maestroId, coleccionista, pieza, fecha: dia(d), start, durHours, tipo, abono, estilo });
await w("citas", [
  cita("c1", "m1", "Andrés Gómez", "Lettering pecho", 3, 15, 3, "sesion", true, "Lettering"),
  cita("c2", "m2", "Laura Pineda", "Asesoría fine line", 1, 11, 1, "asesoria", false, "Fine line"),
  cita("c3", "m3", "Mateo Rincón", "León dark work", 2, 10, 5, "sesion", true, "Realismo"),
  cita("c4", "m4", "Sara Delgado", "Cover up brazo", 4, 14, 4, "sesion", false, "Cover up"),
]);

await w("planner", [
  { id: "p1", titulo: "Reel: proceso del león realista", canal: "instagram", fecha: "", nota: "", col: "ideas" },
  { id: "p2", titulo: "Promo cover up diciembre", canal: "facebook", fecha: "", nota: "", col: "diseno" },
  { id: "p3", titulo: "TikTok: un día en el Templo", canal: "tiktok", fecha: dia(2), nota: "", col: "programada" },
  { id: "p4", titulo: "Historia: agenda de enero abierta", canal: "instagram", fecha: dia(-1), nota: "", col: "publicada" },
]);
console.log("Datos de prueba listos en data/. Clave de prueba guardada en data/.demo-clave");
