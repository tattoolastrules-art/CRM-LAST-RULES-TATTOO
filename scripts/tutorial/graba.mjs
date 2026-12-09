// Graba cada escena del tutorial en vista celular (CRM local con datos de prueba) al ritmo de su voz.
// Uso: node scripts/tutorial/graba.mjs [id-escena ...]   → cuadros en tutorial-video/cuadros/<id>/ + tiempos.json
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { abrir, espera, BASE } from "./cdp.mjs";

const TUT = process.env.TUT || "";
const V = TUT ? "-" + TUT : "";
const DUR = JSON.parse(readFileSync(`tutorial-video/voz${V}/duraciones.json`, "utf8"));
const QUIEN = TUT === "artistas" ? "jose@lastrulestattoo.com" : "alejandro@lastrulestattoo.com";
const SITIO = "file:///" + path.resolve("site/index.html").replace(/\\/g, "/");

// Anillo dorado que señala sin hacer clic
const senalar = (b, objetivo, { selector = false, n = 0 } = {}) => b.js(`(() => {
  const t = ${JSON.stringify(objetivo)};
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  let els = ${selector} ? [...document.querySelectorAll(t)] : [...document.querySelectorAll('button,a,[role=button],span,div,label,select')].filter(e => (e.innerText||e.title||'').trim() === t || e.title === t);
  if (!${selector} && !els.length) els = [...document.querySelectorAll('button,a,span')].filter(e => (e.innerText||e.title||'').includes(t));
  els = els.filter(vis); const e = els[${n}] || els[0]; if (!e) return false;
  e.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = e.getBoundingClientRect();
  const ring = document.createElement('div');
  ring.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;border-radius:12px;border:3px solid #C5A059;box-shadow:0 0 18px #C5A059;left:'+(r.left-6)+'px;top:'+(r.top-6)+'px;width:'+(r.width+12)+'px;height:'+(r.height+12)+'px;transition:opacity .5s';
  document.body.appendChild(ring);
  setTimeout(() => ring.style.opacity = '0', 1700); setTimeout(() => ring.remove(), 2300);
  return true;
})()`);

// Cambia un <select> como lo haría la persona (los menús nativos no se ven en la grabación)
const elegir = (b, indiceSelect, valor) => b.js(`(() => {
  const s = [...document.querySelectorAll('select')].filter(e => e.getBoundingClientRect().height > 0)[${indiceSelect}];
  if (!s) return false; s.scrollIntoView({ block: 'center' });
  const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
  set.call(s, ${JSON.stringify(valor)}); s.dispatchEvent(new Event('change', { bubbles: true }));
  s.style.outline = '3px solid #C5A059'; setTimeout(() => s.style.outline = '', 1500); return true;
})()`);


// Cierra la ventana (modal) que tiene ese título, con su botón X
const cerrarVentana = (b, titulo) => b.js(`(() => {
  const x = [...[...document.querySelectorAll('svg.lucide-x')].map(s => s.closest('button')), ...[...document.querySelectorAll('button')].filter(x => x.innerText.trim() === '✕')].filter(Boolean).find(btn => {
    let p = btn; for (let i = 0; i < 4 && p; i++) { p = p.parentElement; if ((p?.innerText || '').includes(${JSON.stringify(titulo)})) return true; } return false; });
  x?.click(); return !!x; })()`);

// Escribe letra por letra en el campo que sigue a una etiqueta visible (cuando no hay placeholder)
const escribirEtiqueta = async (b, etiqueta, texto) => {
  for (let i = 1; i <= texto.length; i++) {
    await b.js(`(() => {
      const l = [...document.querySelectorAll('label,div,span')].find(e => e.childElementCount === 0 && e.innerText?.trim() === ${JSON.stringify(etiqueta)}); if (!l) return false;
      const e = l.nextElementSibling?.matches?.('input') ? l.nextElementSibling : l.parentElement.querySelector('input'); if (!e) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(texto.slice(0, i))});
      e.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await espera(60);
  }
};

const tarjeta = (b, html) => b.js(`(() => { const ya = document.getElementById('lr-tarjeta'); if (ya && ${JSON.stringify(html)}) { ya.innerHTML = ${JSON.stringify(html)}; return 1; } ya?.remove(); if (!${JSON.stringify(html)}) return 1;
  const d = document.createElement('div'); d.id = 'lr-tarjeta';
  d.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:rgba(8,11,18,.94);color:#efe9dc;font-family:system-ui,Segoe UI,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:28px;gap:14px;opacity:0;transition:opacity .6s';
  d.innerHTML = ${JSON.stringify(html)}; document.body.appendChild(d); setTimeout(() => d.style.opacity = '1', 30); return 1; })()`);

const ESCENAS = {
  "01-intro": async (b, t) => {
    await b.ir(BASE + "/os");
    await t(11); await b.ir(SITIO); await espera(1200); await b.tocar("Solo necesarias"); await b.desplazar(500);
    await t(17); await b.desplazar(700);
    await t(20.5); await b.ir(BASE + "/os"); await espera(800);
    await b.escribir("Correo", "alejandro@lastrulestattoo.com");
  },
  "02-menu": async (b, t) => {
    await b.entrar(); await t(4);
    for (const m of ["Flujos", "Omnicanal", "CRM", "Reservas", "Planner", "Agenda", "Sitio", "Funciones", "Usuarios"]) { await senalar(b, m); await espera(700); }
    await t(15); await senalar(b, "Avisos"); await t(18.5); await senalar(b, "Salir");
  },
  "03-omni": async (b, t) => {
    await b.tocar("Omnicanal"); await t(4);
    await b.tocar("WhatsApp"); await t(6); await b.tocar("Instagram"); await t(7.5); await b.tocar("Todos");
    await t(9); await b.tocar("Comentarios"); await t(12.5); await b.tocar("Volver");
    await t(14); await senalar(b, "📍", {}); await t(17.5); await senalar(b, "👤");
  },
  "04-chat": async (b, t) => {
    await b.tocar("Omnicanal"); await espera(900); await b.tocar("Valentina"); await t(3); await senalar(b, "Tomar chat"); await t(5.5); await b.tocar("Tomar chat");
    await t(11); await senalar(b, "Soltar"); await t(13); await b.desplazar(-400); await t(14);
    await b.tocar("Volver"); await espera(600); await b.tocar("Camilo"); await t(16); await senalar(b, "Alejandro", { n: 1 });
    await t(18); await senalar(b, "Ana sugiere la respuesta"); await t(20); await senalar(b, "Adjuntar foto");
  },
  "05-ventana": async (b, t) => {
    await t(1); await senalar(b, "ventana"); await t(9.5); await b.tocar("Plantillas"); await t(13); await b.desplazar(350);
    await t(17); await b.desplazar(350);
  },
  "06-crm": async (b, t) => {
    await b.tocar("CRM"); await t(3); await b.desplazar(300); await t(8); await b.desplazar(300);
    await t(13); await b.tocar("Cotizado"); await t(15); await b.tocar("Cotizado");
    await t(17); await b.escribir("Buscar lead", "Valentina");
  },
  "07-reservas": async (b, t) => {
    await b.tocar("Reservas"); await t(4); await senalar(b, "León realista", {}); await t(9.5);
    await elegir(b, 0, "contactado"); await t(12); await elegir(b, 0, "agendado");
    await t(14.5); await elegir(b, 1, "Alejandro Martín"); await t(17);
    await b.escribir("Nota", "Pidió cita para el sábado"); await t(19.5); await senalar(b, "Agendar");
    await t(23); await senalar(b, "NOVA ON"); await t(26); await senalar(b, "CSV");
  },
  "08-agenda": async (b, t) => {
    await b.tocar("Agenda"); await t(4); await b.tocar("José Méndez"); await t(6.5); await b.tocar("José Méndez");
    await t(8); await b.tocar("Nueva cita"); await espera(600); await b.escribir("Nombre del cliente", "Daniela Torres");
    await t(13); await cerrarVentana(b, "Nueva cita"); await t(14); await senalar(b, "abono ✓", {}); await t(17); await b.tocar("Seguimientos");
  },
  "09-planner": async (b, t) => {
    await b.tocar("Planner"); await t(3); await b.escribir("Nueva idea", "Reel: antes y después cover up");
    await t(8); await b.tocar("Añadir"); await t(11); await b.desplazar(300); await t(15); await b.desplazar(300);
    await t(17); await b.tocar("Calendario"); await t(21); await b.tocar("Tablero");
  },
  "10-flujos": async (b, t) => {
    await b.tocar("Flujos"); await t(5); await b.desplazar(400); await t(9); await b.desplazar(400);
    await t(11.5); await b.tocar("Lienzo"); await t(14); await b.tocar("Lista"); await t(15.5); await senalar(b, "Crear flujo");
  },
  "11-sitio": async (b, t) => {
    await b.tocar("Sitio"); await t(4); await b.tocar("Publicaciones"); await t(6); await b.tocar("Noticias");
    await t(7.5); await b.tocar("Tatuadores"); await t(10); await senalar(b, "Publicar al sitio"); await t(14.5); await senalar(b, "Ver sitio →");
  },
  "12-usuarios": async (b, t) => {
    await b.tocar("Usuarios"); await t(1.5); await b.tocar("Nuevo usuario"); await espera(700);
    await b.js(`(() => { const i = [...document.querySelectorAll('input')].filter(e => e.getBoundingClientRect().height > 0); return i.length; })()`);
    await escribirEtiqueta(b, "Nombre", "Sofía Ramírez"); await escribirEtiqueta(b, "Correo", "sofia@lastrulestattoo.com"); await t(6); await elegir(b, 0, "artista"); await t(9); await elegir(b, 0, "admin");
    await t(11); await b.js(`document.querySelector('svg.lucide-x')?.closest('button')?.click(); 1`);
    await t(12); await senalar(b, "svg.lucide-pencil", { selector: true, n: 2 }); await t(14.5); await senalar(b, "Asignar contraseña", { n: 2 });
    await t(16.5); await senalar(b, "svg.lucide-trash2, svg.lucide-trash-2", { selector: true, n: 2 });
  },
  "13-respaldos": async (b, t) => {
    await b.entrar("chato@lastrulestattoo.com"); await b.tocar("Sistema"); await espera(1000);
    await b.js(`[...document.querySelectorAll('div')].find(e => e.innerText?.trim() === 'Copias de seguridad en Google Drive')?.scrollIntoView({block:'center'}); 1`);
    await t(5); await senalar(b, "Copias de seguridad en Google Drive"); await t(11); await b.tocar("Funciones"); await t(14); await b.desplazar(450);
  },
  "14-reglas": async (b, t) => {
    await b.tocar("Omnicanal"); await t(2);
    const reglas = ["Toma el chat antes de responder", "Responde dentro de las 24 horas", "Las plantillas cuestan: solo para retomar", "Actualiza el estado de cada reserva", "El CRM es interno; la web cambia solo al publicar", "Si algo falla, avísale a Chato"];
    const html = (n) => `<div style="color:#C5A059;font-size:13px;letter-spacing:.2em;font-weight:700">LAST RULES OS 2.0</div><div style="font-size:26px;font-weight:800;margin-bottom:8px">Las reglas de oro</div>` +
      reglas.map((r, i) => `<div style="display:flex;gap:12px;align-items:flex-start;font-size:17px;line-height:1.35;opacity:${i < n ? 1 : 0.18};transition:opacity .4s"><span style="flex:none;width:28px;height:28px;border-radius:50%;background:#C5A059;color:#0b0f17;font-weight:800;display:grid;place-items:center">${i + 1}</span><span>${r}</span></div>`).join("");
    const marcas = [2, 5, 8, 11.5, 14.5, 19];
    for (let i = 0; i < reglas.length; i++) { await t(marcas[i]); await tarjeta(b, html(i + 1)); }
    await t(22); await tarjeta(b, `<div style="text-align:center"><div style="color:#C5A059;font-size:14px;letter-spacing:.25em;font-weight:700">LAST RULES OS 2.0</div><div style="font-size:34px;font-weight:900;margin:10px 0">¡A romperla!</div><div style="opacity:.6;font-size:13px">Hecho por PRODY-G STUDIOS</div></div>`);
  },
};

const ARTISTAS = {
  "01-intro": async (b, t) => {
    await b.ir(BASE + "/os");
    await t(12); await b.ir(SITIO); await espera(1200); await b.tocar("Solo necesarias"); await b.desplazar(500);
    await t(17); await b.desplazar(700);
    await t(19.5); await b.ir(BASE + "/os"); await espera(800);
    await b.escribir("Correo", QUIEN);
  },
  "02-entrar": async (b, t) => {
    await t(4);
    for (const m of ["Omnicanal", "CRM", "Reservas", "Agenda"]) { await senalar(b, m); await espera(1300); }
    await t(12); await senalar(b, "Avisos"); await t(15); await senalar(b, "Avisos");
  },
  "03-omni": async (b, t) => {
    await b.tocar("Omnicanal"); await t(4);
    await b.tocar("WhatsApp"); await t(6.5); await b.tocar("Instagram"); await t(8); await b.tocar("Todos");
    await t(10); await senalar(b, "📍", {}); await t(14); await senalar(b, "👤");
  },
  "04-chat": async (b, t) => {
    await b.tocar("Omnicanal"); await espera(900); await b.tocar("Valentina"); await t(2.5); await senalar(b, "Tomar chat"); await t(5); await b.tocar("Tomar chat");
    await t(10); await senalar(b, "Soltar"); await t(12); await b.tocar("Volver"); await espera(600); await b.tocar("Camilo");
    await t(13.5); await senalar(b, "Alejandro", { n: 1 }); await t(16); await senalar(b, "Ana sugiere la respuesta"); await t(18.5); await senalar(b, "Adjuntar foto");
  },
  "05-ana": async (b, t) => {
    await b.tocar("Omnicanal"); await t(3.5);
    for (const k of [0, 1, 2]) { if (await senalar(b, "Modo IA")) break; if (await senalar(b, "Manual")) break; await espera(300); }
    await t(7); await senalar(b, "Modo IA"); await t(10.5); await senalar(b, "Manual"); await t(15); await senalar(b, "Modo IA");
  },
  "06-ventana": async (b, t) => {
    await b.tocar("Omnicanal"); await espera(900); await b.tocar("Camilo");
    await t(2); await senalar(b, "ventana"); await t(8); await senalar(b, "ventana"); await t(10.5); await b.tocar("Plantillas"); await t(15); await b.desplazar(350);
  },
  "07-crm": async (b, t) => {
    await b.tocar("CRM"); await t(2); await b.desplazar(300); await t(6); await b.desplazar(300);
    await t(9); await b.tocar("Cotizado"); await t(11.5); await b.tocar("Cotizado");
    await t(12.5); await b.escribir("Buscar lead", "Valentina");
  },
  "08-reservas": async (b, t) => {
    await b.tocar("Reservas"); await t(3); await senalar(b, "León realista", {}); await t(8.5);
    await elegir(b, 0, "contactado"); await t(10.5); await elegir(b, 0, "agendado");
    await t(13); await elegir(b, 1, "José Méndez"); await t(14.5);
    await b.escribir("Nota", "Pidió cita para el sábado"); await t(17); await senalar(b, "Agendar");
  },
  "09-agenda": async (b, t) => {
    await b.tocar("Agenda"); await t(2.5); await b.tocar("José Méndez"); await t(6);
    await senalar(b, "abono ✓", {}); await t(9); await senalar(b, "abono ✓", {}); await t(12); await b.tocar("Seguimientos");
  },
  "10-reglas": async (b, t) => {
    await b.tocar("Omnicanal"); await t(1);
    const reglas = ["Toma el chat antes de responder", "Responde rápido, dentro de las 24 horas", "No confirmes precios ni fechas sin el tatuador", "Actualiza el estado de cada reserva", "Amabilidad y buena energía con cada cliente", "Si algo falla, avísale al administrador"];
    const html = (n) => `<div style="color:#C5A059;font-size:13px;letter-spacing:.2em;font-weight:700">LAST RULES OS 2.0</div><div style="font-size:26px;font-weight:800;margin-bottom:8px">Las reglas de oro</div>` +
      reglas.map((r, i) => `<div style="display:flex;gap:12px;align-items:flex-start;font-size:17px;line-height:1.35;opacity:${i < n ? 1 : 0.18};transition:opacity .4s"><span style="flex:none;width:28px;height:28px;border-radius:50%;background:#C5A059;color:#0b0f17;font-weight:800;display:grid;place-items:center">${i + 1}</span><span>${r}</span></div>`).join("");
    const marcas = [1.5, 4.5, 8.5, 12.5, 16, 20];
    for (let i = 0; i < reglas.length; i++) { await t(marcas[i]); await tarjeta(b, html(i + 1)); }
    await t(25); await tarjeta(b, `<div style="text-align:center"><div style="color:#C5A059;font-size:14px;letter-spacing:.25em;font-weight:700">LAST RULES OS 2.0</div><div style="font-size:34px;font-weight:900;margin:10px 0">¡Bienvenido al equipo!</div><div style="opacity:.6;font-size:13px">Hecho por PRODY-G STUDIOS</div></div>`);
  },
};
const LISTA = TUT === "artistas" ? ARTISTAS : ESCENAS;
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LISTA);
const b = await abrir({ ancho: 390, alto: 844, puerto: 9341 });
try {
  // Estado de partida: sesión de Alejandro, salvo la primera escena (pantalla de entrada)
  await b.ir(BASE + "/os");
  for (const id of ids) {
    const dur = DUR[id];
    const dir = `tutorial-video/cuadros${V}/${id}`;
    rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    if (id === "01-intro") { await b.js(`fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})}).then(()=>1)`);
      await b.ir(BASE + "/os"); }
    else if (id === "02-entrar") { await b.entrar(QUIEN); }
    else if (!(await b.js(`!!document.querySelector('nav, [class*=menu]') && !location.pathname.includes('login') && !!document.body.innerText.includes('Omnicanal')`))) await b.entrar(QUIEN);
    const cuadros = [];
    let t0 = null;
    const alCuadro = async (p) => {
      if (t0 === null) return b.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {});
      const n = cuadros.length;
      writeFileSync(`${dir}/${String(n).padStart(5, "0")}.jpg`, Buffer.from(p.data, "base64"));
      cuadros.push(+(Date.now() / 1000 - t0).toFixed(3));
      b.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {});
    };
    b.on("Page.screencastFrame", (p) => { if (b._escena === id) alCuadro(p); else b.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {}); });
    b._escena = id;
    t0 = Date.now() / 1000;
    await b.send("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
    const hasta = async (s) => { const falta = t0 + s - Date.now() / 1000; if (falta > 0) await espera(falta * 1000); };
    // Fuerza un primer cuadro aunque la pantalla no cambie
    await b.js(`document.body.style.outline='1px solid transparent'; requestAnimationFrame(()=>document.body.style.outline=''); 1`);
    await b.js(`document.querySelectorAll('button[aria-label=Cerrar]').forEach(x => x.click()); 1`);
    try { await LISTA[id](b, hasta); } catch (e) { console.warn(id, "error:", e.message); }
    await hasta(dur);
    await b.send("Page.stopScreencast");
    b._escena = null;
    writeFileSync(`${dir}/tiempos.json`, JSON.stringify({ dur, cuadros }));
    console.log(id, "cuadros:", cuadros.length, "dur:", dur);
  }
} finally { b.cerrar(); }
