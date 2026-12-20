import { frameColorLabel } from "./drawings/colors";
import { measuresLabel } from "./drawings/shapes";
import type { InvoiceLine, QuoteLine } from "./types";

/** Líneas de factura a partir de las de un presupuesto o pro forma: sin dibujo, con su color y medidas en texto. */
export function toInvoiceLines(lines: QuoteLine[]): InvoiceLine[] {
  return lines.map((l) => ({
    description: l.description,
    widthMm: l.widthMm,
    heightMm: l.heightMm,
    quantity: l.quantity,
    unitPriceCents: l.unitPriceCents,
    color: l.drawing.kind !== "ninguno" ? frameColorLabel(l.drawing.frameColor) : "",
    measuresText: measuresLabel(l.drawing, l.widthMm, l.heightMm),
  }));
}
