import { frameColor } from "./colors";
import { insetPolygon, pathFrom, slopedLengthMm, slopedSides, type Pt } from "./shapes";
import { DEFAULT_SHUTTER_BOX_MM, GLASS_FILL, type Drawing, type DrawingParams, type LeafType, type Primitive, type ShutterType } from "./types";

/** Tamaño máximo (en unidades del dibujo) del hueco; el resto es margen para las cotas. */
const BOX = 240;
const PAD = 6;
const DIM_TEXT = 19;
/** Texto de las cotas parciales (cada fijo y el hueco central). */
const PART_TEXT = 15;
const FRAME = 5;

const STROKE_FRAME = 1.6;
const STROKE = 0.9;
const STROKE_SYMBOL = 0.7;

interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
  type: LeafType;
}

const fmt = (n: number) => String(Math.round(n));

/** Cadena de cotas horizontal: marcas en cada x y la medida (mm) centrada en cada tramo. */
function hDim(xs: number[], y: number, mm: number[], size: number): Primitive[] {
  const out: Primitive[] = [{ t: "line", x1: xs[0], y1: y, x2: xs[xs.length - 1], y2: y, sw: STROKE_SYMBOL }];
  for (const x of xs) out.push({ t: "line", x1: x, y1: y - 4, x2: x, y2: y + 4, sw: STROKE_SYMBOL });
  mm.forEach((v, i) => {
    const w = xs[i + 1] - xs[i];
    const label = fmt(v);
    // Si no cabe, letra más pequeña; si ni así, se omite.
    const fit = Math.min(size, (w - 2) / (label.length * 0.58));
    if (fit >= 8) out.push({ t: "text", x: (xs[i] + xs[i + 1]) / 2, y: y + fit + 3, text: label, size: Math.round(fit * 10) / 10, anchor: "middle" });
  });
  return out;
}

/** Cadena de cotas vertical: marcas en cada y y la medida (mm) a la derecha de cada tramo. */
function vDim(ys: number[], x: number, mm: number[], size: number, side: "right" | "left" = "right"): Primitive[] {
  const out: Primitive[] = [{ t: "line", x1: x, y1: ys[0], x2: x, y2: ys[ys.length - 1], sw: STROKE_SYMBOL }];
  for (const y of ys) out.push({ t: "line", x1: x - 4, y1: y, x2: x + 4, y2: y, sw: STROKE_SYMBOL });
  mm.forEach((v, i) => {
    const h = ys[i + 1] - ys[i];
    const label = fmt(v);
    const fit = Math.min(size, h - 2, 46 / (label.length * 0.58));
    if (fit >= 8)
      out.push({
        t: "text",
        x: side === "right" ? x + 5 : x - 5,
        y: (ys[i] + ys[i + 1]) / 2 + fit * 0.36,
        text: label,
        size: Math.round(fit * 10) / 10,
        anchor: side === "right" ? "start" : "end",
      });
  });
  return out;
}

function arrow(x1: number, y: number, x2: number, sw: number): Primitive[] {
  const dir = x2 > x1 ? 1 : -1;
  const head = 6;
  return [
    { t: "line", x1, y1: y, x2, y2: y, sw },
    {
      t: "path",
      d: `M ${x2} ${y} L ${x2 - dir * head} ${y - head / 2} L ${x2 - dir * head} ${y + head / 2} Z`,
      sw,
      fill: "#000",
    },
  ];
}

/** Ancho (en unidades del dibujo) del perfil de cada hoja cuando el marco lleva color. */
const SASH = 3;

function leafSymbol(c: Cell, isDoor: boolean, color?: string): Primitive[] {
  const out: Primitive[] = [];
  const inset = c.type === "fijo" ? 0 : 3;
  const x0 = c.x + inset;
  const y0 = c.y + inset;
  const x1 = c.x + c.w - inset;
  const y1 = c.y + c.h - inset;
  const ym = (y0 + y1) / 2;
  const xm = (x0 + x1) / 2;

  if (c.type !== "fijo") {
    out.push({ t: "rect", x: x0, y: y0, w: x1 - x0, h: y1 - y0, sw: STROKE, fill: color ?? GLASS_FILL });
    // Con color, el perfil de la hoja se pinta y el vidrio va dentro.
    if (color) out.push({ t: "rect", x: x0 + SASH, y: y0 + SASH, w: x1 - x0 - 2 * SASH, h: y1 - y0 - 2 * SASH, sw: 0.5, fill: GLASS_FILL });
  }

  const handle = (side: "left" | "right") => {
    const hx = side === "left" ? x0 + 4 : x1 - 4;
    const hy = isDoor ? y0 + (y1 - y0) * 0.55 : ym;
    out.push({ t: "line", x1: hx, y1: hy - 6, x2: hx, y2: hy + 6, sw: 2 });
  };

  // Convención: el vértice del triángulo señala el lado de la maneta.
  const turnFromLeft = () => {
    out.push({ t: "line", x1: x0, y1: y0, x2: x1, y2: ym, sw: STROKE_SYMBOL, dash: true });
    out.push({ t: "line", x1: x0, y1: y1, x2: x1, y2: ym, sw: STROKE_SYMBOL, dash: true });
  };
  const turnFromRight = () => {
    out.push({ t: "line", x1: x1, y1: y0, x2: x0, y2: ym, sw: STROKE_SYMBOL, dash: true });
    out.push({ t: "line", x1: x1, y1: y1, x2: x0, y2: ym, sw: STROKE_SYMBOL, dash: true });
  };
  const tilt = () => {
    out.push({ t: "line", x1: x0, y1: y1, x2: xm, y2: y0, sw: STROKE_SYMBOL, dash: true });
    out.push({ t: "line", x1: x1, y1: y1, x2: xm, y2: y0, sw: STROKE_SYMBOL, dash: true });
  };

  switch (c.type) {
    case "izq":
      turnFromLeft();
      handle("right");
      break;
    case "dcha":
      turnFromRight();
      handle("left");
      break;
    case "oscilo-izq":
      turnFromLeft();
      tilt();
      handle("right");
      break;
    case "oscilo-dcha":
      turnFromRight();
      tilt();
      handle("left");
      break;
    case "abatible":
      tilt();
      break;
    case "corredera-izq": {
      const len = Math.min((x1 - x0) * 0.6, 60);
      out.push(...arrow(xm + len / 2, ym, xm - len / 2, 1));
      handle("right");
      break;
    }
    case "corredera-dcha": {
      const len = Math.min((x1 - x0) * 0.6, 60);
      out.push(...arrow(xm - len / 2, ym, xm + len / 2, 1));
      handle("left");
      break;
    }
    case "fijo":
      if (c.w > 14 && c.h > 14) out.push({ t: "text", x: xm, y: ym + 5, text: "F", size: 14, anchor: "middle" });
      break;
  }
  return out;
}

/**
 * Icono del accionamiento de la persiana, a la derecha y a media altura:
 * manual = cinta (línea fina con un puntito abajo); motorizada = circulito con una estrella dentro.
 */
function shutterIcon(type: ShutterType, cx: number, cy: number): Primitive[] {
  if (type === "manual") {
    return [
      { t: "line", x1: cx, y1: cy - 14, x2: cx, y2: cy + 12, sw: 0.6 },
      { t: "circle", cx, cy: cy + 13.5, r: 1.6, sw: 0.4, fill: "#000" },
    ];
  }
  const R = 6.5;
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 4.4 : 1.8;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${i ? "L" : "M"} ${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return [
    { t: "circle", cx, cy, r: R, sw: 0.8, fill: "#ffffff" },
    { t: "path", d: pts.join(" ") + " Z", sw: 0.3, fill: "#000" },
  ];
}

/**
 * Genera el dibujo de una ventana/puerta a partir de sus parámetros y medidas (mm).
 * Devuelve primitivas independientes del medio, que se pintan en SVG (web) o en el PDF.
 */
export function generateDrawing(p: DrawingParams, widthMm: number, heightMm: number): Drawing | null {
  if (p.kind === "ninguno") return null;
  if (p.kind === "inclinado") return generateSloped(p, widthMm, heightMm);
  if (p.kind === "perfil-u") return generateProfileU(p, widthMm);
  // El ancho y el alto de la línea son los de la ventana/puerta. Los fijos y el cajón de la persiana se suman.
  const wMm = Math.max(widthMm || 0, 100);
  const hMm = Math.max(heightMm || 0, 100);
  const pos = (v: number | undefined) => Math.max(0, v || 0);
  const leftMm = pos(p.sideLeftMm);
  const rightMm = pos(p.sideRightMm);
  const topMm = pos(p.topFixedMm);
  const botMm = pos(p.bottomFixedMm);
  const shutter = p.shutter;
  const boxMm = shutter ? p.shutterBoxMm || DEFAULT_SHUTTER_BOX_MM : 0;
  const frameWMm = leftMm + wMm + rightMm;
  const frameHMm = topMm + hMm + botMm;
  const s = Math.min(BOX / frameWMm, BOX / (frameHMm + boxMm));
  const W = frameWMm * s;
  const H = frameHMm * s;
  const boxH = boxMm * s;
  const isDoor = p.kind === "puerta";
  // Conjunto con persiana: recuadro que lo engloba todo. El icono del accionamiento va fuera, a la derecha.
  const ENC = shutter ? 3 : 0;
  /** Espacio a la derecha del recuadro para el icono (separado de la caja). */
  const ICON_SPACE = shutter ? 22 : 0;
  const ex = PAD;
  const ey = PAD;
  const ox = ex + ENC;
  const oy = ey + boxH + ENC;
  const encW = ENC + W + ENC;
  const encH = boxH + ENC + H + (isDoor ? 0 : ENC);
  const items: Primitive[] = [];

  const color = frameColor(p.frameColor)?.fill;
  if (shutter) {
    items.push({ t: "rect", x: ex, y: ey, w: encW, h: encH, sw: STROKE_FRAME, fill: "#ffffff" });
    // Cajón: una fila arriba a todo lo ancho.
    items.push({ t: "rect", x: ex, y: ey, w: encW, h: boxH, sw: STROKE_FRAME, fill: color ?? "#ffffff" });
    items.push(...shutterIcon(shutter, ex + encW + ICON_SPACE / 2 + 2, oy + H / 2));
  }

  // Marco
  items.push({ t: "rect", x: ox, y: oy, w: W, h: H, sw: STROKE_FRAME, fill: color });
  const ix = ox + FRAME;
  const iy = oy + FRAME;
  const iw = W - 2 * FRAME;
  // En puertas no hay perfil inferior completo, solo umbral.
  const ih = isDoor ? H - FRAME - 1.5 : H - 2 * FRAME;
  items.push({ t: "rect", x: ix, y: iy, w: iw, h: ih, sw: STROKE, fill: color ? "#ffffff" : undefined });
  if (isDoor) {
    // Suelo
    items.push({ t: "line", x1: ex - 4, y1: oy + H, x2: ex + Math.max(encW, W) + 4, y2: oy + H, sw: 2.2 });
  }

  // Reparto del hueco interior en zonas (proporcional a los mm).
  const topH = topMm * s;
  const botH = botMm * s;
  const leftW = leftMm * s;
  const rightW = rightMm * s;

  const cells: Cell[] = [];
  const midY = iy + topH;
  const midH = Math.max(ih - topH - botH, 10);
  const midX = ix + leftW;
  const midW = Math.max(iw - leftW - rightW, 10);

  if (topH > 0) cells.push({ x: ix, y: iy, w: iw, h: topH, type: "fijo" });
  if (botH > 0) cells.push({ x: ix, y: midY + midH, w: iw, h: botH, type: "fijo" });
  if (leftW > 0) cells.push({ x: ix, y: midY, w: leftW, h: midH, type: "fijo" });
  if (rightW > 0) cells.push({ x: midX + midW, y: midY, w: rightW, h: midH, type: "fijo" });

  const leaves = p.leaves.length ? p.leaves : (["fijo"] as LeafType[]);
  const lw = midW / leaves.length;
  leaves.forEach((type, i) => cells.push({ x: midX + i * lw, y: midY, w: lw, h: midH, type }));

  for (const c of cells) {
    // Los fijos son vidrio en toda la celda; las hojas pintan su vidrio en leafSymbol.
    items.push({ t: "rect", x: c.x, y: c.y, w: c.w, h: c.h, sw: STROKE, fill: c.type === "fijo" ? GLASS_FILL : undefined });
    items.push(...leafSymbol(c, isDoor, color));
  }

  // Cotas en mm. Si hay fijos, primero una cadena con cada sección y, más afuera, la total.
  const hasH = leftMm > 0 || rightMm > 0;
  const hasV = topMm > 0 || botMm > 0 || boxMm > 0;

  const dy1 = oy + H + 16;
  const dy2 = hasH ? dy1 + 40 : dy1;
  if (hasH) {
    const xs = [ox, ...(leftMm > 0 ? [midX] : []), ...(rightMm > 0 ? [midX + midW] : []), ox + W];
    const mm = [...(leftMm > 0 ? [leftMm] : []), widthMm || 0, ...(rightMm > 0 ? [rightMm] : [])];
    items.push(...hDim(xs, dy1, mm, PART_TEXT));
  }
  items.push(...hDim([ox, ox + W], dy2, [(widthMm || 0) + leftMm + rightMm], DIM_TEXT));

  const dx1 = Math.max(ox + W, ex + encW + ICON_SPACE) + 14;
  const dx2 = hasV ? dx1 + 54 : dx1;
  // Con persiana, la cadena empieza por el cajón y la cota total abarca todo el conjunto.
  const top = shutter ? ey : oy;
  if (hasV) {
    const ys = [top, ...(shutter ? [oy] : []), ...(topMm > 0 ? [midY] : []), ...(botMm > 0 ? [midY + midH] : []), oy + H];
    const mm = [
      ...(shutter ? [boxMm] : []),
      ...(topMm > 0 ? [topMm] : []),
      heightMm || 0,
      ...(botMm > 0 ? [botMm] : []),
    ];
    items.push(...vDim(ys, dx1, mm, PART_TEXT));
  }
  items.push(...vDim([top, oy + H], dx2, [(heightMm || 0) + boxMm + topMm + botMm], DIM_TEXT));

  return { width: dx2 + 48, height: dy2 + 30, items };
}

/**
 * Fijo inclinado (trapecio rectángulo): base recta y dos lados verticales de distinta altura.
 * El lado inclinado puede ir arriba (base abajo) o abajo (lado recto arriba).
 */
function generateSloped(p: DrawingParams, widthMm: number, heightMm: number): Drawing {
  const { left, right } = slopedSides(p, heightMm);
  const wMm = Math.max(widthMm || 0, 100);
  const lMm = Math.max(left, 50);
  const rMm = Math.max(right, 50);
  const maxMm = Math.max(lMm, rMm);
  const s = Math.min(BOX / wMm, BOX / maxMm);
  const W = wMm * s;
  const H = maxMm * s;
  const L = lMm * s;
  const R = rMm * s;
  const ox = 58; // margen izquierdo para la cota del lado izquierdo
  const up = (p.slope ?? "arriba") === "arriba";
  // Margen superior: con el inclinado arriba, para su medida; con el inclinado abajo, para la cota de la base.
  const oy = up ? 26 : 50;
  // Vértices en sentido horario empezando abajo a la izquierda.
  const outer: Pt[] = up
    ? [
        { x: ox, y: oy + H },
        { x: ox, y: oy + H - L },
        { x: ox + W, y: oy + H - R },
        { x: ox + W, y: oy + H },
      ]
    : [
        { x: ox, y: oy + L },
        { x: ox, y: oy },
        { x: ox + W, y: oy },
        { x: ox + W, y: oy + R },
      ];
  const color = frameColor(p.frameColor)?.fill;
  const inner = insetPolygon(outer, FRAME);
  const items: Primitive[] = [
    { t: "path", d: pathFrom(outer), sw: STROKE_FRAME, fill: color ?? "#ffffff" },
    { t: "path", d: pathFrom(inner), sw: STROKE, fill: GLASS_FILL },
  ];
  const cx = inner.reduce((a, q) => a + q.x, 0) / inner.length;
  const cy = inner.reduce((a, q) => a + q.y, 0) / inner.length;
  items.push({ t: "text", x: cx, y: cy + 5, text: "F", size: 14, anchor: "middle" });

  // Cotas: base, lado izquierdo (a la izquierda), lado derecho (a la derecha) e inclinado.
  const yLeftTop = up ? oy + H - L : oy;
  const yLeftBot = up ? oy + H : oy + L;
  const yRightTop = up ? oy + H - R : oy;
  const yRightBot = up ? oy + H : oy + R;
  // La base (lado recto) se acota por su lado: abajo, o arriba si el inclinado va abajo.
  items.push(...hDim([ox, ox + W], up ? oy + H + 16 : oy - 40, [widthMm], DIM_TEXT));
  items.push(...vDim([yLeftTop, yLeftBot], ox - 14, [left], DIM_TEXT, "left"));
  items.push(...vDim([yRightTop, yRightBot], ox + W + 14, [right], DIM_TEXT, "right"));

  // Longitud del lado inclinado, junto a su punto medio y hacia fuera.
  const a = up ? outer[1] : outer[0];
  const b = up ? outer[2] : outer[3];
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const off = up ? -9 : 22;
  items.push({ t: "text", x: mx, y: my + off, text: `${slopedLengthMm(widthMm, left, right)}`, size: 15, anchor: "middle" });

  return { width: ox + W + 14 + 54, height: oy + H + 46, items };
}

/** Mezcla un color hex con blanco (amount > 0) o con negro (amount < 0). */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const target = amount > 0 ? 255 : 0;
  const k = Math.abs(amount);
  const ch = (v: number) => Math.round(v + (target - v) * k);
  const [r, g, b] = [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255)];
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/**
 * Perfil en U para fijación de vidrios, en perspectiva: la sección en U delante (abajo a la izquierda)
 * y el perfil alejándose en diagonal hacia arriba a la derecha. No va a escala: solo se acota el largo.
 */
function generateProfileU(p: DrawingParams, lengthMm: number): Drawing {
  const A = 36; // ancho exterior de la U
  const B = 32; // alto exterior
  const T = 5; // grueso de las alas
  const TF = 5; // grueso del fondo
  const E = { x: 205, y: -112 }; // dirección del largo (diagonal)

  const base = frameColor(p.frameColor)?.fill ?? "#dfe3e7";
  const light = shade(base, 0.4);
  const dark = shade(base, -0.35);
  const mid = shade(base, -0.15);
  const SECTION = "#d9dde1"; // corte del aluminio

  // Origen: esquina superior izquierda de la sección delantera.
  const ox = PAD + 2;
  const oy = PAD + 4 - E.y;
  const pt = (x: number, y: number): Pt => ({ x: ox + x, y: oy + y });
  const far = (q: Pt): Pt => ({ x: q.x + E.x, y: q.y + E.y });
  /** Cara formada al extruir el segmento a-b a lo largo del perfil. */
  const face = (a: Pt, b: Pt, fill: string): Primitive => ({ t: "path", d: pathFrom([a, b, far(b), far(a)]), sw: STROKE, fill });

  const items: Primitive[] = [
    // De atrás hacia delante, para que lo de delante tape lo de detrás.
    face(pt(T, B - TF), pt(A - T, B - TF), mid), // fondo de la U por dentro
    face(pt(T, 0), pt(T, B - TF), dark), // cara interior del ala izquierda
    face(pt(0, 0), pt(T, 0), light), // canto del ala izquierda
    face(pt(A - T, 0), pt(A, 0), light), // canto del ala derecha
    face(pt(A, 0), pt(A, B), base), // cara exterior derecha
    {
      t: "path",
      d: pathFrom([pt(0, 0), pt(T, 0), pt(T, B - TF), pt(A - T, B - TF), pt(A - T, 0), pt(A, 0), pt(A, B), pt(0, B)]),
      sw: STROKE,
      fill: SECTION,
    },
  ];

  // Cota del largo, paralela a la arista inferior derecha y desplazada hacia fuera.
  const len = Math.hypot(E.x, E.y);
  const n = { x: -E.y / len, y: E.x / len }; // perpendicular hacia abajo a la derecha
  const a0 = pt(A, B);
  const a1 = far(a0);
  const off = 16;
  const d0 = { x: a0.x + n.x * off, y: a0.y + n.y * off };
  const d1 = { x: a1.x + n.x * off, y: a1.y + n.y * off };
  const tick = (q: Pt): Primitive => ({ t: "line", x1: q.x - n.x * 5, y1: q.y - n.y * 5, x2: q.x + n.x * 5, y2: q.y + n.y * 5, sw: STROKE_SYMBOL });
  items.push(
    { t: "line", x1: a0.x + n.x * 3, y1: a0.y + n.y * 3, x2: d0.x + n.x * 4, y2: d0.y + n.y * 4, sw: 0.4 },
    { t: "line", x1: a1.x + n.x * 3, y1: a1.y + n.y * 3, x2: d1.x + n.x * 4, y2: d1.y + n.y * 4, sw: 0.4 },
    { t: "line", x1: d0.x, y1: d0.y, x2: d1.x, y2: d1.y, sw: STROKE_SYMBOL },
    tick(d0),
    tick(d1),
  );
  if (lengthMm > 0) {
    const mx = (d0.x + d1.x) / 2 + n.x * 16;
    const my = (d0.y + d1.y) / 2 + n.y * 16 + DIM_TEXT * 0.35;
    items.push({ t: "text", x: mx, y: my, text: fmt(lengthMm), size: DIM_TEXT, anchor: "start" });
  }

  return { width: ox + A + E.x + 40, height: oy + B + off + 40, items };
}
