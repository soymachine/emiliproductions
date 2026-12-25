import { useId } from "react";
import { generateDrawing } from "./generate";
import { GLASS_FILL, GLASS_STOPS, type DrawingParams } from "./types";

export function DrawingSvg({
  params,
  widthMm,
  heightMm,
  className,
}: {
  params: DrawingParams;
  widthMm: number;
  heightMm: number;
  className?: string;
}) {
  // Id propio por dibujo: si hay varios en la página (o alguno oculto), cada uno usa su degradado.
  const glassId = `vidrio-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const d = generateDrawing(params, widthMm, heightMm);
  /** Relleno de rect/path: el vidrio va con degradado; las flechas (#000) siguen el color del texto. */
  const fill = (f?: string) => (!f ? "none" : f === GLASS_FILL ? `url(#${glassId})` : f === "#000" ? "currentColor" : f);
  if (!d) {
    return (
      <div className={`flex items-center justify-center text-sm text-slate-400 ${className ?? ""}`}>Sin dibujo</div>
    );
  }
  return (
    <svg
      viewBox={`0 0 ${d.width} ${d.height}`}
      className={className}
      role="img"
      aria-label={`Dibujo ${widthMm} x ${heightMm} mm`}
    >
      <defs>
        <linearGradient id={glassId} x1="0" y1="0" x2="1" y2="1">
          {GLASS_STOPS.map((st) => (
            <stop key={st.offset} offset={st.offset} stopColor={st.color} />
          ))}
        </linearGradient>
      </defs>
      {d.items.map((it, i) => {
        switch (it.t) {
          case "rect":
            return (
              <rect key={i} x={it.x} y={it.y} width={it.w} height={it.h} fill={fill(it.fill)} stroke="currentColor" strokeWidth={it.sw} />
            );
          case "line":
            return (
              <line
                key={i}
                x1={it.x1}
                y1={it.y1}
                x2={it.x2}
                y2={it.y2}
                stroke="currentColor"
                strokeWidth={it.sw}
                strokeDasharray={it.dash ? "4 3" : undefined}
              />
            );
          case "path":
            return <path key={i} d={it.d} fill={fill(it.fill)} stroke="currentColor" strokeWidth={it.sw} />;
          case "circle":
            return <circle key={i} cx={it.cx} cy={it.cy} r={it.r} fill={fill(it.fill)} stroke="currentColor" strokeWidth={it.sw} />;
          case "text":
            return (
              <text key={i} x={it.x} y={it.y} fontSize={it.size} textAnchor={it.anchor} fill="currentColor" fontFamily="Helvetica, Arial, sans-serif">
                {it.text}
              </text>
            );
        }
      })}
    </svg>
  );
}
