// Audio del sistema (solo navegador): música de fondo + voz del CRM.
// - La voz son mp3 grabados una vez con ElevenLabs (public/voz/<clave>.mp3).
//   Si falta el archivo, se usa la voz del dispositivo como respaldo.
// - Mientras la voz habla, la música baja sola ("ducking") para no taparla.
// GainNode y no audio.volume: en iPhone audio.volume se ignora.

import guion from "./voz-guion.json";

const MUSICA = "/sounds/boot.mp3";
const MUSICA_BASE = 0.22; // volumen de la música sola
const MUSICA_BAJO_VOZ = 0.07; // volumen de la música mientras habla la voz

export interface Mezcla {
  hablando: (si: boolean) => void;
  detener: (ms: number) => void;
}

export function iniciarMusica(): Mezcla | null {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    const audio = new Audio(MUSICA);
    audio.loop = true;
    const ctx = new Ctx();
    const gain = ctx.createGain();
    ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(MUSICA_BASE, ctx.currentTime + 1.5);
    audio.play().catch(() => {});
    let detenida = false;
    const ir = (v: number, seg: number) => {
      const t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(v, t + seg);
    };
    return {
      hablando: (si) => { if (!detenida) ir(si ? MUSICA_BAJO_VOZ : MUSICA_BASE, si ? 0.25 : 0.6); },
      detener: (ms) => {
        if (detenida) return;
        detenida = true;
        ir(0, ms / 1000);
        setTimeout(() => { audio.pause(); ctx.close().catch(() => {}); }, ms + 100);
      },
    };
  } catch {
    return null;
  }
}

// ---- respaldo: voz del dispositivo ----
const VOCES_LATINAS = ["salome", "dalia", "paloma", "sabina", "paulina", "elena", "camila", "francisca", "google español de estados unidos"];
function vozDispositivo(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const latinas = voices.filter((x) => /^es[-_]/i.test(x.lang || "") && !/^es[-_]es$/i.test(x.lang || ""));
  for (const n of VOCES_LATINAS) {
    const v = latinas.find((x) => x.name.toLowerCase().includes(n));
    if (v) return v;
  }
  return latinas[0] || voices.find((x) => x.lang?.toLowerCase().startsWith("es")) || null;
}
/**
 * Narra un texto continuo (un solo mp3, lectura fluida) y avisa cuándo empieza cada
 * segmento, para sincronizar las animaciones con la voz. Si falta el mp3, usa la voz
 * del dispositivo.
 */
export function narrar(clave: string, segmentos: string[], onSegmento: (i: number) => void, mezcla?: Mezcla | null): Promise<void> {
  const texto = segmentos.join(" ");
  const inicios: number[] = [];
  let acc = 0;
  for (const s of segmentos) { inicios.push(acc / texto.length); acc += s.length + 1; }
  let siguiente = 0;
  const avanzar = (frac: number) => {
    while (siguiente < inicios.length && inicios[siguiente] <= frac) onSegmento(siguiente++);
  };
  return new Promise((resolve) => {
    let listo = false;
    let reloj: ReturnType<typeof setInterval> | undefined;
    const fin = () => {
      if (listo) return;
      listo = true;
      if (reloj) clearInterval(reloj);
      avanzar(1);
      mezcla?.hablando(false);
      resolve();
    };
    let enRespaldo = false;
    const respaldo = () => {
      if (listo || enRespaldo) return;
      enRespaldo = true;
      if (reloj) clearInterval(reloj);
      // voz del dispositivo: sigue el texto con los límites de palabra; si el
      // navegador no los da, avanza por tiempo estimado
      const t0 = Date.now();
      const dur = texto.length * 72;
      reloj = setInterval(() => avanzar((Date.now() - t0) / dur), 150);
      try {
        const u = new SpeechSynthesisUtterance(texto);
        const v = vozDispositivo();
        if (v) u.voice = v;
        u.lang = v?.lang || "es-US";
        u.onboundary = (e) => avanzar(e.charIndex / texto.length);
        u.onend = fin;
        u.onerror = fin;
        window.speechSynthesis.speak(u);
      } catch { /* solo animación */ }
      setTimeout(fin, dur + 4000);
    };
    mezcla?.hablando(true);
    const a = new Audio(`/voz/${clave}.mp3`);
    actual = a;
    a.onended = fin;
    a.onerror = respaldo;
    a.onplaying = () => {
      if (reloj) return;
      reloj = setInterval(() => { if (a.duration) avanzar(a.currentTime / a.duration); }, 100);
    };
    a.play().catch(respaldo);
  });
}

let actual: HTMLAudioElement | null = null;
/** Corta la narración en curso (botón saltar). */
export function callar() {
  try { actual?.pause(); window.speechSynthesis?.cancel?.(); } catch { /* nada */ }
}

const G = guion;
/** Narración del encendido: saludo con el nombre (si hay audio propio) + sistemas. */
export function guionArranque(nombre: string) {
  const n = (nombre || "").split(" ")[0].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const saludos = G.arranque.saludos as Record<string, string>;
  const k = saludos[n] ? n : "general";
  return {
    clave: `arranque-${k}`,
    // 0 = saludo, 1..n = cada sistema, último = final
    segmentos: [`${saludos[k]} ${G.arranque.intro}`, ...G.arranque.pasos.map((p) => p.voz), G.arranque.final],
  };
}

/** Narración de las novedades: 0 = intro, 1..n = cada novedad, último = cierre. */
export function guionNovedades() {
  return { clave: "novedades", segmentos: [G.novedades.intro, ...G.novedades.items.map((x) => x.voz), G.novedades.cierre] };
}
