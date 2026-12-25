/**
 * Tipo de cada hoja del dibujo.
 * - "izq" / "dcha": practicable con bisagras a la izquierda / derecha.
 * - "oscilo-izq" / "oscilo-dcha": oscilobatiente (practicable + abatible hacia dentro).
 * - "abatible": solo abatible (bisagras abajo).
 * - "corredera-izq" / "corredera-dcha": hoja corredera que se desplaza hacia ese lado.
 * - "fijo": hoja fija.
 */
export type LeafType =
  | "izq"
  | "dcha"
  | "oscilo-izq"
  | "oscilo-dcha"
  | "abatible"
  | "corredera-izq"
  | "corredera-dcha"
  | "fijo";

/**
 * «inclinado»: fijo con forma de trapecio (p. ej. para escaleras), con un lado superior o inferior inclinado.
 * «perfil-u»: perfil en U para fijación de vidrios, en perspectiva; solo se acota el largo (el ancho de la línea).
 */
export type DrawingKind = "ventana" | "puerta" | "inclinado" | "perfil-u" | "ninguno";

export interface DrawingParams {
  kind: DrawingKind;
  leaves: LeafType[];
  /** Altura en mm del fijo superior (0 = sin fijo). Los fijos se suman al ancho/alto de la ventana/puerta. */
  topFixedMm: number;
  /** Altura en mm del fijo inferior (0 = sin fijo). */
  bottomFixedMm: number;
  /** Anchura en mm del fijo lateral izquierdo (0 = sin fijo). */
  sideLeftMm: number;
  /** Anchura en mm del fijo lateral derecho (0 = sin fijo). */
  sideRightMm: number;
  /** Color del marco (id de FRAME_COLORS). Sin valor: blanco, como siempre. */
  frameColor?: string;
  /** Fijo inclinado: altura del lado izquierdo y del derecho en mm (la base es el ancho de la línea). */
  leftHeightMm?: number;
  rightHeightMm?: number;
  /** Fijo inclinado: qué lado va inclinado (por defecto «arriba», con la base recta abajo). */
  slope?: "arriba" | "abajo";
  /**
   * Persiana (solo ventanas y puertas): manual (cinta) o motorizada. Sin valor: sin persiana.
   * Con persiana, el dibujo engloba todo el conjunto y añade el cajón arriba; el cajón se suma al alto de la ventana/puerta.
   */
  shutter?: ShutterType;
  /** Alto del cajón de la persiana en mm (por defecto 180). */
  shutterBoxMm?: number;
}

export type ShutterType = "manual" | "motor";

export const SHUTTER_LABELS: Record<ShutterType, string> = {
  manual: "Persiana manual",
  motor: "Persiana motorizada",
};

export const DEFAULT_SHUTTER_BOX_MM = 180;

/**
 * Relleno especial del vidrio: cada medio lo pinta con el degradado azul y blanco típico
 * (ver GLASS_STOPS). Va en `fill` de rect y path.
 */
export const GLASS_FILL = "glass";

/** Paradas del degradado del vidrio, en diagonal de arriba a la izquierda a abajo a la derecha. */
export const GLASS_STOPS: { offset: number; color: string }[] = [
  { offset: 0, color: "#9ccbec" },
  { offset: 0.45, color: "#e6f3fc" },
  { offset: 0.55, color: "#ffffff" },
  { offset: 1, color: "#b3d8f1" },
];

export type Primitive =
  | { t: "rect"; x: number; y: number; w: number; h: number; sw: number; fill?: string }
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; sw: number; dash?: boolean }
  | { t: "path"; d: string; sw: number; fill?: string }
  | { t: "circle"; cx: number; cy: number; r: number; sw: number; fill?: string }
  | { t: "text"; x: number; y: number; text: string; size: number; anchor: "start" | "middle" | "end" };

export interface Drawing {
  width: number;
  height: number;
  items: Primitive[];
}

export const LEAF_LABELS: Record<LeafType, string> = {
  izq: "Practicable (bisagras izq.)",
  dcha: "Practicable (bisagras dcha.)",
  "oscilo-izq": "Oscilobatiente (bisagras izq.)",
  "oscilo-dcha": "Oscilobatiente (bisagras dcha.)",
  abatible: "Abatible",
  "corredera-izq": "Corredera ←",
  "corredera-dcha": "Corredera →",
  fijo: "Fijo",
};

export const KIND_LABELS: Record<DrawingKind, string> = {
  ventana: "Ventana",
  puerta: "Puerta",
  inclinado: "Fijo inclinado",
  "perfil-u": "Perfil U (fijación de vidrio)",
  ninguno: "Sin dibujo",
};
