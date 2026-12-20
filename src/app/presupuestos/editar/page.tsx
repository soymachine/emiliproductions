"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ClientPicker } from "@/components/ClientPicker";
import { LinesEditor, TotalsSummary, VatField } from "@/components/DocEditorParts";
import { Copy, Download, Receipt, Save, Check, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardTitle, ErrorBox, Field, Input, Loading, Modal, PageHeader, Textarea } from "@/components/ui";
import { fillQuoteNotes } from "@/lib/defaults";
import {
  clientSnapshot,
  convertQuoteToInvoice,
  deleteQuote,
  getQuote,
  getSettings,
  listArticleTypes,
  listClients,
  newId,
  saveQuote,
  type QuoteDraft,
} from "@/lib/db";
import { addDaysIso, todayIso } from "@/lib/dates";
import { computeTotals, formatEuros } from "@/lib/money";
import { buildQuotePdf, type BuiltPdf } from "@/lib/pdf/download";
import { PdfPreview } from "@/components/PdfPreview";
import { useIsViewer } from "@/components/AuthGate";
import { DiscountBox } from "@/components/DiscountBox";
import { useAsync } from "@/lib/useAsync";
import type { ArticleType, Client, CompanySettings, Quote } from "@/lib/types";

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <QuoteEditorLoader />
    </Suspense>
  );
}

function QuoteEditorLoader() {
  const viewer = useIsViewer();
  const params = useSearchParams();
  const id = params.get("id");
  const duplicateOf = params.get("duplicar");
  const presetClient = params.get("cliente");
  // Tras guardar un presupuesto nuevo para ver su PDF, la página se recarga con ?pdf=… y abre la vista previa.
  const autoPdf = params.get("pdf") as PdfLayout | null;
  const { data, error, loading } = useAsync(async () => {
    const [quote, clients, articles, settings] = await Promise.all([
      id || duplicateOf ? getQuote((id || duplicateOf)!) : Promise.resolve(null),
      // El usuario de consulta no tiene acceso a la colección de clientes: usa la copia guardada en el presupuesto.
      viewer ? Promise.resolve([]) : listClients(),
      listArticleTypes(),
      getSettings(),
    ]);
    return { quote, clients, articles, settings };
  }, [id, duplicateOf, viewer]);

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  if (id && !data.quote) return <ErrorBox error="Presupuesto no encontrado." />;
  if (viewer && !id) return <ErrorBox error="Tu usuario es de solo consulta: no puede crear presupuestos." />;

  const today = todayIso();
  let initial: QuoteDraft & { number?: string; invoiceId?: string | null };
  if (id && data.quote) {
    initial = data.quote;
  } else {
    const src = duplicateOf ? data.quote : null;
    const client = data.clients.find((c) => c.id === (src?.clientId ?? presetClient));
    initial = {
      date: today,
      validUntil: addDaysIso(today, data.settings.quoteValidityDays || 30),
      status: "borrador",
      clientId: client?.id ?? "",
      client: client ? clientSnapshot(client) : { name: "", nif: "", address: "", postalCode: "", city: "", province: "", phone: "", email: "" },
      lines: src ? src.lines.map((l) => ({ ...l, id: newId() })) : [],
      vatRate: src?.vatRate ?? data.settings.defaultVatRate,
      notes: src ? src.notes : fillQuoteNotes(data.settings),
    };
  }

  return <QuoteEditor key={id ?? `new-${duplicateOf ?? ""}`} initial={initial} clients={data.clients} articles={data.articles} settings={data.settings} autoPdf={id ? autoPdf : null} />;
}

type PdfLayout = "compact" | "large";

function QuoteEditor({
  initial,
  clients: initialClients,
  articles,
  settings,
  autoPdf,
}: {
  autoPdf?: PdfLayout | null;
  initial: QuoteDraft & { number?: string; invoiceId?: string | null };
  clients: Client[];
  articles: ArticleType[];
  settings: CompanySettings;
}) {
  const router = useRouter();
  const [q, setQ] = useState<QuoteDraft>(initial);
  const [clients, setClients] = useState(initialClients);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [converting, setConverting] = useState(false);
  const [invoiceDate, setInvoiceDate] = useState(todayIso());
  const [annotations, setAnnotations] = useState("");
  const [preview, setPreview] = useState<BuiltPdf | null>(null);
  // Se incrementa al aplicar un descuento para que cada línea vuelva a mostrar su precio.
  const [linesVersion, setLinesVersion] = useState(0);

  const viewer = useIsViewer();
  const invoiced = Boolean(initial.invoiceId);
  // Un usuario de consulta lo ve todo como si estuviera facturado: nada se puede tocar.
  const readOnly = invoiced || viewer;
  const totals = useMemo(() => computeTotals(q.lines, q.vatRate), [q.lines, q.vatRate]);

  const update = (patch: Partial<QuoteDraft>) => {
    setQ((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const selectClient = (c: Client) => update({ clientId: c.id, client: clientSnapshot(c) });

  async function save(thenPdf?: PdfLayout): Promise<string | null> {
    setError(null);
    if (!q.clientId) {
      setError(new Error("Elige un cliente antes de guardar."));
      return null;
    }
    // Refresca la copia de los datos del cliente con la ficha actual.
    const client = clients.find((c) => c.id === q.clientId);
    const draft = { ...q, client: client ? clientSnapshot(client) : q.client };
    const id = await saveQuote(draft);
    setDirty(false);
    if (!q.id) {
      setQ({ ...draft, id });
      router.replace(`/presupuestos/editar/?id=${id}${thenPdf ? `&pdf=${thenPdf}` : ""}`);
      // La página se recarga con el presupuesto ya numerado; la vista previa se abre allí.
      if (thenPdf) return null;
    }
    return id;
  }

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  async function pdf(layout: PdfLayout) {
    await run(`pdf-${layout}`, async () => {
      const id = readOnly || (q.id && !dirty) ? q.id! : await save(layout);
      if (!id) return;
      const fresh = (await getQuote(id)) as Quote;
      setPreview(await buildQuotePdf(fresh, settings, layout));
    });
  }

  useEffect(() => {
    if (!autoPdf || !initial.id) return;
    router.replace(`/presupuestos/editar/?id=${initial.id}`, { scroll: false });
    void pdf(autoPdf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function convert() {
    await run("convert", async () => {
      const id = await save();
      if (!id) return;
      const invoiceId = await convertQuoteToInvoice(id, invoiceDate, annotations);
      router.push(`/facturas/ver/?id=${invoiceId}`);
    });
  }

  const title = initial.number ? `Presupuesto ${initial.number}` : "Nuevo presupuesto";

  return (
    <>
      <PageHeader
        title={title}
        back={{ href: "/presupuestos/", label: "Presupuestos" }}
        actions={initial.number ? <Badge status={invoiced ? "facturado" : "sin facturar"} /> : null}
      />
      <ErrorBox error={error} />
      {invoiced ? (
        <div className="mb-4 rounded-lg border border-violet-200 bg-violet-50 p-4 text-violet-900">
          Este presupuesto ya está facturado y no se puede modificar.{" "}
          <Link className="font-semibold underline" href={`/facturas/ver/?id=${initial.invoiceId}`}>
            Ver factura
          </Link>
        </div>
      ) : viewer ? (
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-900">Modo consulta: puedes ver el presupuesto y descargar su PDF.</div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardTitle>Cliente</CardTitle>
            <ClientPicker
              clients={clients}
              selectedId={q.clientId}
              snapshot={q.client}
              onSelect={selectClient}
              onCreated={(c) => {
                setClients((prev) => [...prev, c].sort((a, b) => a.name.localeCompare(b.name)));
                selectClient(c);
              }}
              disabled={readOnly}
            />
          </Card>

          <LinesEditor
            lines={q.lines}
            onChange={(lines) => update({ lines })}
            articles={articles}
            readOnly={readOnly}
            version={linesVersion}
            emptyText="Añade el primer artículo al presupuesto."
          />
          <Card>
            <CardTitle
              description="Salen en el PDF de todos los presupuestos. Se cambian en Ajustes."
              action={
                !viewer ? (
                  <Link href="/ajustes/" className="text-sm font-medium text-primary hover:underline">
                    Cambiar en Ajustes
                  </Link>
                ) : null
              }
            >
              Observaciones
            </CardTitle>
            <p className="whitespace-pre-line rounded-lg bg-muted/60 p-4 text-muted-foreground">
              {fillQuoteNotes(settings) || "Sin observaciones."}
            </p>
          </Card>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-8 lg:self-start">
          <Card className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <Field label="Fecha">
                <Input type="date" value={q.date} onChange={(e) => update({ date: e.target.value })} disabled={readOnly || Boolean(q.id)} />
              </Field>
              <Field label="Válido hasta">
                <Input type="date" value={q.validUntil} onChange={(e) => update({ validUntil: e.target.value })} disabled={readOnly} />
              </Field>
            </div>
            <VatField value={q.vatRate} onChange={(vatRate) => update({ vatRate })} disabled={readOnly} />
            <TotalsSummary totals={totals} vatRate={q.vatRate} />
          </Card>

          {!readOnly && q.lines.length > 0 ? (
            <DiscountBox
              lines={q.lines}
              vatRate={q.vatRate}
              onApply={(lines) => {
                update({ lines });
                setLinesVersion((v) => v + 1);
              }}
            />
          ) : null}

          {!readOnly ? (
            <Button onClick={() => run("save", async () => void (await save()))} disabled={busy !== null}>
              {busy === "save" ? (
                "Guardando…"
              ) : dirty || !q.id ? (
                <>
                  <Save /> Guardar
                </>
              ) : (
                <>
                  <Check /> Guardado
                </>
              )}
            </Button>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => pdf("compact")} disabled={busy !== null || q.lines.length === 0} className="px-3">
              <Download />
              {busy === "pdf-compact" ? "Generando…" : "PDF dibujos pequeños"}
            </Button>
            <Button variant="secondary" onClick={() => pdf("large")} disabled={busy !== null || q.lines.length === 0} className="px-3">
              <Download />
              {busy === "pdf-large" ? "Generando…" : "PDF dibujos grandes"}
            </Button>
          </div>
          {!readOnly ? (
            <Button variant="secondary" onClick={() => setConverting(true)} disabled={busy !== null || q.lines.length === 0 || !q.clientId}>
              <Receipt />
              Convertir en factura
            </Button>
          ) : null}
          {q.id && !viewer ? (
            <Button variant="ghost" onClick={() => router.push(`/presupuestos/editar/?duplicar=${q.id}`)}>
              <Copy />
              Duplicar presupuesto
            </Button>
          ) : null}
          {q.id && !readOnly ? (
            <Button
              variant="danger"
              onClick={() =>
                run("delete", async () => {
                  if (!confirm("¿Borrar este presupuesto?")) return;
                  await deleteQuote(q.id!);
                  router.push("/presupuestos/");
                })
              }
            >
              <Trash2 />
              Borrar presupuesto
            </Button>
          ) : null}
        </aside>
      </div>

      {preview ? <PdfPreview pdf={preview} onClose={() => setPreview(null)} /> : null}

      {converting ? (
        <Modal title="Convertir en factura" onClose={() => setConverting(false)}>
          <p className="mb-4 text-muted-foreground">
            Se creará una factura con el siguiente número correlativo, con los mismos datos y artículos (sin dibujos). Después el presupuesto ya no se podrá modificar.
          </p>
          <Field label="Fecha de la factura" className="mb-4">
            <Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
          </Field>
          <Field label="Anotaciones (aparecen en la factura, encima de la forma de pago)" className="mb-4" hint="Opcional. Se pueden cambiar después desde la factura.">
            <Textarea rows={3} value={annotations} onChange={(e) => setAnnotations(e.target.value)} />
          </Field>
          <p className="tabular mb-4 text-xl font-bold">Total: {formatEuros(totals.totalCents)}</p>
          <Button onClick={convert} disabled={busy !== null}>
            {busy === "convert" ? "Creando factura…" : "Crear factura"}
          </Button>
        </Modal>
      ) : null}
    </>
  );
}
