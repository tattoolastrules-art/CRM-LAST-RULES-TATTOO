// Hoja de contacto: 6 cuadros repartidos en el tiempo de una escena (para revisar)
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const FF = "tools/ffmpeg-8.1.1-essentials_build/bin/ffmpeg.exe";
for (const id of process.argv.slice(2)) {
  const V = process.env.TUT ? "-" + process.env.TUT : "";
  const dir = `tutorial-video/cuadros${V}/${id}`;
  const { dur, cuadros } = JSON.parse(readFileSync(dir + "/tiempos.json", "utf8"));
  const pick = [0.08, 0.25, 0.42, 0.58, 0.75, 0.95].map((f) => { const s = f * dur; let k = 0; cuadros.forEach((c, i) => { if (c <= s) k = i; }); return k; });
  const ins = pick.flatMap((k) => ["-i", `${dir}/${String(k).padStart(5, "0")}.jpg`]);
  const fc = pick.map((_, i) => `[${i}]scale=260:-1[v${i}]`).join(";") + ";" + pick.map((_, i) => `[v${i}]`).join("") + `hstack=inputs=${pick.length}`;
  spawnSync(FF, ["-y", "-loglevel", "error", ...ins, "-filter_complex", fc, `tutorial-video/hoja${V}-${id}.jpg`]);
}
