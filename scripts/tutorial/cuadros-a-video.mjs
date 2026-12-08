// Convierte los cuadros grabados de cada escena en un mp4 de 30 fps (y copia su voz) para el editor Remotion.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const FF = path.resolve("tools/ffmpeg-8.1.1-essentials_build/bin/ffmpeg.exe");
const PUB = "tutorial-video/editor/public";
mkdirSync(PUB + "/escenas", { recursive: true });
mkdirSync(PUB + "/voz", { recursive: true });
const ids = readdirSync("tutorial-video/cuadros").sort();
const meta = {};
for (const id of ids) {
  const dir = path.resolve(`tutorial-video/cuadros/${id}`);
  const { dur, cuadros } = JSON.parse(readFileSync(dir + "/tiempos.json", "utf8"));
  if (!cuadros.length) throw new Error(id + ": sin cuadros");
  const lineas = ["ffconcat version 1.0"];
  cuadros.forEach((t, i) => {
    const sig = i + 1 < cuadros.length ? cuadros[i + 1] : dur;
    const ini = i === 0 ? 0 : t;
    lineas.push(`file '${String(i).padStart(5, "0")}.jpg'`, `duration ${Math.max(0.001, sig - ini).toFixed(3)}`);
  });
  lineas.push(`file '${String(cuadros.length - 1).padStart(5, "0")}.jpg'`);
  writeFileSync(dir + "/lista.txt", lineas.join("\n"));
  const r = spawnSync(FF, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", dir + "/lista.txt",
    "-vf", "fps=30,scale=780:1688:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-preset", "medium",
    "-t", String(dur), path.resolve(`${PUB}/escenas/${id}.mp4`)], { encoding: "utf8" });
  if (r.status) throw new Error(id + ": " + r.stderr);
  copyFileSync(`tutorial-video/voz/escenas/${id}.wav`, `${PUB}/voz/${id}.wav`);
  meta[id] = dur;
  console.log(id, dur);
}
const guion = JSON.parse(readFileSync("scripts/tutorial/guion.json", "utf8"));
writeFileSync("tutorial-video/editor/src/escenas.json", JSON.stringify(guion.map((g) => ({ id: g.id, titulo: g.titulo, texto: g.texto, dur: meta[g.id] })), null, 1));
