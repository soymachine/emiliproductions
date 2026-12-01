import { Fragment } from "react";
import { parseRichText } from "@/lib/richText";

/** Muestra una descripción en pantalla con sus negritas y saltos de línea. */
export function RichDescription({ text }: { text: string }) {
  return (
    <p className="font-medium">
      {parseRichText(text).map((segs, i) => (
        <Fragment key={i}>
          {i > 0 ? <br /> : null}
          {segs.map((seg, j) => (seg.bold ? <strong key={j} className="font-bold">{seg.text}</strong> : <Fragment key={j}>{seg.text}</Fragment>))}
        </Fragment>
      ))}
    </p>
  );
}
