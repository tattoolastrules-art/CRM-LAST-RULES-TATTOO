"use client";

// Editor de foto antes de subir: recorte con proporción, mover (arrastrar), zoom,
// girar, voltear y ajustes de luz/contraste/color. Funciona con dedo y con mouse.
import { useEffect, useRef, useState } from "react";
import { RotateCw, FlipHorizontal, RefreshCcw, Check, X, SkipForward } from "lucide-react";

export type Proporcion = { id: string; label: string; valor: number | null }; // null = la de la foto
export const PROPORCIONES: Proporcion[] = [
  { id: "orig", label: "Original", valor: null },
  { id: "1:1", label: "Cuadrada", valor: 1 },
  { id: "4:5", label: "Vertical 4:5", valor: 4 / 5 },
  { id: "3:4", label: "Retrato 3:4", valor: 3 / 4 },
  { id: "16:9", label: "Horizontal", valor: 16 / 9 },
];

interface Props {
  file: File;
  titulo?: string; // p. ej. "Foto 2 de 5"
  proporcion?: string; // id de PROPORCIONES sugerida
  maxDim?: number;
  onListo: (b: Blob) => void;
  onSinEditar?: () => void;
  onCancelar: () => void;
}

export default function ImageEditor({ file, titulo, proporcion = "orig", maxDim = 1600, onListo, onSinEditar, onCancelar }: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [prop, setProp] = useState(proporcion);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0); // 0, 90, 180, 270
  const [flip, setFlip] = useState(false);
  const [off, setOff] = useState({ x: 0, y: 0 }); // desplazamiento en px del marco
  const [luz, setLuz] = useState(100);
  const [contraste, setContraste] = useState(100);
  const [color, setColor] = useState(100);
  const [ancho, setAncho] = useState(340);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const medir = () => setAncho(Math.min(420, window.innerWidth - 48));
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  const girada = rot % 180 !== 0;
  const iw = img ? (girada ? img.height : img.width) : 1;
  const ih = img ? (girada ? img.width : img.height) : 1;
  const aspecto = PROPORCIONES.find((p) => p.id === prop)?.valor ?? iw / ih;
  const fw = ancho;
  const fh = Math.round(Math.min(fw / aspecto, 460));
  const fwReal = Math.round(fh * aspecto); // si el alto se topó, el ancho se ajusta

  // La foto siempre cubre el marco: el desplazamiento no deja bordes vacíos
  const cubrePantalla = Math.max(fwReal / iw, fh / ih) * zoom;
  const limX = Math.max(0, (iw * cubrePantalla - fwReal) / 2);
  const limY = Math.max(0, (ih * cubrePantalla - fh) / 2);
  const ajustar = (o: { x: number; y: number }) => ({ x: Math.max(-limX, Math.min(limX, o.x)), y: Math.max(-limY, Math.min(limY, o.y)) });
  const offA = ajustar(off);

  function dibujar(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (!img) return;
    const k = w / fwReal; // de px de pantalla a px de salida
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.filter = `brightness(${luz}%) contrast(${contraste}%) saturate(${color}%)`;
    ctx.translate(w / 2 + offA.x * k, h / 2 + offA.y * k);
    ctx.rotate((rot * Math.PI) / 180);
    if (flip) ctx.scale(-1, 1);
    const cubrir = Math.max(w / iw, h / ih) * zoom;
    ctx.scale(cubrir, cubrir);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !img) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(fwReal * dpr);
    cv.height = Math.round(fh * dpr);
    const ctx = cv.getContext("2d");
    if (ctx) dibujar(ctx, cv.width, cv.height);
  });

  function reiniciar() {
    setZoom(1); setRot(0); setFlip(false); setOff({ x: 0, y: 0 });
    setLuz(100); setContraste(100); setColor(100);
  }

  function exportar() {
    if (!img) return;
    // tamaño de salida: lo más grande posible sin pasar maxDim ni la resolución real
    const escalaMax = Math.max(fwReal / iw, fh / ih) * zoom; // px pantalla por px de foto
    let w = Math.round(fwReal / escalaMax);
    let h = Math.round(fh / escalaMax);
    const r = Math.min(1, maxDim / Math.max(w, h));
    w = Math.max(1, Math.round(w * r));
    h = Math.max(1, Math.round(h * r));
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    dibujar(ctx, w, h);
    cv.toBlob((b) => b && onListo(b), "image/jpeg", 0.85);
  }

  const deslizador = (label: string, v: number, set: (n: number) => void, min = 50, max = 150) => (
    <label className="block">
      <span className="flex justify-between text-[11px] text-bone-dim">
        {label} <span>{v}%</span>
      </span>
      <input type="range" min={min} max={max} value={v} onChange={(e) => set(Number(e.target.value))} className="w-full accent-[#c9a24a]" />
    </label>
  );

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3" role="dialog" aria-modal="true">
      <div className="glass flex max-h-full w-full max-w-[480px] flex-col overflow-auto rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="font-display text-base text-bone">Editar foto</div>
            {titulo && <div className="text-[11px] text-bone-dim">{titulo}</div>}
          </div>
          <button onClick={onCancelar} className="text-bone-dim hover:text-bone" aria-label="Cancelar"><X size={18} /></button>
        </div>

        <div className="mb-3 flex flex-wrap gap-1.5">
          {PROPORCIONES.map((p) => (
            <button
              key={p.id}
              onClick={() => { setProp(p.id); setOff({ x: 0, y: 0 }); }}
              className={`rounded-full border px-2.5 py-1 text-[11px] ${prop === p.id ? "border-gold/60 bg-gold/15 text-gold" : "border-line text-bone-dim"}`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex justify-center">
          <canvas
            ref={canvasRef}
            style={{ width: fwReal, height: fh, touchAction: "none" }}
            className="cursor-grab rounded-lg bg-black/40 outline outline-1 outline-gold/40 active:cursor-grabbing"
            onPointerDown={(e) => {
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, ox: offA.x, oy: offA.y };
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              setOff(ajustar({ x: drag.current.ox + e.clientX - drag.current.x, y: drag.current.oy + e.clientY - drag.current.y }));
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          />
        </div>
        <p className="mt-1 text-center text-[10.5px] text-bone-dim">Arrastra la foto para encuadrarla. Lo que queda dentro del marco es lo que se sube.</p>

        <div className="mt-3 space-y-2">
          <label className="block">
            <span className="flex justify-between text-[11px] text-bone-dim">Acercar <span>{Math.round(zoom * 100)}%</span></span>
            <input type="range" min={100} max={300} value={Math.round(zoom * 100)} onChange={(e) => setZoom(Number(e.target.value) / 100)} className="w-full accent-[#c9a24a]" />
          </label>
          {deslizador("Luz", luz, setLuz)}
          {deslizador("Contraste", contraste, setContraste)}
          {deslizador("Color", color, setColor, 0, 200)}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => { setRot((r) => (r + 90) % 360); setOff({ x: 0, y: 0 }); }} className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-bone-dim hover:text-bone"><RotateCw size={14} /> Girar</button>
          <button onClick={() => setFlip((f) => !f)} className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-bone-dim hover:text-bone"><FlipHorizontal size={14} /> Voltear</button>
          <button onClick={reiniciar} className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-bone-dim hover:text-bone"><RefreshCcw size={14} /> Deshacer cambios</button>
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {onSinEditar && (
            <button onClick={onSinEditar} className="flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-sm text-bone-dim hover:text-bone"><SkipForward size={15} /> Subir sin editar</button>
          )}
          <button onClick={exportar} disabled={!img} className="flex items-center gap-1.5 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-navy hover:bg-gold-soft disabled:opacity-40"><Check size={15} /> Usar esta foto</button>
        </div>
      </div>
    </div>
  );
}
