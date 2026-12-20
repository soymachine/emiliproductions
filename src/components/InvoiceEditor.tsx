"use client";

import { ArrowDown, ArrowUp, Copy, FilePlus2, ListPlus, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { clientSnapshot, createDirectInvoice, newId, updateInvoice, type InvoiceDraft } from "@/lib/db";
import { FRAME_COLORS } from "@/lib/drawings/colors";
import { toInvoiceLines } from "@/lib/invoiceLines";
import { centsToInput, computeTotals, formatEuros, lineTotalCents, parseEurosToCents } from "@/lib/money";
import type { ArticleType, Client, ClientSnapshot, InvoiceLine } from "@/lib/types";
import { BoldTextEditor } from "./BoldTextEditor";
import { ClientPicker } from "./ClientPicker";
import { ArticlePicker, lineFromArticle, TotalsSummary, VatField } from "./DocEditorParts";
import { DiscountBox } from "./DiscountBox";
import { Button, Card, CardTitle, Empty, ErrorBox, Field, Input, Textarea } from "./ui";

/** Línea en edición: la de la factura más un id solo para la pantalla (no se guarda). */
type EditLine = InvoiceLine & { key: string };

const toEdit = (l: InvoiceLine): EditLine => ({
  ...l,
  // El texto de medidas se edita tal cual; si la línea no lo tenía, se escribe a partir de ancho × alto.
  measuresText: l.measuresText ?? (l.widthMm > 0 && l.heightMm > 0 ? `${l.widthMm} × ${l.heightMm} mm` : ""),
  key: newId(),
});
const fromEdit = ({ key: _key, ...l }: EditLine): InvoiceLine => ({ ...l, color: l.color?.trim() ?? "", measuresText: l.measuresText?.trim() ?? "" });

const COLOR_OPTIONS = FRAME_COLORS.map((c) => (c.ref ? `${c.name} (${c.ref})` : c.name));

/**
 * Editor de facturas: crea una factura directamente (sin presupuesto) o corrige una ya creada
 * (cliente, artículos, precios, IVA…). Las facturas no llevan dibujos: medidas y color van en texto.
 */
export function InvoiceEditor({
  invoiceId,
  number,
  paidCents = 0,
  initial,
  clients: initialClients,
  articles,
}: {
  /** Sin id: factura nueva. */
  invoiceId?: string;
  number?: string;
  paidCents?: number;
  initial: InvoiceDraft;
  clients: Client[];
  articles: ArticleType[];
}) {
  const router = useRouter();
  const [d, setD] = useState({ ...initial, lines: initial.lines.map(toEdit) });
  const [clients, setClients] = useState(initialClients);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [picking, setPicking] = useState(false);
  const [linesVersion, setLinesVersion] = useState(0);
  const totals = useMemo(() => computeTotals(d.lines, d.vatRate), [d.lines, d.vatRate]);

  const update = (patch: Partial<typeof d>) => {
    setD((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };
  const setLines = (lines: EditLine[]) => update({ lines });
  const setClientField = (k: keyof ClientSnapshot, v: string) => update({ client: { ...d.client, [k]: v } });

  // Aviso al cerrar o recargar la página con cambios sin guardar.
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  async function save() {
    setError(null);
    if (!d.clientId) return setError(new Error("Elige un cliente."));
    if (!d.client.name.trim()) return setError(new Error("El cliente tiene que tener nombre."));
    if (!d.lines.length) return setError(new Error("Añade al menos una línea."));
    if (!invoiceId && !confirm("Se creará la factura con el siguiente número correlativo. ¿Continuar?")) return;
    setBusy(true);
    try {
      const draft: InvoiceDraft = { ...d, lines: d.lines.map(fromEdit) };
      if (invoiceId) {
        await updateInvoice(invoiceId, draft);
        setDirty(false);
        router.push(`/facturas/ver/?id=${invoiceId}`);
      } else {
        const id = await createDirectInvoice(draft);
        setDirty(false);
        router.push(`/facturas/ver/?id=${id}`);
      }
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  return (
    <>
      <ErrorBox error={error} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardTitle>Cliente</CardTitle>
            <ClientPicker
              clients={clients}
              selectedId={d.clientId}
              snapshot={d.client}
              onSelect={(c) => update({ clientId: c.id, client: clientSnapshot(c) })}
              onCreated={(c) => {
                setClients((prev) => [...prev, c].sort((a, b) => a.name.localeCompare(b.name)));
                update({ clientId: c.id, client: clientSnapshot(c) });
              }}
            />
            {d.clientId ? (
              <div className="mt-5 border-t pt-4">
                <p className="mb-3 text-sm text-muted-foreground">
                  Datos del cliente que salen en esta factura. Puedes cambiarlos aquí sin tocar la ficha del cliente.
                </p>
                <div className="grid gap-3 sm:grid-cols-6">
                  <Field label="Nombre / razón social" className="sm:col-span-4">
                    <Input value={d.client.name} onChange={(e) => setClientField("name", e.target.value)} />
                  </Field>
                  <Field label="NIF" className="sm:col-span-2">
                    <Input value={d.client.nif} onChange={(e) => setClientField("nif", e.target.value)} />
                  </Field>
                  <Field label="Dirección" className="sm:col-span-6">
                    <Input value={d.client.address} onChange={(e) => setClientField("address", e.target.value)} />
                  </Field>
                  <Field label="C.P." className="sm:col-span-2">
                    <Input value={d.client.postalCode} onChange={(e) => setClientField("postalCode", e.target.value)} />
                  </Field>
                  <Field label="Población" className="sm:col-span-2">
                    <Input value={d.client.city} onChange={(e) => setClientField("city", e.target.value)} />
                  </Field>
                  <Field label="Provincia" className="sm:col-span-2">
                    <Input value={d.client.province} onChange={(e) => setClientField("province", e.target.value)} />
                  </Field>
                </div>
              </div>
            ) : null}
          </Card>

          <div className="mt-2 flex items-baseline justify-between">
            <h2 className="text-lg font-semibold tracking-tight">Artículos</h2>
            {d.lines.length ? (
              <span className="text-sm text-muted-foreground">
                {d.lines.length} {d.lines.length === 1 ? "línea" : "líneas"}
              </span>
            ) : null}
          </div>
          {d.lines.length === 0 ? <Empty icon={<FilePlus2 />}>Añade el primer artículo de la factura.</Empty> : null}
          <datalist id="invoice-colors">
            {COLOR_OPTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {d.lines.map((line, i) => (
            <InvoiceLineCard
              key={`${line.key}-${linesVersion}`}
              line={line}
              index={i}
              count={d.lines.length}
              onChange={(l) => setLines(d.lines.map((x) => (x.key === l.key ? l : x)))}
              onRemove={() => setLines(d.lines.filter((x) => x.key !== line.key))}
              onDuplicate={() => setLines([...d.lines.slice(0, i + 1), { ...line, key: newId() }, ...d.lines.slice(i + 1)])}
              onMove={(dir) => {
                const next = [...d.lines];
                [next[i], next[i + dir]] = [next[i + dir], next[i]];
                setLines(next);
              }}
            />
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <Button variant="outline" size="lg" className="min-h-16 bg-card/60" onClick={() => setPicking(true)}>
              <Plus />
              Añadir artículo del catálogo
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="min-h-16 bg-card/60"
              onClick={() =>
                setLines([...d.lines, toEdit({ description: "", widthMm: 0, heightMm: 0, quantity: 1, unitPriceCents: 0, color: "", measuresText: "" })])
              }
            >
              <ListPlus />
              Añadir línea en blanco
            </Button>
          </div>

          <Card>
            <CardTitle description="Opcional. Salen en el PDF, encima de la forma de pago.">Anotaciones</CardTitle>
            <Textarea rows={3} value={d.annotations} onChange={(e) => update({ annotations: e.target.value })} />
          </Card>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-8 lg:self-start">
          <Card className="flex flex-col gap-3">
            {number ? (
              <p className="text-sm text-muted-foreground">
                Número: <strong className="font-mono text-foreground">{number}</strong> (no cambia)
              </p>
            ) : null}
            <Field label="Fecha de la factura" hint={invoiceId ? "Tiene que ser del mismo año." : undefined}>
              <Input type="date" value={d.date} onChange={(e) => update({ date: e.target.value })} />
            </Field>
            <VatField value={d.vatRate} onChange={(vatRate) => update({ vatRate })} />
            <TotalsSummary totals={totals} vatRate={d.vatRate} />
            {paidCents > totals.totalCents ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Ya hay cobrados {formatEuros(paidCents)}, más que el nuevo total. Revisa los cobros después de guardar.
              </p>
            ) : null}
          </Card>

          {d.lines.length > 0 ? (
            <DiscountBox
              lines={d.lines}
              vatRate={d.vatRate}
              onApply={(lines) => {
                setLines(lines);
                setLinesVersion((v) => v + 1);
              }}
            />
          ) : null}

          <Button onClick={save} disabled={busy}>
            <Save />
            {busy ? "Guardando…" : invoiceId ? "Guardar cambios" : "Crear factura"}
          </Button>
          <Button variant="ghost" onClick={() => router.push(invoiceId ? `/facturas/ver/?id=${invoiceId}` : "/facturas/")} disabled={busy}>
            Cancelar
          </Button>
        </aside>
      </div>

      {picking ? (
        <ArticlePicker
          articles={articles}
          onClose={() => setPicking(false)}
          onPick={(a) => {
            setLines([...d.lines, toEdit(toInvoiceLines([lineFromArticle(a)])[0])]);
            setPicking(false);
          }}
        />
      ) : null}
    </>
  );
}

const btn =
  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-30 [&_svg]:size-4";

function InvoiceLineCard({
  line,
  index,
  count,
  onChange,
  onRemove,
  onDuplicate,
  onMove,
}: {
  line: EditLine;
  index: number;
  count: number;
  onChange: (l: EditLine) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const [price, setPrice] = useState(line.unitPriceCents ? centsToInput(line.unitPriceCents) : "");
  const set = (patch: Partial<EditLine>) => onChange({ ...line, ...patch });
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <span className="mt-8 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">{index + 1}</span>
        <div className="flex flex-1 flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-700">Descripción</span>
          <BoldTextEditor value={line.description} onChange={(description) => set({ description })} minLines={3} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-6">
        <Field label="Medidas" className="xl:col-span-2">
          <Input value={line.measuresText ?? ""} placeholder="Ej.: 1200 × 1000 mm" onChange={(e) => set({ measuresText: e.target.value })} />
        </Field>
        <Field label="Color" className="xl:col-span-2">
          <Input list="invoice-colors" value={line.color ?? ""} placeholder="Sin indicar" onChange={(e) => set({ color: e.target.value })} />
        </Field>
        <Field label="Cantidad">
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={line.quantity || ""}
            onChange={(e) => set({ quantity: Number(e.target.value) || 0 })}
          />
        </Field>
        <Field label="Precio (€)">
          <Input
            inputMode="decimal"
            value={price}
            placeholder="0,00"
            onChange={(e) => {
              setPrice(e.target.value);
              set({ unitPriceCents: parseEurosToCents(e.target.value) ?? 0 });
            }}
            onBlur={() => setPrice(line.unitPriceCents ? centsToInput(line.unitPriceCents) : "")}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 text-sm">
          <button type="button" className={btn} onClick={onDuplicate}>
            <Copy />
            Duplicar
          </button>
          <button type="button" className={btn} disabled={index === 0} onClick={() => onMove(-1)} aria-label="Subir" title="Subir">
            <ArrowUp />
          </button>
          <button type="button" className={btn} disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Bajar" title="Bajar">
            <ArrowDown />
          </button>
          <button type="button" className={btn + " text-destructive hover:bg-red-50"} onClick={onRemove}>
            <Trash2 />
            Quitar
          </button>
        </div>
        <span className="tabular text-lg font-bold">{formatEuros(lineTotalCents(line.quantity, line.unitPriceCents))}</span>
      </div>
    </Card>
  );
}
