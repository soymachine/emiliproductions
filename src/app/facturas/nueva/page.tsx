"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useIsViewer } from "@/components/AuthGate";
import { InvoiceEditor } from "@/components/InvoiceEditor";
import { ErrorBox, Loading, PageHeader } from "@/components/ui";
import { clientSnapshot, getSettings, listArticleTypes, listClients } from "@/lib/db";
import { todayIso } from "@/lib/dates";
import { useAsync } from "@/lib/useAsync";

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <NewInvoice />
    </Suspense>
  );
}

/** Factura hecha directamente, sin presupuesto. */
function NewInvoice() {
  const viewer = useIsViewer();
  const presetClient = useSearchParams().get("cliente");
  const { data, error, loading } = useAsync(async () => {
    const [clients, articles, settings] = await Promise.all([listClients(), listArticleTypes(), getSettings()]);
    return { clients, articles, settings };
  }, []);

  if (viewer) return <ErrorBox error="Tu usuario es de solo consulta: no puede crear facturas." />;
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;

  const client = data.clients.find((c) => c.id === presetClient);
  return (
    <>
      <PageHeader title="Nueva factura" description="Factura directa, sin presupuesto." back={{ href: "/facturas/", label: "Facturas" }} />
      <InvoiceEditor
        initial={{
          date: todayIso(),
          clientId: client?.id ?? "",
          client: client ? clientSnapshot(client) : { name: "", nif: "", address: "", postalCode: "", city: "", province: "", phone: "", email: "" },
          lines: [],
          vatRate: data.settings.defaultVatRate,
          annotations: "",
        }}
        clients={data.clients}
        articles={data.articles}
      />
    </>
  );
}
