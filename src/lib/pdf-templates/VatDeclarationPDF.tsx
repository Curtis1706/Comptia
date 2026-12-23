import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: {
    padding: 36,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: "#332E29",
    backgroundColor: "#FFFFFF",
  },
  topBanner: {
    borderBottomWidth: 2,
    borderBottomColor: "#332E29",
    paddingBottom: 12,
    marginBottom: 16,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  republic: { fontSize: 8, fontWeight: "bold", color: "#8A857D", marginBottom: 3 },
  title: { fontSize: 13.5, fontWeight: "bold", color: "#332E29" },
  badge: {
    backgroundColor: "#FFD946",
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#332E29",
    alignSelf: "flex-start",
  },
  grid2: { flexDirection: "row", gap: 12, marginBottom: 16 },
  card: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#D8D5D0",
    backgroundColor: "#F5F4F2",
    padding: 10,
  },
  cardTitle: { fontSize: 8, fontWeight: "bold", color: "#8A857D", marginBottom: 5 },
  line: { fontSize: 9, color: "#332E29", marginBottom: 2.5 },
  table: { borderWidth: 1, borderColor: "#D8D5D0", marginBottom: 18 },
  tHead: {
    flexDirection: "row",
    backgroundColor: "#332E29",
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  th: { fontSize: 8.5, fontWeight: "bold", color: "#FFFFFF" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: "#D8D5D0",
  },
  rowHighlight: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 10,
    backgroundColor: "#FFD946",
    borderTopWidth: 1,
    borderTopColor: "#332E29",
  },
  tdCode: { width: 55, fontSize: 8.5, fontFamily: "Courier", color: "#8A857D" },
  tdLabel: { flex: 1, fontSize: 9, color: "#332E29" },
  tdVal: { width: 120, fontSize: 9.5, fontFamily: "Courier", fontWeight: "bold", textAlign: "right" },
  signBox: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#D8D5D0",
    padding: 12,
    minHeight: 86,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    borderTopWidth: 0.5,
    borderTopColor: "#D8D5D0",
    paddingTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  footerText: { fontSize: 7.5, color: "#8A857D" },
});

function fmtXof(n: number | string | undefined | null): string {
  const num = new Intl.NumberFormat("fr-FR")
    .format(Math.round(Number(n || 0)))
    .replace(/[\u202F\u00A0\s]/g, " ");
  return `${num} F CFA`;
}

function fmtFrDate(d: Date | string | null | undefined): string {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("fr-FR");
}

export function VatDeclarationPDF({
  company,
  declaration,
}: {
  company: {
    name: string;
    ifu?: string | null;
    rccm?: string | null;
    address?: string | null;
    city?: string | null;
    tax_regime?: string | null;
  };
  declaration: {
    id?: string;
    period_start: Date | string;
    period_end: Date | string;
    declaration_type: string;
    ca_ht: number | string;
    vat_collected: number | string;
    purchases_ht: number | string;
    vat_deductible: number | string;
    vat_due: number | string;
    penalty_amount?: number | string;
    deadline_date?: Date | string | null;
    status: string;
    submitted_at?: Date | string | null;
  };
}) {
  const vatDue = Number(declaration.vat_due || 0);
  const penalty = Number(declaration.penalty_amount || 0);
  const totalPayable = vatDue > 0 ? vatDue + penalty : 0;
  const isCredit = vatDue < 0;
  const statusLabel =
    declaration.status === "accepted"
      ? "Acceptee"
      : declaration.status === "submitted"
      ? `Soumise le ${fmtFrDate(declaration.submitted_at)}`
      : "Imprime preparatoire";

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.topBanner}>
          <View>
            <Text style={styles.republic}>REPUBLIQUE DU BENIN - DGI - TVA 18 %</Text>
            <Text style={styles.title}>DECLARATION DE TAXE SUR LA VALEUR AJOUTEE</Text>
            <Text style={{ fontSize: 8.5, color: "#8A857D", marginTop: 3 }}>
              {`Periode : du ${fmtFrDate(declaration.period_start)} au ${fmtFrDate(declaration.period_end)}`}
            </Text>
          </View>
          <Text style={styles.badge}>{statusLabel}</Text>
        </View>

        <View style={styles.grid2}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>CONTRIBUABLE</Text>
            <Text style={{ ...styles.line, fontWeight: "bold" }}>{company.name || "Entreprise"}</Text>
            <Text style={styles.line}>{`IFU : ${company.ifu || "Non renseigne"}`}</Text>
            {company.rccm ? <Text style={styles.line}>{`RCCM : ${company.rccm}`}</Text> : null}
            {company.address ? (
              <Text style={styles.line}>{`${company.address}${company.city ? `, ${company.city}` : ""}`}</Text>
            ) : null}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>DECLARATION</Text>
            <Text style={styles.line}>
              {`Periodicite : ${declaration.declaration_type === "quarterly" ? "Trimestrielle" : "Mensuelle"}`}
            </Text>
            <Text style={styles.line}>{`Echeance legale : ${fmtFrDate(declaration.deadline_date)}`}</Text>
            {declaration.id ? <Text style={styles.line}>{`Reference : ${declaration.id}`}</Text> : null}
            <Text style={styles.line}>{`Edite le : ${fmtFrDate(new Date())}`}</Text>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tHead}>
            <Text style={{ ...styles.th, width: 55 }}>Compte</Text>
            <Text style={{ ...styles.th, flex: 1 }}>Rubrique SYSCOHADA</Text>
            <Text style={{ ...styles.th, width: 120, textAlign: "right" }}>Montant (F CFA)</Text>
          </View>

          <View style={styles.row}>
            <Text style={styles.tdCode}>Cl. 70</Text>
            <Text style={styles.tdLabel}>Chiffre d&apos;affaires imposable Hors Taxes (Base collectee)</Text>
            <Text style={styles.tdVal}>{fmtXof(declaration.ca_ht)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.tdCode}>443</Text>
            <Text style={styles.tdLabel}>TVA collectee sur ventes et prestations (18 %)</Text>
            <Text style={styles.tdVal}>{fmtXof(declaration.vat_collected)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.tdCode}>Cl. 60</Text>
            <Text style={styles.tdLabel}>Achats et charges ouvrant droit a deduction (HT)</Text>
            <Text style={styles.tdVal}>{fmtXof(declaration.purchases_ht)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.tdCode}>445</Text>
            <Text style={styles.tdLabel}>TVA deductible / recuperable</Text>
            <Text style={styles.tdVal}>{fmtXof(declaration.vat_deductible)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.tdCode}>444</Text>
            <Text style={styles.tdLabel}>
              {isCredit ? "Credit de TVA reportable (TVA deductible > collectee)" : "TVA nette due avant penalite"}
            </Text>
            <Text style={styles.tdVal}>{fmtXof(Math.abs(vatDue))}</Text>
          </View>
          {penalty > 0 ? (
            <View style={styles.row}>
              <Text style={styles.tdCode}>-</Text>
              <Text style={styles.tdLabel}>Penalites ou majorations de retard</Text>
              <Text style={styles.tdVal}>{fmtXof(penalty)}</Text>
            </View>
          ) : null}
          <View style={styles.rowHighlight}>
            <Text style={{ ...styles.tdCode, color: "#332E29" }}>NET</Text>
            <Text style={{ ...styles.tdLabel, fontWeight: "bold" }}>
              {isCredit ? "CREDIT DE TVA A REPORTER" : "TOTAL TVA NETTE A VERSER A LA DGI"}
            </Text>
            <Text style={styles.tdVal}>{fmtXof(isCredit ? Math.abs(vatDue) : totalPayable)}</Text>
          </View>
        </View>

        <View style={styles.signBox}>
          <View>
            <Text style={styles.cardTitle}>ATTESTATION DU CONTRIBUABLE</Text>
            <Text style={{ fontSize: 8.5, color: "#8A857D", maxWidth: 270 }}>
              Certifie exact et conforme aux ecritures comptables SYSCOHADA de la periode pour report sur le portail e-Services de la DGI.
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.cardTitle}>SIGNATURE ET CACHET</Text>
            <Text style={{ fontSize: 8, color: "#8A857D", marginTop: 28 }}>Date : ____ / ____ / ________</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Document comptable preparatoire edite par Ceilow</Text>
          <Text style={styles.footerText}>SYSCOHADA / DGI Benin</Text>
        </View>
      </Page>
    </Document>
  );
}
