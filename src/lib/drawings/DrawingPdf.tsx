import { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Svg, Text } from "@react-pdf/renderer";
import { generateDrawing } from "./generate";
import { GLASS_FILL, GLASS_STOPS, type DrawingParams } from "./types";

/** El vidrio va con el degradado azul y blanco; el resto de rellenos, tal cual. */
const fill = (f?: string) => (!f ? "none" : f === GLASS_FILL ? "url(#vidrio)" : f);

/** Mismo dibujo que DrawingSvg pero con las primitivas de @react-pdf/renderer. */
export function DrawingPdf({
  params,
  widthMm,
  heightMm,
  size,
}: {
  params: DrawingParams;
  widthMm: number;
  heightMm: number;
  /** Lado máximo en puntos PDF. */
  size: number;
}) {
  const d = generateDrawing(params, widthMm, heightMm);
  if (!d) return null;
  const k = size / Math.max(d.width, d.height);
  return (
    <Svg width={d.width * k} height={d.height * k} viewBox={`0 0 ${d.width} ${d.height}`}>
      <Defs>
        <LinearGradient id="vidrio" x1={0} y1={0} x2={1} y2={1}>
          {GLASS_STOPS.map((st) => (
            <Stop key={st.offset} offset={st.offset} stopColor={st.color} />
          ))}
        </LinearGradient>
      </Defs>
      {d.items.map((it, i) => {
        switch (it.t) {
          case "rect":
            return <Rect key={i} x={it.x} y={it.y} width={it.w} height={it.h} fill={fill(it.fill)} stroke="#000" strokeWidth={it.sw} />;
          case "line":
            return (
              <Line
                key={i}
                x1={it.x1}
                y1={it.y1}
                x2={it.x2}
                y2={it.y2}
                stroke="#000"
                strokeWidth={it.sw}
                strokeDasharray={it.dash ? "4 3" : undefined}
              />
            );
          case "path":
            return <Path key={i} d={it.d} fill={fill(it.fill)} stroke="#000" strokeWidth={it.sw} />;
          case "circle":
            return <Circle key={i} cx={it.cx} cy={it.cy} r={it.r} fill={fill(it.fill)} stroke="#000" strokeWidth={it.sw} />;
          case "text":
            return (
              <Text key={i} x={it.x} y={it.y} textAnchor={it.anchor} fill="#000" style={{ fontSize: it.size, fontFamily: "Helvetica" }}>
                {it.text}
              </Text>
            );
        }
      })}
    </Svg>
  );
}
