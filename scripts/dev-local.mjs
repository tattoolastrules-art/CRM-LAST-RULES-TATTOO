// Arranca el CRM en este PC con datos de PRUEBA (data/*.json), sin tocar Supabase ni WhatsApp.
//   node scripts/dev-local.mjs [puerto]
import { spawn } from "node:child_process";
const env = { ...process.env, LR_LOCAL: "1", WHATSAPP_TOKEN: "", WHATSAPP_PHONE_ID: "" };
const p = spawn("npx", ["next", "dev", "-p", process.argv[2] || "3005"], { env, stdio: "inherit", shell: true });
p.on("exit", (c) => process.exit(c ?? 0));
