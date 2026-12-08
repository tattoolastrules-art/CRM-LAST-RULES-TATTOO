// Lee qué muestra cada módulo en vista celular (para escribir el guion del tutorial).
import { abrir, espera } from "./cdp.mjs";
const b = await abrir();
try {
  await b.entrar();
  const modulos = process.argv.slice(2).length ? process.argv.slice(2) : ["Flujos", "Omnicanal", "CRM", "Reservas", "Planner", "Agenda", "Sitio", "Funciones", "Usuarios", "Manual", "Avisos"];
  for (const mod of modulos) {
    await b.tocar(mod);
    await espera(1800);
    const info = await b.js(`(() => {
      const main = document.querySelector('main') || document.body;
      const txt = main.innerText.replace(/\\n{2,}/g, '\\n').slice(0, 650);
      const botones = [...main.querySelectorAll('button')].map(x => (x.innerText||x.title||x.getAttribute('aria-label')||'').trim().replace(/\\s+/g,' ')).filter(Boolean).map(s=>s.slice(0,40)).slice(0, 30);
      return { txt, botones };
    })()`);
    console.log(`\n===== ${mod} =====\n${info.txt}\n-- botones: ${info.botones.join(" | ")}`);
  }
} finally { b.cerrar(); }
