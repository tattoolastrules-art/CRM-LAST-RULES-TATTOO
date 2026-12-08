// Bajar / subir archivos del sitio público (lastrulestattoo.com) por FTP.
//   node scripts/sitio-ftp.mjs bajar index.html privacidad.html   → respaldos/sitio/<fecha>/
//   node scripts/sitio-ftp.mjs subir index.html privacidad.html   ← site/
import { readFile, mkdir } from "node:fs/promises";
import { Client } from "basic-ftp";
import tls from "node:tls";

const cp = {};
for (const l of (await readFile(".cpanel.env", "utf8")).split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/);
  if (m) cp[m[1]] = m[2].trim();
}
const [accion, ...archivos] = process.argv.slice(2);
const c = new Client(30000);
try {
  // El certificado del hosting es del proveedor (*.web-hosting.com), no del dominio:
  // se valida la cadena completa y se comprueba contra ese nombre en vez de apagar la verificación.
  await c.access({
    host: cp.FTP_HOST, user: cp.FTP_USER, password: cp.FTP_PASS, port: Number(cp.FTP_PORT) || 21, secure: true,
    secureOptions: { checkServerIdentity: (_h, cert) => tls.checkServerIdentity("ftp.web-hosting.com", cert) },
  });
  if (accion === "bajar") {
    const dir = `respaldos/sitio/${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}`;
    await mkdir(dir, { recursive: true });
    for (const f of archivos) {
      await mkdir(`${dir}/${f}`.replace(/\/[^/]+$/, ""), { recursive: true });
      await c.downloadTo(`${dir}/${f}`, f);
      console.log("bajado", f, "→", dir);
    }
  } else if (accion === "subir") {
    for (const f of archivos) { await c.uploadFrom(`site/${f}`, f); console.log("subido", f); }
  } else console.log("uso: bajar|subir archivos…");
} finally { c.close(); }
