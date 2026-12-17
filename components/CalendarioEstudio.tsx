"use client";

import { useEffect, useState } from "react";

type Est = { conectado: boolean; calendario: boolean; desde: string | null; configurado: boolean };

// Calendario de Google del estudio («LAST RULES TATTOO Studio»): lo conecta el administrador una vez
// con la cuenta de Google del estudio. Cada cita se crea ahí y se invita al correo de agenda del tatuador.
export default function CalendarioEstudio() {
  const [e, setE] = useState<Est | null>(null);
  const cargar = () => fetch("/api/google/estudio").then((r) => (r.ok ? r.json() : null)).then(setE).catch(() => setE(null));
  useEffect(() => { cargar(); }, []);
  if (!e) return null; // solo lo ve el administrador (para los demás la API responde 403)

  async function desconectar() {
    if (!confirm("¿Desconectar el calendario del estudio? Las citas nuevas dejarán de crearse en Google hasta que lo vuelvas a conectar.")) return;
    await fetch("/api/google/estudio", { method: "DELETE" });
    cargar();
  }
  return (
    <details className="mb-4 shrink-0 rounded-2xl border border-line/60 bg-navy-soft/60 p-4">
      <summary className="cursor-pointer text-sm font-medium text-bone">
        Calendario del estudio{" "}
        <span className={`ml-1 text-xs font-normal ${e.conectado ? "text-[#3FB37F]" : "text-[#f5a623]"}`}>{e.conectado ? "● conectado" : "● sin conectar"}</span>
      </summary>
      <p className="mt-3 text-xs leading-relaxed text-bone-dim">
        Cada cita que se agenda aquí se crea en un calendario de Google llamado <b>LAST RULES TATTOO Studio</b> y se invita al <b>correo de agenda</b> del
        tatuador (lo escribes en Usuarios). Así le aparece en su Google sin mezclar ni leer su calendario personal.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!e.configurado ? (
          <span className="text-xs text-[#ef6a6a]">Falta configurar GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.</span>
        ) : (
          <a href="/api/google/estudio?conectar=1" className="rounded-lg border border-gold/30 bg-gold/10 px-3 py-1.5 text-sm text-gold-soft hover:bg-gold/20">
            {e.conectado ? "Volver a conectar" : "Conectar la cuenta Google del estudio"}
          </a>
        )}
        {e.conectado && <button onClick={desconectar} className="rounded-lg border border-line px-3 py-1.5 text-sm text-bone-dim hover:text-bone">Desconectar</button>}
      </div>
    </details>
  );
}
