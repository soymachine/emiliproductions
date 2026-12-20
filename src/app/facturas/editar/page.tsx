"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useIsViewer } from "@/components/AuthGate";
import { InvoiceEditor } from "@/components/InvoiceEditor";
import { ErrorBox, Loading, PageHeader } from "@/components/ui";
import { getInvoice, listArticleTypes, listClients } from "@/lib/db";
import { paidCentsOf } from "@/lib/payments";
import { useAsync } from "@/lib/useAsync";

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <EditInvoice />
    </Suspense>
  );
}

/** Corregir una factura ya creada (venga o no de un presupuesto). */
function EditInvoice() {
  const viewer = useIsViewer();
  const id = useSearchParams().get("id") ?? "";
  const { data, error, loading } = useAsync(async () => {
    const [invoice, clients, articles] = await Promise.all([getInvoice(id), listClients(), listArticleTypes()]);
    return { invoice, clients, articles };
  }, [id]);

  if (viewer) return <ErrorBox error="Tu usuario es de solo consulta: no puede modificar facturas." />;
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;
  const inv = data.invoice;
  if (!inv) return <ErrorBox error="Factura no encontrada." />;

  return (
    <>
      <PageHeader
        title={`Modificar factura ${inv.number}`}
        description={inv.quoteNumber ? `Viene del presupuesto ${inv.quoteNumber}. Los cambios solo afectan a la factura, no al presupuesto.` : undefined}
        back={{ href: `/facturas/ver/?id=${inv.id}`, label: `Factura ${inv.number}` }}
      />
      <InvoiceEditor
        invoiceId={inv.id}
        number={inv.number}
        paidCents={paidCentsOf(inv)}
        initial={{ date: inv.date, clientId: inv.clientId, client: inv.client, lines: inv.lines, vatRate: inv.vatRate, annotations: inv.annotations ?? "" }}
        clients={data.clients}
        articles={data.articles}
      />
    </>
  );
}
