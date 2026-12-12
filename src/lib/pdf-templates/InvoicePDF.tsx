import React from "react";
import { Page, Text, View, Document, StyleSheet, Image } from "@react-pdf/renderer";
import { formatAmountOnly } from "@/lib/pdf-templates/pdf-utils";
import { TAX_GROUP_LABELS, toMecefPrice, type MecefTaxGroup } from "@/lib/mecef-mapping";

const styles = StyleSheet.create({
  // ─── FORMAT A4 : COMPTABLE CEILOW SOBRE ─────────────────────────────────────
  page: {
    padding: 32,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: "#332E29",
    backgroundColor: "#ffffff",
  },
  testBanner: {
    backgroundColor: "#332E29",
    color: "#FFD946",
    textAlign: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    fontSize: 8.5,
    fontWeight: "bold",
    letterSpacing: 1.4,
    marginBottom: 12,
    borderRadius: 2,
  },
  testBannerBottom: {
    backgroundColor: "#332E29",
    color: "#FFD946",
    textAlign: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    fontSize: 8,
    fontWeight: "bold",
    letterSpacing: 1.4,
    marginTop: 12,
    borderRadius: 2,
  },
  sandboxWatermarkContainer: {
    position: "absolute",
    top: 340,
    left: 40,
    right: 40,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 0,
  },
  sandboxWatermarkText: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#8A857D",
    opacity: 0.06,
    transform: "rotate(-30deg)",
    letterSpacing: 2,
    textAlign: "center",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1.5,
    borderBottomColor: "#FFD946",
    paddingBottom: 12,
    marginBottom: 14,
  },
  companyBlock: {
    width: "56%",
  },
  companyLogo: {
    maxWidth: 100,
    maxHeight: 38,
    objectFit: "contain",
    marginBottom: 6,
  },
  companyName: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#332E29",
    marginBottom: 4,
  },
  companyText: {
    fontSize: 8.5,
    color: "#6B655D",
    marginBottom: 1.5,
  },
  docTitleBlock: {
    width: "42%",
    alignItems: "flex-end",
  },
  docTitle: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#332E29",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  docRef: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#332E29",
    marginBottom: 2,
  },
  docSubText: {
    fontSize: 8.5,
    color: "#6B655D",
    marginBottom: 1.5,
  },
  clientBox: {
    padding: 9,
    backgroundColor: "#F5F4F2",
    borderWidth: 1,
    borderColor: "#D8D5D0",
    borderRadius: 3,
    marginBottom: 12,
    width: "56%",
  },
  clientBoxTitle: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#6B655D",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 3,
  },
  clientName: {
    fontSize: 10.5,
    fontWeight: "bold",
    color: "#332E29",
    marginBottom: 2,
  },
  clientInfo: {
    fontSize: 8.5,
    color: "#332E29",
    marginBottom: 1,
  },
  descriptionBox: {
    padding: 7,
    backgroundColor: "#F5F4F2",
    borderWidth: 1,
    borderColor: "#D8D5D0",
    borderRadius: 3,
    marginBottom: 10,
  },
  descriptionText: {
    fontSize: 8.5,
    color: "#332E29",
  },
  table: {
    width: "100%",
    marginBottom: 14,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#332E29",
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 2,
  },
  th: {
    color: "#ffffff",
    fontSize: 8,
    fontWeight: "bold",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#D8D5D0",
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  td: {
    fontSize: 8.5,
    color: "#332E29",
  },
  taxSection: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  taxBreakdownTable: {
    width: "59%",
    borderWidth: 1,
    borderColor: "#D8D5D0",
    borderRadius: 2,
  },
  taxTableHeader: {
    flexDirection: "row",
    backgroundColor: "#F5F4F2",
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#D8D5D0",
  },
  taxTableRow: {
    flexDirection: "row",
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#F5F4F2",
  },
  totalsBox: {
    width: "38%",
    backgroundColor: "#F5F4F2",
    borderWidth: 1,
    borderColor: "#D8D5D0",
    borderRadius: 3,
    padding: 8,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2.5,
  },
  grandTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 6,
    paddingBottom: 2,
    borderTopWidth: 1.5,
    borderTopColor: "#332E29",
    marginTop: 4,
  },
  paymentTable: {
    width: "100%",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#D8D5D0",
    borderRadius: 2,
  },
  securityBlock: {
    borderWidth: 1.2,
    borderColor: "#332E29",
    borderRadius: 3,
    padding: 10,
    backgroundColor: "#F5F4F2",
    marginBottom: 8,
  },
  securityTitle: {
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#332E29",
    textAlign: "center",
    textTransform: "uppercase",
    marginBottom: 8,
    letterSpacing: 0.6,
  },
  securityContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  qrCodeImg: {
    width: 76,
    height: 76,
    marginRight: 14,
  },
  securityLabelsCol: {
    width: 106,
  },
  securityValuesCol: {
    flex: 1,
  },
  securityLabel: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#6B655D",
    marginBottom: 3,
  },
  securityValue: {
    fontSize: 8.5,
    color: "#332E29",
    fontFamily: "Courier",
    fontWeight: "bold",
    marginBottom: 3,
  },
  unprocessedWarning: {
    color: "#FF5C5C",
    fontSize: 10,
    fontWeight: "bold",
    textAlign: "center",
    padding: 6,
  },
  commercialMessage: {
    textAlign: "center",
    fontSize: 8.5,
    fontStyle: "italic",
    color: "#6B655D",
    marginTop: 6,
    marginBottom: 4,
  },

  // ─── FORMAT TICKET 80MM : STYLE OFFICIEL SyGMEF DGI ─────────────────────────
  ticketPage: {
    paddingHorizontal: 12,
    paddingVertical: 14,
    fontFamily: "Courier",
    fontSize: 7.5,
    color: "#111111",
    backgroundColor: "#ffffff",
  },
  ticketSimBanner: {
    borderWidth: 0.75,
    borderColor: "#111111",
    paddingVertical: 2.5,
    paddingHorizontal: 4,
    textAlign: "center",
    fontSize: 6.8,
    fontWeight: "bold",
    marginBottom: 7,
  },
  ticketCenterBlock: {
    alignItems: "center",
    marginBottom: 5,
  },
  ticketCenterText: {
    textAlign: "center",
    fontSize: 7.5,
    color: "#111111",
    marginBottom: 1.5,
  },
  ticketRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 2,
  },
  ticketLeftLabel: {
    fontSize: 7.3,
    color: "#444444",
    maxWidth: "54%",
  },
  ticketRightValue: {
    fontSize: 7.3,
    color: "#111111",
    textAlign: "right",
    maxWidth: "46%",
  },
  ticketDocBox: {
    borderWidth: 1,
    borderColor: "#111111",
    paddingVertical: 4,
    paddingHorizontal: 6,
    marginTop: 5,
    marginBottom: 4,
    alignItems: "center",
  },
  ticketDocBoxText: {
    fontSize: 8.2,
    fontWeight: "bold",
    color: "#111111",
    textAlign: "center",
  },
  ticketDivider: {
    borderBottomWidth: 0.75,
    borderBottomColor: "#D8D5D0",
    marginVertical: 5,
  },
  ticketItemName: {
    fontSize: 7.5,
    color: "#111111",
    maxWidth: "70%",
  },
  ticketItemAmount: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#111111",
    textAlign: "right",
  },
  ticketSubLine: {
    fontSize: 6.8,
    color: "#444444",
    marginBottom: 2,
    paddingLeft: 4,
  },
  ticketTotalLabel: {
    fontSize: 8.8,
    fontWeight: "bold",
    color: "#111111",
  },
  ticketTotalAmount: {
    fontSize: 8.8,
    fontWeight: "bold",
    color: "#111111",
    textAlign: "right",
  },
  ticketQr: {
    width: 92,
    height: 92,
    marginTop: 6,
    marginBottom: 4,
  },
});

function formatMecefWatDateTime(
  val?: string | Date | null,
  fallbackDate?: string
): string {
  if (!val) return fallbackDate || "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return fallbackDate || "";
  const wat = new Date(d.getTime() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(wat.getUTCDate())}/${pad(wat.getUTCMonth() + 1)}/${wat.getUTCFullYear()} ${pad(
    wat.getUTCHours()
  )}:${pad(wat.getUTCMinutes())}:${pad(wat.getUTCSeconds())}`;
}

export const InvoicePDF = ({
  invoice,
  company,
  isSandbox,
  format = "a4",
}: {
  invoice: any;
  company: any;
  isSandbox?: boolean;
  format?: "a4" | "ticket";
}) => {
  const codeStr =
    typeof invoice?.mecef_dgi_code === "string" ? invoice.mecef_dgi_code : "";
  const isTestOrSimulatedCode =
    codeStr.startsWith("SIM1-") || codeStr.startsWith("TEST-");
  const hasRealProdDgiCode =
    Boolean(codeStr) && !isTestOrSimulatedCode && !company?.is_sandbox_tenant;
  const effectiveMode = (
    company?.mecef_mode_override ||
    process.env.MECEF_MODE ||
    "production"
  ).toLowerCase();
  const sandboxMode = hasRealProdDgiCode
    ? false
    : Boolean(
        (isSandbox ??
          (company?.is_sandbox_tenant ||
            effectiveMode === "sandbox" ||
            effectiveMode === "simulation")) ||
          isTestOrSimulatedCode
      );
  const isProduction = !sandboxMode;
  const isQuote = invoice.type === "quote";

  // Document Title selon nomenclature DGI
  let docTitle = "FACTURE DE VENTE";
  let ticketBoxTitle = "--- FACTURE ---";
  if (invoice.type === "credit_note") {
    docTitle = "FACTURE D'AVOIR";
    ticketBoxTitle = "--- FACTURE D'AVOIR ---";
  } else if (invoice.type === "export_sale") {
    docTitle = "FACTURE DE VENTE A L'EXPORTATION";
    ticketBoxTitle = "--- FACTURE EXPORT ---";
  } else if (invoice.type === "export_credit_note") {
    docTitle = "FACTURE D'AVOIR A L'EXPORTATION";
    ticketBoxTitle = "--- AVOIR EXPORT ---";
  } else if (isQuote) {
    docTitle = "DEVIS / PROFORMA";
    ticketBoxTitle = "--- DEVIS ---";
  }

  const nim =
    invoice.mecef_nim ||
    company?.mecef_nim_configured ||
    (sandboxMode ? "TS01000001" : "En attente");
  const safeLogoUrl =
    typeof company?.logo_url === "string" &&
    (company.logo_url.startsWith("https://") ||
      company.logo_url.startsWith("http://") ||
      company.logo_url.startsWith("data:image/"))
      ? company.logo_url
      : null;
  const invoiceSeq = invoice.mecef_counters?.split(" ")?.[0]?.replace("/", "-") || "1";
  const invoiceNumFormatted = invoice.reference?.includes("-")
    ? invoice.reference
    : `${nim}-${invoiceSeq}`;

  const issueDateStr = invoice.issue_date
    ? new Date(invoice.issue_date).toLocaleDateString("fr-FR")
    : new Date().toLocaleDateString("fr-FR");
  const mecefFormattedDate = formatMecefWatDateTime(invoice.mecef_datetime, issueDateStr);

  // Items processing (TTC computation)
  const lines = invoice.lines || [];
  const processedLines = lines.map((line: any, idx: number) => {
    const qty = Number(line.quantity || 1);
    const unitPriceHT = Number(line.unit_price || 0);
    const vatRate = Number(line.vat_rate || 0);
    const taxGroup = (line.tax_group || (vatRate === 18 ? "B" : "A")) as MecefTaxGroup;
    const priceTTC = toMecefPrice(unitPriceHT, vatRate);
    const taxSpecific = line.tax_specific ? Number(line.tax_specific) : 0;
    const lineTotalTTC = priceTTC * qty + taxSpecific;

    return {
      index: idx + 1,
      name: line.description || "Article",
      qty,
      priceTTC,
      taxGroup,
      taxSpecific,
      totalTTC: lineTotalTTC,
      vatRate,
    };
  });

  // Aggregated tax breakdown for official DGI table
  const groupAgg: Record<
    string,
    { label: string; total: number; taxable: number; vat: number; rate: number }
  > = {};

  processedLines.forEach((l: any) => {
    const g = l.taxGroup;
    if (!groupAgg[g]) {
      const rate = g === "B" || g === "D" ? 18 : 0;
      groupAgg[g] = {
        label: TAX_GROUP_LABELS[g as MecefTaxGroup] || `${g} - Groupe ${g}`,
        total: 0,
        taxable: 0,
        vat: 0,
        rate,
      };
    }
    groupAgg[g].total += l.totalTTC;
  });

  Object.keys(groupAgg).forEach((g) => {
    const item = groupAgg[g];
    if (item.rate === 18) {
      item.taxable = Math.round(item.total / 1.18);
      item.vat = item.total - item.taxable;
    } else {
      item.taxable = item.total;
      item.vat = 0;
    }
  });

  const totalGeneralTTC = processedLines.reduce((s: number, l: any) => s + l.totalTTC, 0);
  const aibAmount = Number(invoice.aib_amount || 0);
  const touristTaxAmount = Number(invoice.tourist_tax_amount || 0);
  const netToPay = totalGeneralTTC + aibAmount + touristTaxAmount;

  const paymentLabelMap: Record<string, string> = {
    cash: "ESPECES",
    bank_transfer: "VIREMENT",
    check: "CHEQUES",
    credit_card: "CARTEBANCAIRE",
    mobile_money: "MOBILEMONEY",
    mobile_money_mtn: "MOBILEMONEY",
    mobile_money_moov: "MOBILEMONEY",
    mobile_money_celtiis: "MOBILEMONEY",
    western_union: "AUTRE",
    other: "AUTRE",
  };
  const paymentMethodLabel =
    (invoice.payment_method && paymentLabelMap[invoice.payment_method]) ||
    invoice.payment_method?.toUpperCase() ||
    "ESPECES";

  if (format === "ticket") {
    const groupKeys = Object.keys(groupAgg);
    const dynamicHeight = Math.max(
      460,
      365 +
        processedLines.length * 26 +
        groupKeys.length * 24 +
        (aibAmount > 0 ? 16 : 0) +
        (touristTaxAmount > 0 ? 16 : 0) +
        (safeLogoUrl ? 34 : 0) +
        (invoice.commercial_message ? 24 : 0)
    );

    return (
      <Document>
        <Page size={[226, dynamicHeight]} style={styles.ticketPage}>
          {!isProduction && (
            <Text style={styles.ticketSimBanner}>
              SIMULATION - SANS VALEUR FISCALE
            </Text>
          )}

          {/* EN-TETE VENDEUR OFFICIEL SyGMEF */}
          <View style={styles.ticketCenterBlock}>
            {safeLogoUrl && (
              <Image
                src={safeLogoUrl}
                style={{ maxWidth: 72, maxHeight: 26, objectFit: "contain", marginBottom: 4 }}
              />
            )}
            <Text style={{ fontSize: 9, fontWeight: "bold", textAlign: "center", marginBottom: 2 }}>
              {String(company?.name || "ENTREPRISE").toUpperCase()}
            </Text>
          </View>

          {company?.ifu && (
            <View style={styles.ticketRow}>
              <Text style={styles.ticketLeftLabel}>IFU:</Text>
              <Text style={styles.ticketRightValue}>{company.ifu}</Text>
            </View>
          )}
          {company?.rccm && (
            <View style={styles.ticketRow}>
              <Text style={styles.ticketLeftLabel}>RCCM:</Text>
              <Text style={styles.ticketRightValue}>{company.rccm}</Text>
            </View>
          )}

          <View style={[styles.ticketCenterBlock, { marginTop: 4 }]}>
            {company?.address && (
              <Text style={styles.ticketCenterText}>{company.address}</Text>
            )}
            {company?.city && (
              <Text style={styles.ticketCenterText}>{company.city}</Text>
            )}
            {company?.phone && (
              <Text style={styles.ticketCenterText}>{company.phone}</Text>
            )}
            {company?.email && (
              <Text style={styles.ticketCenterText}>{company.email}</Text>
            )}
          </View>

          {/* VENDEUR & ACHETEUR */}
          <View style={{ marginTop: 4 }}>
            <View style={styles.ticketRow}>
              <Text style={styles.ticketLeftLabel}>Vendeur:</Text>
              <Text style={styles.ticketRightValue}>
                {invoice.created_by_user?.name || "Operateur"}
              </Text>
            </View>
            {invoice.client?.ifu && (
              <View style={styles.ticketRow}>
                <Text style={styles.ticketLeftLabel}>IFU de l&apos;acheteur:</Text>
                <Text style={styles.ticketRightValue}>{invoice.client.ifu}</Text>
              </View>
            )}
            {invoice.client?.name && (
              <View style={styles.ticketRow}>
                <Text style={styles.ticketLeftLabel}>Nom de l&apos;acheteur:</Text>
                <Text style={styles.ticketRightValue}>{invoice.client.name}</Text>
              </View>
            )}
            {invoice.mecef_original_ref && (
              <View style={styles.ticketRow}>
                <Text style={styles.ticketLeftLabel}>Ref. fact. orig.:</Text>
                <Text style={styles.ticketRightValue}>{invoice.mecef_original_ref}</Text>
              </View>
            )}
          </View>

          {/* ENCADRE TITRE OFFICIEL */}
          <View style={styles.ticketDocBox}>
            <Text style={styles.ticketDocBoxText}>{ticketBoxTitle}</Text>
          </View>
          <Text style={[styles.ticketCenterText, { fontSize: 6.8, color: "#444444", marginBottom: 4 }]}>
            Ref. {invoiceNumFormatted}
          </Text>

          {/* LIGNES ARTICLES */}
          <View style={styles.ticketDivider} />
          {processedLines.map((line: any) => (
            <View key={line.index} style={{ marginBottom: 3 }}>
              <View style={styles.ticketRow}>
                <Text style={styles.ticketItemName}>
                  {line.name} ({line.taxGroup})
                </Text>
                <Text style={styles.ticketItemAmount}>
                  *{formatAmountOnly(line.totalTTC)}
                </Text>
              </View>
              {line.qty !== 1 && (
                <Text style={styles.ticketSubLine}>
                  {line.qty} x {formatAmountOnly(line.priceTTC)}
                </Text>
              )}
              {line.taxSpecific > 0 && (
                <Text style={styles.ticketSubLine}>
                  Taxe specifique: *{formatAmountOnly(line.taxSpecific)}
                </Text>
              )}
            </View>
          ))}

          {/* TOTAUX & VENTILATION TAXES */}
          <View style={styles.ticketDivider} />
          <View style={[styles.ticketRow, { marginBottom: 3 }]}>
            <Text style={styles.ticketTotalLabel}>TOTAL</Text>
            <Text style={styles.ticketTotalAmount}>*{formatAmountOnly(netToPay)}</Text>
          </View>

          {groupKeys.map((g) => {
            const row = groupAgg[g];
            if (row.rate > 0) {
              return (
                <View key={g}>
                  <View style={styles.ticketRow}>
                    <Text style={styles.ticketLeftLabel}>
                      Total H.T. [{g}] {row.rate}%
                    </Text>
                    <Text style={styles.ticketRightValue}>
                      *{formatAmountOnly(row.taxable)}
                    </Text>
                  </View>
                  <View style={styles.ticketRow}>
                    <Text style={styles.ticketLeftLabel}>
                      Total TVA ({g}) {row.rate}%
                    </Text>
                    <Text style={styles.ticketRightValue}>
                      *{formatAmountOnly(row.vat)}
                    </Text>
                  </View>
                </View>
              );
            }
            return (
              <View key={g} style={styles.ticketRow}>
                <Text style={styles.ticketLeftLabel}>Total [{g}] 0%</Text>
                <Text style={styles.ticketRightValue}>
                  *{formatAmountOnly(row.total)}
                </Text>
              </View>
            );
          })}

          {aibAmount > 0 && (
            <View style={styles.ticketRow}>
              <Text style={styles.ticketLeftLabel}>
                AIB ({invoice.aib_rate === "rate_1" ? "1%" : "5%"})
              </Text>
              <Text style={styles.ticketRightValue}>*{formatAmountOnly(aibAmount)}</Text>
            </View>
          )}
          {touristTaxAmount > 0 && (
            <View style={styles.ticketRow}>
              <Text style={styles.ticketLeftLabel}>Taxe de sejour</Text>
              <Text style={styles.ticketRightValue}>*{formatAmountOnly(touristTaxAmount)}</Text>
            </View>
          )}

          {/* REGLEMENT */}
          <View style={styles.ticketDivider} />
          <View style={styles.ticketRow}>
            <Text style={styles.ticketLeftLabel}>{paymentMethodLabel}:</Text>
            <Text style={styles.ticketRightValue}>*{formatAmountOnly(netToPay)}</Text>
          </View>

          {/* BLOC SECURITE e-MECeF DGI */}
          <View style={styles.ticketDivider} />
          {invoice.mecef_dgi_code ? (
            <View>
              <Text style={[styles.ticketCenterText, { fontSize: 7.5, color: "#444444" }]}>
                Code MECeF/DGI
              </Text>
              <Text
                style={[
                  styles.ticketCenterText,
                  { fontSize: 8, fontWeight: "bold", marginBottom: 4 },
                ]}
              >
                {invoice.mecef_dgi_code}
              </Text>
              <View style={styles.ticketRow}>
                <Text style={styles.ticketLeftLabel}>MECeF NIM:</Text>
                <Text style={styles.ticketRightValue}>{invoice.mecef_nim || nim}</Text>
              </View>
              <View style={styles.ticketRow}>
                <Text style={styles.ticketLeftLabel}>MECeF Compteurs:</Text>
                <Text style={styles.ticketRightValue}>{invoice.mecef_counters || "1/1 FV"}</Text>
              </View>
              <View style={styles.ticketRow}>
                <Text style={styles.ticketLeftLabel}>MECeF Heure:</Text>
                <Text style={styles.ticketRightValue}>{mecefFormattedDate}</Text>
              </View>
              {invoice.mecef_qr_code && (
                <View style={styles.ticketCenterBlock}>
                  <Image src={invoice.mecef_qr_code} style={styles.ticketQr} />
                </View>
              )}
            </View>
          ) : (
            <View style={styles.ticketCenterBlock}>
              <Text style={{ fontSize: 7.5, fontWeight: "bold", textAlign: "center", paddingVertical: 6 }}>
                FACTURE NON CERTIFIEE DGI
              </Text>
            </View>
          )}

          {invoice.commercial_message && (
            <Text style={[styles.ticketCenterText, { fontSize: 6.8, color: "#444444", marginTop: 4 }]}>
              {invoice.commercial_message}
            </Text>
          )}
        </Page>
      </Document>
    );
  }

  // ─── RENDU FORMAT A4 PRO SOBRE CEILOW ──────────────────────────────────────
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {sandboxMode && (
          <View style={styles.sandboxWatermarkContainer} fixed>
            <Text style={styles.sandboxWatermarkText}>
              SIMULATION - SANS VALEUR FISCALE
            </Text>
          </View>
        )}

        {!isProduction && (
          <Text style={styles.testBanner}>SIMULATION - SANS VALEUR FISCALE</Text>
        )}

        {/* HEADER / EMETTEUR & DOCUMENT */}
        <View style={styles.header}>
          <View style={styles.companyBlock}>
            {safeLogoUrl && <Image src={safeLogoUrl} style={styles.companyLogo} />}
            <Text style={styles.companyName}>{company?.name || "ENTREPRISE"}</Text>
            {company?.ifu && <Text style={styles.companyText}>IFU : {company.ifu}</Text>}
            {company?.rccm && <Text style={styles.companyText}>RCCM : {company.rccm}</Text>}
            {company?.address && (
              <Text style={styles.companyText}>Adresse : {company.address}</Text>
            )}
            {company?.city && (
              <Text style={styles.companyText}>Ville : {company.city} (Benin)</Text>
            )}
            {company?.phone && <Text style={styles.companyText}>Contact : {company.phone}</Text>}
            {company?.email && <Text style={styles.companyText}>Email : {company.email}</Text>}
            {company?.website && <Text style={styles.companyText}>Site : {company.website}</Text>}
            <Text style={styles.companyText}>e-MCF NIM : {nim}</Text>
          </View>

          <View style={styles.docTitleBlock}>
            <Text style={styles.docTitle}>{docTitle}</Text>
            <Text style={styles.docRef}>Reference : {invoiceNumFormatted}</Text>
            <Text style={styles.docSubText}>Date d&apos;emission : {issueDateStr}</Text>
            <Text style={styles.docSubText}>
              Vendeur : {invoice.created_by_user?.name || "Operateur"}
            </Text>
            {invoice.mecef_original_ref && (
              <Text style={[styles.docSubText, { fontWeight: "bold", color: "#332E29" }]}>
                Ref. facture d&apos;origine : {invoice.mecef_original_ref}
              </Text>
            )}
          </View>
        </View>

        {/* CLIENT BOX */}
        {invoice.client?.name && (
          <View style={styles.clientBox}>
            <Text style={styles.clientBoxTitle}>Client</Text>
            <Text style={styles.clientName}>{invoice.client.name}</Text>
            {invoice.client.ifu && (
              <Text style={styles.clientInfo}>IFU : {invoice.client.ifu}</Text>
            )}
            {invoice.client.address && (
              <Text style={styles.clientInfo}>Adresse : {invoice.client.address}</Text>
            )}
            {(invoice.client.phone || invoice.client.email) && (
              <Text style={styles.clientInfo}>
                Contact : {[invoice.client.phone, invoice.client.email].filter(Boolean).join(" - ")}
              </Text>
            )}
          </View>
        )}

        {/* DESCRIPTION SUPPLEMENTAIRE (3 LIGNES MAX) */}
        {invoice.additional_description && (
          <View style={styles.descriptionBox}>
            {invoice.additional_description
              .split("\n")
              .filter(Boolean)
              .slice(0, 3)
              .map((line: string, i: number) => (
                <Text key={i} style={styles.descriptionText}>
                  {line}
                </Text>
              ))}
          </View>
        )}

        {/* TABLEAU DES ARTICLES */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, { width: "5%" }]}>#</Text>
            <Text style={[styles.th, { width: "43%" }]}>Designation</Text>
            <Text style={[styles.th, { width: "17%", textAlign: "right" }]}>P.U. TTC</Text>
            <Text style={[styles.th, { width: "10%", textAlign: "center" }]}>Qte</Text>
            <Text style={[styles.th, { width: "19%", textAlign: "right" }]}>Montant TTC</Text>
            <Text style={[styles.th, { width: "6%", textAlign: "center" }]}>Grp</Text>
          </View>

          {processedLines.map((l: any) => (
            <View key={l.index} style={styles.tableRow}>
              <Text style={[styles.td, { width: "5%" }]}>{l.index}</Text>
              <View style={{ width: "43%" }}>
                <Text style={styles.td}>{l.name}</Text>
                {l.taxSpecific > 0 && (
                  <Text style={{ fontSize: 7, color: "#6B655D" }}>
                    (Dont taxe specifique : {formatAmountOnly(l.taxSpecific)} FCFA)
                  </Text>
                )}
              </View>
              <Text style={[styles.td, { width: "17%", textAlign: "right" }]}>
                {formatAmountOnly(l.priceTTC)} F
              </Text>
              <Text style={[styles.td, { width: "10%", textAlign: "center" }]}>{l.qty}</Text>
              <Text style={[styles.td, { width: "19%", textAlign: "right", fontWeight: "bold" }]}>
                {formatAmountOnly(l.totalTTC)} F
              </Text>
              <Text style={[styles.td, { width: "6%", textAlign: "center", fontWeight: "bold" }]}>
                [{l.taxGroup}]
              </Text>
            </View>
          ))}
        </View>

        {/* VENTILATION DES IMPOTS & TOTAUX */}
        <View style={styles.taxSection}>
          <View style={styles.taxBreakdownTable}>
            <View style={styles.taxTableHeader}>
              <Text style={[styles.th, { width: "42%", color: "#332E29" }]}>Groupe fiscal</Text>
              <Text style={[styles.th, { width: "20%", textAlign: "right", color: "#332E29" }]}>
                Total TTC
              </Text>
              <Text style={[styles.th, { width: "20%", textAlign: "right", color: "#332E29" }]}>
                Base HT
              </Text>
              <Text style={[styles.th, { width: "18%", textAlign: "right", color: "#332E29" }]}>
                TVA
              </Text>
            </View>
            {Object.keys(groupAgg).map((g) => {
              const row = groupAgg[g];
              return (
                <View key={g} style={styles.taxTableRow}>
                  <Text style={[styles.td, { width: "42%", fontSize: 7.5 }]}>{row.label}</Text>
                  <Text style={[styles.td, { width: "20%", textAlign: "right" }]}>
                    {formatAmountOnly(row.total)}
                  </Text>
                  <Text style={[styles.td, { width: "20%", textAlign: "right" }]}>
                    {formatAmountOnly(row.taxable)}
                  </Text>
                  <Text style={[styles.td, { width: "18%", textAlign: "right" }]}>
                    {formatAmountOnly(row.vat)}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={styles.totalsBox}>
            <View style={styles.totalRow}>
              <Text style={{ fontSize: 8.5, color: "#6B655D" }}>Total TTC :</Text>
              <Text style={{ fontSize: 8.8, fontWeight: "bold", color: "#332E29" }}>
                {formatAmountOnly(totalGeneralTTC)} FCFA
              </Text>
            </View>
            {aibAmount > 0 && (
              <View style={styles.totalRow}>
                <Text style={{ fontSize: 8, color: "#6B655D" }}>
                  AIB ({invoice.aib_rate === "rate_1" ? "1%" : "5%"}) :
                </Text>
                <Text style={{ fontSize: 8.5, color: "#332E29" }}>
                  {formatAmountOnly(aibAmount)} FCFA
                </Text>
              </View>
            )}
            {touristTaxAmount > 0 && (
              <View style={styles.totalRow}>
                <Text style={{ fontSize: 8, color: "#6B655D" }}>Taxe de sejour :</Text>
                <Text style={{ fontSize: 8.5, color: "#332E29" }}>
                  {formatAmountOnly(touristTaxAmount)} FCFA
                </Text>
              </View>
            )}
            <View style={styles.grandTotalRow}>
              <Text style={{ fontSize: 9.5, fontWeight: "bold", color: "#332E29" }}>NET A PAYER</Text>
              <Text style={{ fontSize: 10.5, fontWeight: "bold", color: "#332E29" }}>
                {formatAmountOnly(netToPay)} FCFA
              </Text>
            </View>
          </View>
        </View>

        {/* REPARTITION DES PAIEMENTS */}
        <View style={styles.paymentTable}>
          <View style={styles.taxTableHeader}>
            <Text style={[styles.th, { width: "50%", color: "#332E29" }]}>Mode de reglement</Text>
            <Text style={[styles.th, { width: "50%", textAlign: "right", color: "#332E29" }]}>
              Montant paye
            </Text>
          </View>
          <View style={styles.taxTableRow}>
            <Text style={[styles.td, { width: "50%" }]}>{paymentMethodLabel}</Text>
            <Text style={[styles.td, { width: "50%", textAlign: "right", fontWeight: "bold" }]}>
              {formatAmountOnly(netToPay)} FCFA
            </Text>
          </View>
        </View>

        {/* ELEMENTS DE SECURITE DE LA FACTURE NORMALISEE DGI */}
        <View style={styles.securityBlock}>
          <Text style={styles.securityTitle}>
            ELEMENTS DE SECURITE DE LA FACTURE NORMALISEE e-MECeF DGI
          </Text>

          {invoice.mecef_dgi_code ? (
            <View style={styles.securityContent}>
              {invoice.mecef_qr_code && (
                <Image src={invoice.mecef_qr_code} style={styles.qrCodeImg} />
              )}
              <View style={styles.securityLabelsCol}>
                <Text style={styles.securityLabel}>Code MECeF/DGI</Text>
                <Text style={styles.securityLabel}>MECeF NIM</Text>
                <Text style={styles.securityLabel}>MECeF Compteurs</Text>
                <Text style={styles.securityLabel}>MECeF Heure</Text>
              </View>
              <View style={styles.securityValuesCol}>
                <Text style={styles.securityValue}>{invoice.mecef_dgi_code}</Text>
                <Text style={styles.securityValue}>{invoice.mecef_nim || nim}</Text>
                <Text style={styles.securityValue}>{invoice.mecef_counters || "1/1 FV"}</Text>
                <Text style={styles.securityValue}>{mecefFormattedDate}</Text>
              </View>
            </View>
          ) : (
            <Text style={styles.unprocessedWarning}>
              Document non encore certifie par la DGI e-MECeF
            </Text>
          )}
        </View>

        {/* MESSAGE COMMERCIAL */}
        {invoice.commercial_message && (
          <Text style={styles.commercialMessage}>« {invoice.commercial_message} »</Text>
        )}

        {!isProduction && (
          <Text style={styles.testBannerBottom}>SIMULATION - SANS VALEUR FISCALE</Text>
        )}
      </Page>
    </Document>
  );
};
