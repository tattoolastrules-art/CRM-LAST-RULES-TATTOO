// Crea la voz del CRM en ElevenLabs y graba todas las frases del sistema como mp3
// en public/voz/ (se generan UNA vez: el CRM no gasta créditos de ElevenLabs al usarse).
//   node --env-file=.env.local scripts/voz-elevenlabs.mjs            → crea la voz (si falta) y graba todo
//   node --env-file=.env.local scripts/voz-elevenlabs.mjs --muestras → solo 3 muestras de voz para elegir
//   node --env-file=.env.local scripts/voz-elevenlabs.mjs --voz <id> → graba todo con esa voz
// Necesita ELEVENLABS_API_KEY en .env.local.
import fs from "node:fs";
import path from "node:path";

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) { console.error("Falta ELEVENLABS_API_KEY en .env.local"); process.exit(1); }
const API = "https://api.elevenlabs.io/v1";
const H = { "xi-api-key": KEY, "Content-Type": "application/json" };
const raiz = path.resolve(import.meta.dirname, "..");
const guion = JSON.parse(fs.readFileSync(path.join(raiz, "lib/voz-guion.json"), "utf8"));
const salida = path.join(raiz, "public/voz");
const conf = path.join(raiz, "scripts/voz-elevenlabs.json"); // guarda el id de la voz creada
fs.mkdirSync(salida, { recursive: true });

const DESCRIPCION =
  "Voz femenina latina colombiana, de unos 30 años. Cálida, segura y elegante, con un toque misterioso y magnético, " +
  "como la presentadora de un estudio de tatuajes de lujo. Dicción muy clara, ritmo ágil y emocionante, " +
  "acento latino neutro, grabación de estudio limpia.";
const TEXTO_MUESTRA =
  "Bienvenido a Last Rules, el templo de la piel. Todos los sistemas están arriba y funcionando. " +
  "Hoy tenemos nuevos clientes esperando, citas confirmadas y el arte listo para salir. Bienvenido al templo.";

async function post(ruta, body) {
  const r = await fetch(API + ruta, { method: "POST", headers: H, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${ruta} → ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r;
}

async function muestras() {
  let j;
  try {
    j = await (await post("/text-to-voice/design", { voice_description: DESCRIPCION, text: TEXTO_MUESTRA, model_id: "eleven_multilingual_ttv_v2" })).json();
  } catch {
    j = await (await post("/text-to-voice/create-previews", { voice_description: DESCRIPCION, text: TEXTO_MUESTRA })).json();
  }
  const dir = path.join(raiz, "scripts/voz-muestras");
  fs.mkdirSync(dir, { recursive: true });
  j.previews.forEach((p, i) => fs.writeFileSync(path.join(dir, `muestra-${i + 1}.mp3`), Buffer.from(p.audio_base_64, "base64")));
  fs.writeFileSync(path.join(dir, "ids.json"), JSON.stringify(j.previews.map((p) => p.generated_voice_id), null, 2));
  console.log(`${j.previews.length} muestras en scripts/voz-muestras/`);
  return j.previews.map((p) => p.generated_voice_id);
}

async function crearVoz(generado) {
  const j = await (await post("/text-to-voice", { voice_name: "Last Rules OS", voice_description: DESCRIPCION, generated_voice_id: generado })).json();
  fs.writeFileSync(conf, JSON.stringify({ voice_id: j.voice_id }, null, 2));
  console.log("Voz creada:", j.voice_id);
  return j.voice_id;
}

async function grabar(voz, nombre, texto) {
  const r = await fetch(`${API}/text-to-speech/${voz}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({
      text: texto,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.4, similarity_boost: 0.8, style: 0.45, use_speaker_boost: true, speed: 1.0 },
    }),
  });
  if (!r.ok) throw new Error(`${nombre} → ${r.status}: ${(await r.text()).slice(0, 200)}`);
  fs.writeFileSync(path.join(salida, `${nombre}.mp3`), Buffer.from(await r.arrayBuffer()));
  console.log("✓", nombre);
}

const args = process.argv.slice(2);
if (args.includes("--muestras")) { await muestras(); process.exit(0); }

let voz = args.includes("--voz") ? args[args.indexOf("--voz") + 1] : fs.existsSync(conf) ? JSON.parse(fs.readFileSync(conf, "utf8")).voice_id : "";
if (!voz) voz = await crearVoz((await muestras())[0]);

const frases = [
  ...Object.entries(guion.saludos).map(([k, t]) => [`saludo-${k}`, t]),
  ...guion.pasos.map((t, i) => [`paso-${i + 1}`, t]),
  ["final", guion.final],
  ["nov-intro", guion.novedades.intro],
  ...guion.novedades.items.map((x, i) => [`nov-${i + 1}`, x.voz]),
  ["nov-cierre", guion.novedades.cierre],
];
for (const [n, t] of frases) await grabar(voz, n, t);
console.log(`Listo: ${frases.length} frases en public/voz/`);
