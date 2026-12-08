// Audio del sistema (solo navegador): música de fondo + voz del CRM.
// - La voz son mp3 grabados una vez con ElevenLabs (public/voz/<clave>.mp3).
//   Si falta el archivo, se usa la voz del dispositivo como respaldo.
// - Mientras la voz habla, la música baja sola ("ducking") para no taparla.
// GainNode y no audio.volume: en iPhone audio.volume se ignora.

const MUSICA = "/sounds/boot.mp3";
const MUSICA_BASE = 0.14; // volumen de la música sola
const MUSICA_BAJO_VOZ = 0.04; // volumen de la música mientras habla la voz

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
function hablarDispositivo(texto: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const u = new SpeechSynthesisUtterance(texto);
      const v = vozDispositivo();
      if (v) u.voice = v;
      u.lang = v?.lang || "es-US";
      u.rate = 1.02;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
      setTimeout(resolve, Math.max(2500, texto.length * 90));
    } catch {
      resolve();
    }
  });
}

/** Dice una frase del sistema con la voz del CRM (o la del dispositivo si falta el mp3). */
export function decir(clave: string, texto: string, mezcla?: Mezcla | null): Promise<void> {
  return new Promise((resolve) => {
    let listo = false;
    const fin = () => { if (!listo) { listo = true; mezcla?.hablando(false); resolve(); } };
    mezcla?.hablando(true);
    const a = new Audio(`/voz/${clave}.mp3`);
    a.onended = fin;
    a.onerror = () => { if (!listo) hablarDispositivo(texto).then(fin); };
    a.play().catch(() => { if (!listo) hablarDispositivo(texto).then(fin); });
    setTimeout(fin, Math.max(6000, texto.length * 120)); // por si nunca termina
  });
}

/** Clave del saludo según el nombre del usuario. */
export function claveSaludo(nombre: string): string {
  const n = (nombre || "").split(" ")[0].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return ["alejandro", "chato", "jose", "fabian", "juan"].includes(n) ? `saludo-${n}` : "saludo-general";
}
