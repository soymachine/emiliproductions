import { Document, Page, Text, View } from "@react-pdf/renderer";
import { formatDate } from "../dates";
import { formatEuros, lineTotalCents } from "../money";
import { METHOD_LABELS, paidCentsOf, paymentsOf, pendingCentsOf } from "../payments";
import type { CompanySettings, Invoice } from "../types";
import { CompanyHeader, Footer, GdprText, LineDescription, measuresLine, qty, s, TotalsBlock } from "./common";

const COL = { desc: 1, qty: 45, price: 80, amount: 85 };

/**
 * PDF de una factura o, con `proforma`, de una factura pro forma: mismo diseño, pero el titular dice
 * «FACTURA PRO FORMA» y se avisa de que no es una factura.
 */
export function InvoicePdf({ invoice, company, proforma = false }: { invoice: Invoice; company: CompanySettings; proforma?: boolean }) {
  const docName = proforma ? "Factura pro forma" : "Factura";
  // La pro forma no lleva cobros.
  const payments = proforma ? [] : [...paymentsOf(invoice)].sort((a, b) => a.date.localeCompare(b.date));
  const paidCents = proforma ? 0 : paidCentsOf(invoice);
  const pendingCents = proforma ? 0 : pendingCentsOf(invoice);
  return (
    <Document title={`${docName} ${invoice.number}`} author={company.name}>
      <Page size="A4" style={s.page}>
        <CompanyHeader
          company={company}
          client={invoice.client}
          title={proforma ? "FACTURA PRO FORMA" : "FACTURA"}
          meta={[
            { label: "Nº", value: invoice.number },
            { label: "Fecha", value: formatDate(invoice.date) },
            ...(invoice.quoteNumber ? [{ label: "Presupuesto", value: invoice.quoteNumber }] : []),
            ...(invoice.proformaNumber ? [{ label: "Pro forma", value: invoice.proformaNumber }] : []),
          ]}
        />

        {proforma ? (
          <Text style={{ marginBottom: 12, paddingVertical: 5, paddingHorizontal: 8, border: "1pt solid #f59e0b", backgroundColor: "#fffbeb", color: "#92400e", fontFamily: "Helvetica-Bold", fontSize: 9, textAlign: "center" }}>
            FACTURA PRO FORMA · Documento sin validez fiscal: no es una factura
          </Text>
        ) : null}

        <View style={s.thead}>
          <Text style={{ flex: COL.desc }}>Descripción</Text>
          <Text style={[{ width: COL.qty }, s.num]}>Cant.</Text>
          <Text style={[{ width: COL.price }, s.num]}>Precio</Text>
          <Text style={[{ width: COL.amount }, s.num]}>Importe</Text>
        </View>
        {invoice.lines.map((l, i) => (
          <View key={i} style={s.row} wrap={false}>
            <View style={{ flex: COL.desc, paddingRight: 6 }}>
              <LineDescription text={l.description} />
              {measuresLine(l.widthMm, l.heightMm, l.color, l.measuresText) ? <Text style={s.muted}>{measuresLine(l.widthMm, l.heightMm, l.color, l.measuresText)}</Text> : null}
            </View>
            <Text style={[{ width: COL.qty }, s.num]}>{qty(l.quantity)}</Text>
            <Text style={[{ width: COL.price }, s.num]}>{formatEuros(l.unitPriceCents)}</Text>
            <Text style={[{ width: COL.amount }, s.num, s.bold]}>{formatEuros(lineTotalCents(l.quantity, l.unitPriceCents))}</Text>
          </View>
        ))}

        <TotalsBlock totals={invoice} vatRate={invoice.vatRate} />

        {invoice.vatRate === 10 ? (
          <Text style={[s.muted, { marginTop: 10, fontSize: 8 }]}>
            IVA reducido del 10% aplicado conforme al art. 91.Uno.2.10º de la Ley 37/1992 del IVA (obras de renovación y reparación en vivienda).
          </Text>
        ) : null}

        {invoice.annotations?.trim() ? (
          <View style={s.notes} wrap={false}>
            <Text style={s.boxLabel}>Anotaciones</Text>
            <Text>{invoice.annotations.trim()}</Text>
          </View>
        ) : null}
        {company.invoiceFooter || company.iban || payments.length ? (
          <View style={s.notes} wrap={false}>
            <Text style={s.boxLabel}>Forma de pago</Text>
            {company.invoiceFooter ? <Text>{company.invoiceFooter}</Text> : null}
            {company.iban ? <Text style={s.bold}>IBAN: {company.iban}</Text> : null}
            {payments.length ? (
              // Cobros ya registrados en la factura y lo que queda pendiente.
              <View style={{ marginTop: company.invoiceFooter || company.iban ? 8 : 0, paddingTop: company.invoiceFooter || company.iban ? 6 : 0, borderTop: company.invoiceFooter || company.iban ? "0.5pt solid #cbd5e1" : "none" }}>
                <Text style={[s.bold, { marginBottom: 2 }]}>{pendingCents > 0 ? "Cobros a cuenta recibidos:" : "Factura cobrada en su totalidad:"}</Text>
                {payments.map((p) => (
                  <Text key={p.id}>
                    · {formatDate(p.date)} · {METHOD_LABELS[p.method]}
                    {p.note?.trim() ? ` (${p.note.trim()})` : ""}: {formatEuros(p.amountCents)}
                  </Text>
                ))}
                <View style={{ flexDirection: "row", gap: 18, marginTop: 4 }}>
                  <Text>
                    Total cobrado: <Text style={s.bold}>{formatEuros(paidCents)}</Text>
                  </Text>
                  {pendingCents > 0 ? (
                    <Text style={s.bold}>Pendiente de cobro: {formatEuros(pendingCents)}</Text>
                  ) : null}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        <GdprText company={company} />

        <Footer text={`${company.name} · NIF ${company.nif} · ${docName} ${invoice.number}`} />
      </Page>
    </Document>
  );
}
