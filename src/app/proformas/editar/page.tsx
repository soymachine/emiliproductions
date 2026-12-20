"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Check, Copy, FileText, Receipt, Save, Trash2 } from "lucide-react";
import { ClientPicker } from "@/components/ClientPicker";
import { LinesEditor, TotalsSummary, VatField } from "@/components/DocEditorParts";
import { DiscountBox } from "@/components/DiscountBox";
import { PdfPreview } from "@/components/PdfPreview";
import { useIsViewer } from "@/components/AuthGate";
import { Badge, Button, Card, CardTitle, ErrorBox, Field, Input, Loading, Modal, PageHeader, Textarea } from "@/components/ui";
import {
  clientSnapshot,
  convertProformaToInvoice,
  deleteProforma,
  getProforma,
  getSettings,
  listArticleTypes,
  listClients,
  newId,
  saveProforma,
  type ProformaDraft,
} from "@/lib/db";
import { todayIso } from "@/lib/dates";
import { computeTotals, formatEuros } from "@/lib/money";
import { buildProformaPdf, type BuiltPdf } from "@/lib/pdf/download";
import { useAsync } from "@/lib/useAsync";
import type { ArticleType, Client, CompanySettings, Proforma } from "@/lib/types";

const EMPTY_CLIENT = { name: "", nif: "", address: "", postalCode: "", city: "", province: "", phone: "", email: "" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ProformaEditorLoader />
    </Suspense>
  );
}

function ProformaEditorLoader() {
  const viewer = useIsViewer();
  const params = useSearchParams();
  const id = params.get("id");
  const duplicateOf = params.get("duplicar");
  const presetClient = params.get("cliente");
  // Tras guardar una pro forma nueva para ver su PDF, la página se recarga con ?pdf=1 y abre la vista previa.
  const autoPdf = params.get("pdf") === "1";
  const { data, error, loading } = useAsync(async () => {
    const [proforma, clients, articles, settings] = await Promise.all([
      id || duplicateOf ? getProforma((id || duplicateOf)!) : Promise.resolve(null),
      viewer ? Promise.resolve([]) : listClients(),
      listArticleTypes(),
      getSettings(),
    ]);
    return { proforma, clients, articles, settings };
  }, [id, duplicateOf, viewer]);

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  if (id && !data.proforma) return <ErrorBox error="Factura pro forma no encontrada." />;
  if (viewer && !id) return <ErrorBox error="Tu usuario es de solo consulta: no puede crear facturas pro forma." />;

  let initial: ProformaDraft & { number?: string; invoiceId?: string | null };
  if (id && data.proforma) {
    initial = data.proforma;
  } else {
    const src = duplicateOf ? data.proforma : null;
    const client = data.clients.find((c) => c.id === (src?.clientId ?? presetClient));
    initial = {
      date: todayIso(),
      clientId: client?.id ?? "",
      client: client ? clientSnapshot(client) : EMPTY_CLIENT,
      lines: src ? src.lines.map((l) => ({ ...l, id: newId() })) : [],
      vatRate: src?.vatRate ?? data.settings.defaultVatRate,
      notes: src?.notes ?? "",
    };
  }

  return (
    <ProformaEditor
      key={id ?? `new-${duplicateOf ?? ""}`}
      initial={initial}
      clients={data.clients}
      articles={data.articles}
      settings={data.settings}
      autoPdf={Boolean(id) && autoPdf}
    />
  );
}

function ProformaEditor({
  initial,
  clients: initialClients,
  articles,
  settings,
  autoPdf,
}: {
  initial: ProformaDraft & { number?: string; invoiceId?: string | null };
  clients: Client[];
  articles: ArticleType[];
  settings: CompanySettings;
  autoPdf: boolean;
}) {
  const router = useRouter();
  const viewer = useIsViewer();
  const [p, setP] = useState<ProformaDraft>(initial);
  const [clients, setClients] = useState(initialClients);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [converting, setConverting] = useState(false);
  const [invoiceDate, setInvoiceDate] = useState(todayIso());
  const [annotations, setAnnotations] = useState(initial.notes);
  const [preview, setPreview] = useState<BuiltPdf | null>(null);
  const [linesVersion, setLinesVersion] = useState(0);

  const invoiced = Boolean(initial.invoiceId);
  const readOnly = invoiced || viewer;
  const totals = useMemo(() => computeTotals(p.lines, p.vatRate), [p.lines, p.vatRate]);

  const update = (patch: Partial<ProformaDraft>) => {
    setP((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };
  const selectClient = (c: Client) => update({ clientId: c.id, client: clientSnapshot(c) });

  async function save(thenPdf = false): Promise<string | null> {
    setError(null);
    if (!p.clientId) {
      setError(new Error("Elige un cliente antes de guardar."));
      return null;
    }
    const client = clients.find((c) => c.id === p.clientId);
    const draft = { ...p, client: client ? clientSnapshot(client) : p.client };
    const id = await saveProforma(draft);
    setDirty(false);
    if (!p.id) {
      setP({ ...draft, id });
      router.replace(`/proformas/editar/?id=${id}${thenPdf ? "&pdf=1" : ""}`);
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

  async function pdf() {
    await run("pdf", async () => {
      const id = readOnly || (p.id && !dirty) ? p.id! : await save(true);
      if (!id) return;
      const fresh = (await getProforma(id)) as Proforma;
      setPreview(await buildProformaPdf(fresh, settings));
    });
  }

  useEffect(() => {
    if (!autoPdf || !initial.id) return;
    router.replace(`/proformas/editar/?id=${initial.id}`, { scroll: false });
    void pdf();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function convert() {
    await run("convert", async () => {
      const id = await save();
      if (!id) return;
      const invoiceId = await convertProformaToInvoice(id, invoiceDate, annotations);
      router.push(`/facturas/ver/?id=${invoiceId}`);
    });
  }

  return (
    <>
      <PageHeader
        title={initial.number ? `Factura pro forma ${initial.number}` : "Nueva factura pro forma"}
        description="Sin validez fiscal: sirve para avisar al cliente del importe antes de hacer la factura."
        back={{ href: "/proformas/", label: "Facturas pro forma" }}
        actions={initial.number ? <Badge status={invoiced ? "facturada" : "sin facturar"} /> : null}
      />
      <ErrorBox error={error} />
      {invoiced ? (
        <div className="mb-4 rounded-lg border border-violet-200 bg-violet-50 p-4 text-violet-900">
          Esta factura pro forma ya se ha convertido en factura y no se puede modificar.{" "}
          <Link className="font-semibold underline" href={`/facturas/ver/?id=${initial.invoiceId}`}>
            Ver factura
          </Link>
        </div>
      ) : viewer ? (
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-900">Modo consulta: puedes verla y descargar su PDF.</div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardTitle>Cliente</CardTitle>
            <ClientPicker
              clients={clients}
              selectedId={p.clientId}
              snapshot={p.client}
              onSelect={selectClient}
              onCreated={(c) => {
                setClients((prev) => [...prev, c].sort((a, b) => a.name.localeCompare(b.name)));
                selectClient(c);
              }}
              disabled={readOnly}
            />
          </Card>

          <LinesEditor
            lines={p.lines}
            onChange={(lines) => update({ lines })}
            articles={articles}
            readOnly={readOnly}
            version={linesVersion}
            emptyText="Añade el primer artículo a la factura pro forma."
          />

          <Card>
            <CardTitle description="Opcional. Salen en el PDF, encima de la forma de pago.">Anotaciones</CardTitle>
            <Textarea rows={3} value={p.notes} onChange={(e) => update({ notes: e.target.value })} disabled={readOnly} />
          </Card>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-8 lg:self-start">
          <Card className="flex flex-col gap-3">
            <Field label="Fecha">
              <Input type="date" value={p.date} onChange={(e) => update({ date: e.target.value })} disabled={readOnly || Boolean(p.id)} />
            </Field>
            <VatField value={p.vatRate} onChange={(vatRate) => update({ vatRate })} disabled={readOnly} />
            <TotalsSummary totals={totals} vatRate={p.vatRate} />
          </Card>

          {!readOnly && p.lines.length > 0 ? (
            <DiscountBox
              lines={p.lines}
              vatRate={p.vatRate}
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
              ) : dirty || !p.id ? (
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
          <Button variant="secondary" onClick={pdf} disabled={busy !== null || p.lines.length === 0 || (!p.id && !p.clientId)}>
            <FileText />
            {busy === "pdf" ? "Generando…" : "Ver PDF"}
          </Button>
          {!readOnly ? (
            <Button
              variant="secondary"
              onClick={() => {
                setAnnotations(p.notes);
                setConverting(true);
              }}
              disabled={busy !== null || p.lines.length === 0 || !p.clientId}
            >
              <Receipt />
              Convertir en factura
            </Button>
          ) : null}
          {p.id && !viewer ? (
            <Button variant="ghost" onClick={() => router.push(`/proformas/editar/?duplicar=${p.id}`)}>
              <Copy />
              Duplicar
            </Button>
          ) : null}
          {p.id && !readOnly ? (
            <Button
              variant="danger"
              onClick={() =>
                run("delete", async () => {
                  if (!confirm("¿Borrar esta factura pro forma?")) return;
                  await deleteProforma(p.id!);
                  router.push("/proformas/");
                })
              }
            >
              <Trash2 />
              Borrar
            </Button>
          ) : null}
        </aside>
      </div>

      {preview ? <PdfPreview pdf={preview} onClose={() => setPreview(null)} /> : null}

      {converting ? (
        <Modal title="Convertir en factura" onClose={() => setConverting(false)}>
          <p className="mb-4 text-muted-foreground">
            Se creará una factura de verdad con el siguiente número correlativo, con el mismo cliente y artículos. Después la pro forma ya no se podrá modificar.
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
