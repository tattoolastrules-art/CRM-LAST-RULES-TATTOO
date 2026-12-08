// Pone (o cambia) la contraseña de un usuario del CRM. La escribe la persona en su
// propia terminal: no queda en pantalla ni en ningún archivo.
//   node --env-file=.env.local scripts/poner-clave.mjs chato@lastrulestattoo.com
import crypto from "node:crypto";
import readline from "node:readline";

const U = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = (process.argv[2] || "").toLowerCase();
if (!U || !K || !email) { console.error("Uso: node --env-file=.env.local scripts/poner-clave.mjs correo@lastrulestattoo.com"); process.exit(1); }
const H = { apikey: K, "Content-Type": "application/json" };

function preguntarOculto(texto) {
  return new Promise((res) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(texto)) rl.output.write(texto); };
    rl.question(texto, (r) => { rl.close(); process.stdout.write("\n"); res(r); });
  });
}

const [{ value: users }] = await (await fetch(`${U}/rest/v1/kv?key=eq.users&select=value`, { headers: H })).json();
const u = users.find((x) => String(x.email).toLowerCase() === email);
if (!u) { console.error("No existe ese usuario."); process.exit(1); }
const a = await preguntarOculto(`Nueva contraseña para ${u.name}: `);
const b = await preguntarOculto("Repítela: ");
if (a !== b) { console.error("No coinciden. No se cambió nada."); process.exit(1); }
if (a.length < 8) { console.error("Mínimo 8 caracteres. No se cambió nada."); process.exit(1); }
const salt = crypto.randomBytes(16).toString("hex");
u.passHash = salt + ":" + crypto.scryptSync(a, salt, 32).toString("hex");
const r = await fetch(`${U}/rest/v1/kv?key=eq.users`, { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ value: users }) });
console.log(r.ok ? `Listo: ${u.name} ya puede entrar con su contraseña.` : `Error ${r.status}`);
