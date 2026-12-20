"use client";

import { FilePlus2, Plus } from "lucide-react";
import { useState } from "react";
import { CATEGORY_LABELS } from "@/lib/defaults";
import { newId } from "@/lib/db";
import { DrawingSvg } from "@/lib/drawings/DrawingSvg";
import { formatEuros } from "@/lib/money";
import type { ArticleCategory, ArticleType, QuoteLine, Totals, VatRate } from "@/lib/types";
import { QuoteLineCard } from "./QuoteLineCard";
import { Button, Empty, Field, Modal, Select } from "./ui";

/**
 * Piezas comunes de los editores de presupuestos, facturas pro forma y facturas directas:
 * la lista de líneas (con el catálogo de artículos), el IVA y los totales.
 */

export function lineFromArticle(a: ArticleType): QuoteLine {
  return {
    id: newId(),
    articleTypeId: a.id,
    description: a.name,
    drawing: structuredClone(a.drawing),
    widthMm: a.defaultWidthMm,
    heightMm: a.defaultHeightMm,
    quantity: 1,
    unitPriceCents: a.defaultPriceCents,
  };
}

/** Lista de líneas editable con el botón «Añadir artículo». */
export function LinesEditor({
  lines,
  onChange,
  articles,
  readOnly,
  emptyText,
  version = 0,
}: {
  lines: QuoteLine[];
  onChange: (lines: QuoteLine[]) => void;
  articles: ArticleType[];
  readOnly?: boolean;
  emptyText: string;
  /** Cambia al aplicar un descuento, para que cada línea vuelva a mostrar su precio. */
  version?: number;
}) {
  const [picking, setPicking] = useState(false);
  return (
    <>
      <div className="mt-2 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Artículos</h2>
        {lines.length ? (
          <span className="text-sm text-muted-foreground">
            {lines.length} {lines.length === 1 ? "línea" : "líneas"}
          </span>
        ) : null}
      </div>
      {lines.length === 0 ? <Empty icon={<FilePlus2 />}>{emptyText}</Empty> : null}
      {lines.map((line, i) => (
        <QuoteLineCard
          key={`${line.id}-${version}`}
          line={line}
          index={i}
          count={lines.length}
          readOnly={Boolean(readOnly)}
          onChange={(l) => onChange(lines.map((x) => (x.id === l.id ? l : x)))}
          onRemove={() => onChange(lines.filter((x) => x.id !== line.id))}
          onDuplicate={() => onChange([...lines.slice(0, i + 1), { ...structuredClone(line), id: newId() }, ...lines.slice(i + 1)])}
          onMove={(dir) => {
            const next = [...lines];
            const j = i + dir;
            [next[i], next[j]] = [next[j], next[i]];
            onChange(next);
          }}
        />
      ))}
      {!readOnly ? (
        <Button variant="outline" size="lg" className="min-h-16 bg-card/60" onClick={() => setPicking(true)}>
          <Plus />
          Añadir artículo
        </Button>
      ) : null}
      {picking ? (
        <ArticlePicker
          articles={articles}
          onClose={() => setPicking(false)}
          onPick={(a) => {
            onChange([...lines, lineFromArticle(a)]);
            setPicking(false);
          }}
        />
      ) : null}
    </>
  );
}

export function ArticlePicker({ articles, onPick, onClose }: { articles: ArticleType[]; onPick: (a: ArticleType) => void; onClose: () => void }) {
  const active = articles.filter((a) => a.active);
  return (
    <Modal title="Añadir artículo" onClose={onClose} wide>
      {(Object.keys(CATEGORY_LABELS) as ArticleCategory[]).map((cat) => {
        const items = active.filter((a) => a.category === cat);
        if (!items.length) return null;
        return (
          <section key={cat} className="mb-6">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{CATEGORY_LABELS[cat]}</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {items.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onPick(a)}
                  className="flex flex-col items-center rounded-lg border bg-card p-3 text-center transition hover:border-primary hover:bg-accent"
                >
                  <DrawingSvg params={a.drawing} widthMm={a.defaultWidthMm} heightMm={a.defaultHeightMm} className="mb-2 h-24 w-full text-slate-800" />
                  <span className="text-sm font-medium leading-tight">{a.name}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {active.length === 0 ? <Empty>No hay artículos activos en el catálogo.</Empty> : null}
    </Modal>
  );
}

export function VatField({ value, onChange, disabled }: { value: VatRate; onChange: (v: VatRate) => void; disabled?: boolean }) {
  return (
    <Field label="IVA">
      <Select
        value={String(value)}
        onValueChange={(v) => onChange(Number(v) as VatRate)}
        disabled={disabled}
        options={[
          { value: "21", label: "21% (general)" },
          { value: "10", label: "10% (reforma de vivienda)" },
        ]}
      />
    </Field>
  );
}

export function TotalsSummary({ totals, vatRate }: { totals: Totals; vatRate: VatRate }) {
  return (
    <dl className="tabular mt-2 flex flex-col gap-1.5 rounded-lg bg-muted/60 p-4">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Base imponible</dt>
        <dd>{formatEuros(totals.subtotalCents)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted-foreground">IVA {vatRate}%</dt>
        <dd>{formatEuros(totals.vatCents)}</dd>
      </div>
      <div className="mt-1 flex justify-between border-t pt-2 text-2xl font-bold text-primary">
        <dt>Total</dt>
        <dd>{formatEuros(totals.totalCents)}</dd>
      </div>
    </dl>
  );
}
