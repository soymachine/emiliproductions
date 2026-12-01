/**
 * Texto con negritas de las descripciones.
 *
 * Se guarda como texto normal: cada línea separada por "\n" y las partes en negrita
 * entre dobles asteriscos ("Perfil **RPT**"). El usuario nunca ve los asteriscos: el
 * editor los convierte en negrita real y el PDF y la vista web también.
 * Así los presupuestos antiguos (sin asteriscos) siguen funcionando igual.
 */

export interface Segment {
  text: string;
  bold: boolean;
}

/** Trocea una línea en partes normales y en negrita. */
export function parseLine(line: string): Segment[] {
  const out: Segment[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last), bold: false });
  return out;
}

/** Texto completo → líneas troceadas. */
export function parseRichText(text: string): Segment[][] {
  return (text || "").split("\n").map(parseLine);
}

/** Líneas troceadas → texto con asteriscos (une trozos contiguos del mismo tipo). */
export function serializeRichText(lines: Segment[][]): string {
  return lines
    .map((segs) => {
      const merged: Segment[] = [];
      for (const s of segs) {
        if (!s.text) continue;
        const prev = merged[merged.length - 1];
        if (prev && prev.bold === s.bold) prev.text += s.text;
        else merged.push({ ...s });
      }
      return merged.map((s) => (s.bold ? `**${s.text}**` : s.text)).join("");
    })
    .join("\n");
}

/** Texto sin las marcas de negrita (para títulos, búsquedas…). */
export function plainText(text: string): string {
  return parseRichText(text)
    .map((segs) => segs.map((s) => s.text).join(""))
    .join("\n");
}
