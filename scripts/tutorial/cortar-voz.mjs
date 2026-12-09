// Corta las 3 tandas de voz en una pista por escena (por las pausas largas) y anota la duración de cada una.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const FF = "tools/ffmpeg-8.1.1-essentials_build/bin/ffmpeg.exe";
const V = process.env.TUT ? "-" + process.env.TUT : "";
const guion = JSON.parse(readFileSync(`scripts/tutorial/guion${V}.json`, "utf8"));
const tandas = V ? [[0, 5], [5, 10]] : [[0, 5], [5, 10], [10, 14]];
const DIR = `tutorial-video/voz${V}`;
mkdirSync(DIR + "/escenas", { recursive: true });

const duraciones = {};
tandas.forEach(([a, b], i) => {
  const f = `${DIR}/tanda${i + 1}.mp3`;
  const err = spawnSync(FF, ["-hide_banner", "-i", f, "-af", "silencedetect=noise=-38dB:d=0.9", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const total = (() => { const m = err.match(/Duration: (\d+):(\d+):([\d.]+)/); return +m[1] * 3600 + +m[2] * 60 + +m[3]; })();
  const ini = [...err.matchAll(/silence_start: ([\d.]+)/g)].map((m) => +m[1]);
  const fin = [...err.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
  const cortes = ini.map((s, k) => (s + fin[k]) / 2).filter((c) => c > 2 && c < total - 2);
  if (cortes.length !== b - a - 1) throw new Error(`tanda${i + 1}: esperaba ${b - a - 1} pausas y hay ${cortes.length}`);
  const bordes = [0, ...cortes, total];
  for (let k = 0; k < b - a; k++) {
    const esc = guion[a + k];
    const out = `${DIR}/escenas/${esc.id}.wav`;
    spawnSync(FF, ["-y", "-hide_banner", "-loglevel", "error", "-i", f, "-ss", String(bordes[k]), "-to", String(bordes[k + 1]),
      "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,apad=pad_dur=0.6",
      "-ar", "48000", "-ac", "1", out]);
    const d = spawnSync(FF, ["-hide_banner", "-i", out, "-f", "null", "-"], { encoding: "utf8" }).stderr.match(/time=(\d+):(\d+):([\d.]+)/g).pop().match(/(\d+):(\d+):([\d.]+)/);
    duraciones[esc.id] = +(+d[1] * 3600 + +d[2] * 60 + +d[3]).toFixed(2);
  }
});
writeFileSync(DIR + "/duraciones.json", JSON.stringify(duraciones, null, 1));
console.log(duraciones, "total", Object.values(duraciones).reduce((x, y) => x + y, 0).toFixed(1));
