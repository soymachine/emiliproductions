import type { DrawingParams } from "./drawings/types";

export type VatRate = 21 | 10;

export interface CompanySettings {
  /** Artículos del catálogo añadidos en versiones posteriores que ya se han creado (ver LATER_SEEDS). */
  addedSeeds?: string[];
  name: string;
  nif: string;
  address: string;
  postalCode: string;
  city: string;
  province: string;
  phone: string;
  email: string;
  iban: string;
  /** Logo redimensionado guardado como data URL (sin Cloud Storage, plan gratuito). */
  logoDataUrl: string;
  defaultVatRate: VatRate;
  /** Días de validez por defecto de un presupuesto. */
  quoteValidityDays: number;
  /**
   * Texto que se pone en las observaciones de cada presupuesto nuevo (editable en cada uno).
   * {DIES} = días de validez · {IBAN} = cuenta bancaria.
   */
  quoteNotesTemplate: string;
  /** Texto legal de protección de datos (RGPD), en pequeño al final de presupuestos y facturas. */
  gdprText: string;
  /** Plantilla del número de presupuesto, p. ej. "P-{AAAA}-{NNN}". */
  quoteNumberFormat: string;
  /** Plantilla del número de factura, p. ej. "F-{AAAA}-{NNN}". */
  invoiceNumberFormat: string;
  /** Plantilla del número de factura pro forma, p. ej. "PF-{AAAA}-{NNN}". Las instalaciones antiguas no lo tienen. */
  proformaNumberFormat?: string;
  invoiceFooter: string;
}

export type ClientKind = "particular" | "empresa";

export interface Client {
  id: string;
  /** Código o número de cliente (se conserva el de InGnio al importar). Texto para no perder ceros ni letras. */
  code: string;
  kind: ClientKind;
  name: string;
  nif: string;
  address: string;
  postalCode: string;
  city: string;
  province: string;
  phone: string;
  phone2: string;
  email: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

/** Copia de los datos del cliente guardada dentro del documento (no cambia si luego se edita la ficha). */
export type ClientSnapshot = Pick<
  Client,
  "name" | "nif" | "address" | "postalCode" | "city" | "province" | "phone" | "email"
>;

export type ArticleCategory = "ventana" | "corredera" | "puerta" | "fijo" | "otro";

export interface ArticleType {
  id: string;
  name: string;
  category: ArticleCategory;
  drawing: DrawingParams;
  defaultWidthMm: number;
  defaultHeightMm: number;
  /** Precio orientativo en céntimos. */
  defaultPriceCents: number;
  active: boolean;
  order: number;
}

export interface QuoteLine {
  id: string;
  articleTypeId: string | null;
  description: string;
  drawing: DrawingParams;
  widthMm: number;
  heightMm: number;
  quantity: number;
  unitPriceCents: number;
}

export interface Totals {
  subtotalCents: number;
  vatCents: number;
  totalCents: number;
}

export type QuoteStatus = "borrador" | "enviado" | "aceptado" | "rechazado" | "facturado";

export interface Quote extends Totals {
  id: string;
  number: string;
  date: string; // YYYY-MM-DD
  validUntil: string; // YYYY-MM-DD
  status: QuoteStatus;
  clientId: string;
  client: ClientSnapshot;
  lines: QuoteLine[];
  vatRate: VatRate;
  notes: string;
  invoiceId: string | null;
  createdAt: number;
  updatedAt: number;
}

export type InvoiceLine = Omit<QuoteLine, "drawing" | "articleTypeId" | "id"> & {
  /** Nombre del color del marco, copiado del presupuesto («Antracita (RAL 7016)»). */
  color?: string;
  /** Texto de medidas copiado del presupuesto (p. ej. el del fijo inclinado). */
  measuresText?: string;
};

export type InvoiceStatus = "pendiente" | "parcial" | "pagada";

export type PaymentMethod = "transferencia" | "efectivo" | "tarjeta" | "bizum" | "otro";

/** Un cobro (total o parcial) de una factura. */
export interface Payment {
  id: string;
  date: string; // YYYY-MM-DD
  amountCents: number;
  method: PaymentMethod;
  note: string;
}

export interface Invoice extends Totals {
  id: string;
  number: string;
  date: string;
  /** Presupuesto del que sale la factura. Vacío ("") en las facturas hechas directamente o desde una pro forma. */
  quoteId: string;
  quoteNumber: string;
  /** Factura pro forma de la que sale (si sale de una). */
  proformaId?: string;
  proformaNumber?: string;
  clientId: string;
  client: ClientSnapshot;
  lines: InvoiceLine[];
  vatRate: VatRate;
  notes: string;
  status: InvoiceStatus;
  /** Fecha del cobro que completa el total (null si queda algo pendiente). */
  paidAt: string | null;
  /** Anotaciones de la factura (salen en el PDF encima de la forma de pago). Se pueden cambiar después. */
  annotations?: string;
  /** Cobros registrados. Las facturas antiguas pueden no tenerlo (ver lib/payments.ts). */
  payments?: Payment[];
  paidCents?: number;
  createdAt: number;
  /** Última modificación (las facturas se pueden corregir después de crearlas). */
  updatedAt?: number;
}

/**
 * Factura pro forma: una factura «de aviso» (sin validez fiscal) que no depende de ningún presupuesto.
 * Se puede modificar mientras no se convierta en factura.
 */
export interface Proforma extends Totals {
  id: string;
  number: string;
  date: string; // YYYY-MM-DD
  clientId: string;
  client: ClientSnapshot;
  lines: QuoteLine[];
  vatRate: VatRate;
  /** Anotaciones: salen en el PDF encima de la forma de pago. */
  notes: string;
  /** Factura en la que se ha convertido (null si todavía no). */
  invoiceId: string | null;
  createdAt: number;
  updatedAt: number;
}
