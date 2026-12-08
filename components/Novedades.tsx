"use client";

// Presentación de una versión nueva del CRM: aparece UNA vez por versión, con la
// voz del sistema contando cada novedad mientras las tarjetas entran animadas.

import { useEffect, useRef, useState } from "react";
import { Database, Images, HardDriveUpload, ShieldCheck, MessageCircle, Mic, Sparkles, ArrowRight } from "lucide-react";
import guion from "@/lib/voz-guion.json";
import { iniciarMusica, decir, type Mezcla } from "@/lib/voz";
import { Logo } from "./Logo";

export const VERSION = guion.version;
const ICONOS = [Database, Images, HardDriveUpload, ShieldCheck, MessageCircle, Mic];

export default function Novedades({ onDone }: { onDone: () => void }) {
  const [fase, setFase] = useState<"portada" | "lista" | "fin">("portada");
  const [visibles, setVisibles] = useState(0);
  const [activo, setActivo] = useState(-1);
  const corriendo = useRef(false);
  const cancelado = useRef(false);
  const musica = useRef<Mezcla | null>(null);
  const items = guion.novedades.items;

  useEffect(() => {
    for (const c of ["nov-intro", ...items.map((_, i) => `nov-${i + 1}`), "nov-cierre"]) {
      const l = document.createElement("link");
      l.rel = "prefetch"; l.href = `/voz/${c}.mp3`; l.as = "audio";
      document.head.appendChild(l);
    }
    return () => { cancelado.current = true; musica.current?.detener(0); window.speechSynthesis?.cancel?.(); };
  }, [items]);

  function cerrar() {
    cancelado.current = true;
    musica.current?.detener(600);
    window.speechSynthesis?.cancel?.();
    onDone();
  }

  async function empezar() {
    if (corriendo.current) return;
    corriendo.current = true;
    musica.current = iniciarMusica(); // dentro del clic: si no, el navegador bloquea el audio
    const m = musica.current;
    setFase("lista");
    await decir("nov-intro", guion.novedades.intro, m);
    for (let i = 0; i < items.length; i++) {
      if (cancelado.current) return;
      setVisibles(i + 1);
      setActivo(i);
      await decir(`nov-${i + 1}`, items[i].voz, m);
    }
    if (cancelado.current) return;
    setActivo(-1);
    setFase("fin");
    await decir("nov-cierre", guion.novedades.cierre, m);
    musica.current?.detener(2500);
  }

  return (
    <div className="fixed inset-0 z-[110] flex flex-col items-center overflow-y-auto bg-navy px-5 py-8" style={{ height: "100dvh" }}>
      <style>{`
        @keyframes novIn { from { opacity: 0; transform: translateY(26px) scale(.96); filter: blur(6px) } to { opacity: 1; transform: none; filter: none } }
        @keyframes novShine { 0% { background-position: -200% 0 } 100% { background-position: 200% 0 } }
        @keyframes novPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(197,160,89,.0) } 50% { box-shadow: 0 0 40px -6px rgba(197,160,89,.65) } }
        @keyframes novOrb { 0%,100% { transform: translate(-50%,-50%) scale(1) } 50% { transform: translate(-50%,-50%) scale(1.15) } }
        @keyframes novRise { 0% { transform: translateY(0); opacity: 0 } 15% { opacity: .9 } 100% { transform: translateY(-110vh); opacity: 0 } }
        .nov-in { animation: novIn .8s cubic-bezier(.2,.8,.2,1) both }
        .nov-shine { background: linear-gradient(110deg, #C5A059 20%, #fff3d6 40%, #C5A059 60%); background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: novShine 3.2s linear infinite }
        .nov-activo { animation: novPulse 1.6s ease-in-out infinite; border-color: rgba(197,160,89,.7) !important }
      `}</style>

      {/* fondo: resplandor que respira + chispas doradas que suben */}
      <div className="pointer-events-none fixed left-1/2 top-1/3 h-[620px] w-[620px] rounded-full" style={{ background: "radial-gradient(circle, rgba(197,160,89,.16), transparent 65%)", animation: "novOrb 6s ease-in-out infinite" }} />
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {Array.from({ length: 22 }, (_, i) => (
          <span key={i} className="absolute bottom-0 rounded-full bg-gold"
            style={{ left: `${(i * 37 + 11) % 100}%`, width: 2 + (i % 3), height: 2 + (i % 3), animation: `novRise ${7 + (i % 6)}s linear ${(i * 0.7) % 8}s infinite` }} />
        ))}
      </div>

      {fase === "portada" ? (
        <div className="relative z-10 my-auto flex flex-col items-center text-center">
          <div className="nov-in"><Logo size={84} /></div>
          <div className="nov-in mt-6 flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1 text-[11px] uppercase tracking-[0.3em] text-gold" style={{ animationDelay: ".2s" }}>
            <Sparkles size={13} /> Nueva versión
          </div>
          <div className="nov-in nov-shine mt-4 font-display text-6xl font-bold tracking-wider sm:text-7xl" style={{ animationDelay: ".35s" }}>
            OS {VERSION}
          </div>
          <div className="nov-in mt-3 max-w-xs text-[13px] text-bone-dim" style={{ animationDelay: ".5s" }}>
            Last Rules se renovó por dentro. Mira todo lo nuevo en un minuto.
          </div>
          <button onClick={empezar} className="nov-in group mt-10 flex items-center gap-2 rounded-full bg-gold px-7 py-3 text-sm font-semibold text-navy shadow-[0_0_50px_-8px_rgba(197,160,89,.8)] transition hover:scale-105" style={{ animationDelay: ".7s" }}>
            Ver las novedades <ArrowRight size={16} className="transition group-hover:translate-x-1" />
          </button>
          <button onClick={cerrar} className="nov-in mt-6 text-[11px] text-bone-dim/60 hover:underline" style={{ animationDelay: ".9s" }}>ahora no</button>
        </div>
      ) : (
        <div className="relative z-10 w-full max-w-lg">
          <div className="nov-in mb-6 flex items-center justify-center gap-3">
            <Logo size={40} />
            <div>
              <div className="nov-shine font-display text-2xl font-bold tracking-wider">LAST RULES OS {VERSION}</div>
              <div className="text-[10px] uppercase tracking-[0.3em] text-bone-dim">Lo nuevo del sistema</div>
            </div>
          </div>

          <div className="space-y-3">
            {items.slice(0, visibles).map((it, i) => {
              const Icono = ICONOS[i] || Sparkles;
              return (
                <div key={i} className={`nov-in glass flex items-start gap-3 rounded-2xl border border-gold/15 p-4 transition ${activo === i ? "nov-activo" : ""}`}>
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${activo === i ? "bg-gold text-navy" : "bg-gold/15 text-gold"} transition`}>
                    <Icono size={20} />
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-bone">{it.titulo}</div>
                    <div className="text-[12.5px] leading-snug text-bone-dim">{it.detalle}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* progreso */}
          <div className="mt-5 flex justify-center gap-1.5">
            {items.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all duration-500 ${i < visibles ? "w-6 bg-gold" : "w-1.5 bg-line"}`} />
            ))}
          </div>

          {fase === "fin" ? (
            <div className="nov-in mt-8 text-center">
              <div className="nov-shine font-display text-xl tracking-widest">HECHO POR PRODY-G STUDIOS</div>
              <button onClick={cerrar} className="mt-5 inline-flex items-center gap-2 rounded-full bg-gold px-7 py-3 text-sm font-semibold text-navy shadow-[0_0_50px_-8px_rgba(197,160,89,.8)] transition hover:scale-105">
                Entrar al Templo <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <div className="mt-8 text-center">
              <button onClick={cerrar} className="text-[11px] text-bone-dim/60 hover:underline">saltar</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
