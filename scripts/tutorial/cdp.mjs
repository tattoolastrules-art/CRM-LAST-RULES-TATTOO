// Mini-cliente del protocolo de Chrome (sin dependencias): abre Chrome en modo
// celular, inicia sesión en el CRM local y permite hacer clic, escribir y grabar.
import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
export const BASE = "http://localhost:3005";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export { espera };

export async function abrir({ ancho = 390, alto = 844, puerto = 9333 } = {}) {
  const perfil = await mkdtemp(path.join(os.tmpdir(), "lr-tutorial-"));
  const proc = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`,
    "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required",
    "--hide-scrollbars", "--mute-audio", `--window-size=${ancho},${alto}`, "about:blank",
  ], { stdio: "ignore" });
  let lista = [];
  for (let i = 0; i < 50 && !lista.find((t) => t.type === "page"); i++) {
    await espera(200);
    lista = await fetch(`http://127.0.0.1:${puerto}/json/list`).then((r) => r.json()).catch(() => []);
  }
  const ws = new WebSocket(lista.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pend = new Map();
  const oyentes = new Map();
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.no(new Error(m.error.message)) : p.si(m.result); }
    else if (m.method && oyentes.has(m.method)) for (const f of oyentes.get(m.method)) f(m.params);
  });
  const send = (method, params = {}) => new Promise((si, no) => { const i = ++id; pend.set(i, { si, no }); ws.send(JSON.stringify({ id: i, method, params })); });
  const on = (ev, f) => { if (!oyentes.has(ev)) oyentes.set(ev, []); oyentes.get(ev).push(f); };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: ancho, height: alto, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = 'nextjs-portal{display:none!important}'; document.head.appendChild(st); new MutationObserver(() => document.querySelectorAll('button[aria-label=Cerrar]').forEach(x => { if ((x.parentElement?.innerText || '').includes('PRODY-G')) x.click(); })).observe(document.body, { childList: true, subtree: true }); });" });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });

  const js = async (code) => {
    const r = await send("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const ir = async (url) => { await send("Page.navigate", { url }); await espera(2500); };

  // Inicia sesión con la cuenta de prueba (clave local en data/.demo-clave)
  async function entrar(email = "alejandro@lastrulestattoo.com", { saltarIntro = true } = {}) {
    await ir(BASE + "/os");
    const clave = (await readFile("data/.demo-clave", "utf8")).trim();
    await js(`fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:${JSON.stringify(email)},password:${JSON.stringify(clave)}})}).then(r=>r.status)`);
    if (saltarIntro) await js(`localStorage.setItem('lr_vistas_${email}', JSON.stringify({v:'2.0',novedades:2})); sessionStorage.setItem('lr_boot','1'); localStorage.setItem('lr_version_${email}','2.0'); 1`);
    await ir(BASE + "/os");
  }

  // Clic en el elemento visible que contiene el texto (o selector) + anillo dorado de "toque"
  async function tocar(objetivo, { selector = false, n = 0 } = {}) {
    const ok = await js(`(() => {
      const t = ${JSON.stringify(objetivo)};
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      let els = ${selector} ? [...document.querySelectorAll(t)] :
        [...document.querySelectorAll('button,a,[role=button],summary,label,select,input,div,span,li')].filter(e => (e.innerText||e.value||e.getAttribute('aria-label')||e.title||'').trim() === t || (e.getAttribute('aria-label')||e.title||'') === t);
      if (!${selector} && !els.length) els = [...document.querySelectorAll('button,a,[role=button]')].filter(e => (e.innerText||e.title||e.getAttribute('aria-label')||'').includes(t));
      els = els.filter(vis);
      const e = els[${n}] || els[0];
      if (!e) return false;
      e.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = e.getBoundingClientRect();
      const ring = document.createElement('div');
      ring.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;border-radius:50%;border:3px solid #C5A059;background:rgba(197,160,89,.25);width:44px;height:44px;transition:all .6s ease-out;left:'+(r.left+r.width/2-22)+'px;top:'+(r.top+r.height/2-22)+'px';
      document.body.appendChild(ring);
      setTimeout(() => { ring.style.transform = 'scale(1.8)'; ring.style.opacity = '0'; }, 50);
      setTimeout(() => ring.remove(), 900);
      setTimeout(() => e.click(), 250);
      return true;
    })()`);
    if (!ok) console.warn("  (no encontré:", objetivo, ")");
    await espera(400);
    return ok;
  }

  // Escribe en el campo (por placeholder/aria-label/selector) como si fuera una persona
  async function escribir(campo, texto, { selector = false } = {}) {
    for (let i = 1; i <= texto.length; i++) {
      await js(`(() => {
        const c = ${JSON.stringify(campo)};
        const e = ${selector} ? document.querySelector(c) : [...document.querySelectorAll('input,textarea')].find(x => (x.placeholder||'').includes(c) || (x.getAttribute('aria-label')||'').includes(c));
        if (!e) return false;
        const set = Object.getOwnPropertyDescriptor(e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set;
        set.call(e, ${JSON.stringify(texto)}.slice(0, ${i}));
        e.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      await espera(45);
    }
  }

  async function desplazar(y, suave = true) {
    await js(`(() => { const s = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 40 && ['auto','scroll'].includes(getComputedStyle(e).overflowY)).sort((a,b) => b.clientHeight*b.clientWidth - a.clientHeight*a.clientWidth)[0] || document.scrollingElement; s.scrollBy({ top: ${y}, behavior: '${suave ? "smooth" : "instant"}' }); })()`);
    await espera(700);
  }

  return { send, on, js, ir, entrar, tocar, escribir, desplazar, cerrar: () => { try { ws.close(); } catch {} proc.kill(); } };
}
