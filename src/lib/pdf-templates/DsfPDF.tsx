import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { DsfReport } from "@/lib/dsf";

const styles = StyleSheet.create({
  page: {
    padding: 32,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: "#332E29",
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 2,
    borderBottomColor: "#332E29",
    paddingBottom: 12,
    marginBottom: 16,
  },
  companyName: { fontSize: 15, fontWeight: "bold", color: "#332E29", marginBottom: 3 },
  mutedText: { fontSize: 8, color: "#8A857D", marginBottom: 1.5 },
  docTitleBox: { alignItems: "flex-end" },
  docTitle: { fontSize: 13, fontWeight: "bold", color: "#332E29" },
  docSub: { fontSize: 8.5, color: "#8A857D", marginTop: 2 },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: "bold",
    color: "#332E29",
    backgroundColor: "#F5F4F2",
    borderWidth: 1,
    borderColor: "#D8D5D0",
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 8,
    marginBottom: 6,
  },
  twoCols: { flexDirection: "row", gap: 12 },
  col: { flex: 1, borderWidth: 1, borderColor: "#D8D5D0" },
  colHead: {
    backgroundColor: "#F5F4F2",
    borderBottomWidth: 1,
    borderBottomColor: "#D8D5D0",
    padding: 6,
    fontSize: 9,
    fontWeight: "bold",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderBottomWidth: 0.5,
    borderBottomColor: "#D8D5D0",
  },
  rowTotal: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 7,
    paddingVertical: 7,
    backgroundColor: "#FFD946",
    borderTopWidth: 1,
    borderTopColor: "#332E29",
  },
  rowLabel: { fontSize: 8.5, color: "#332E29", flex: 1, paddingRight: 6 },
  rowVal: { fontSize: 8.5, fontFamily: "Courier", fontWeight: "bold", color: "#332E29" },
  subDetail: { fontSize: 7.5, color: "#8A857D", paddingHorizontal: 7, paddingBottom: 4 },
  statusBar: {
    marginTop: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: "#D8D5D0",
    backgroundColor: "#F5F4F2",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  sigTableHead: {
    flexDirection: "row",
    backgroundColor: "#332E29",
    paddingVertical: 5,
    paddingHorizontal: 7,
  },
  sigHeadText: { fontSize: 8, fontWeight: "bold", color: "#FFFFFF" },
  sigRow: {
    flexDirection: "row",
    paddingVertical: 4,
    paddingHorizontal: 7,
    borderBottomWidth: 0.5,
    borderBottomColor: "#D8D5D0",
  },
  sigRowHighlight: {
    flexDirection: "row",
    paddingVertical: 5,
    paddingHorizontal: 7,
    backgroundColor: "#F5F4F2",
    borderBottomWidth: 0.5,
    borderBottomColor: "#D8D5D0",
  },
  sigCode: { width: 65, fontSize: 8, fontFamily: "Courier", color: "#8A857D" },
  sigLabel: { flex: 1, fontSize: 8, color: "#332E29" },
  sigVal: { width: 100, fontSize: 8, fontFamily: "Courier", textAlign: "right", color: "#332E29" },
  tafireGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  tafireCard: {
    width: "48.8%",
    borderWidth: 1,
    borderColor: "#D8D5D0",
    padding: 7,
    backgroundColor: "#FFFFFF",
  },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 32,
    right: 32,
    borderTopWidth: 0.5,
    borderTopColor: "#D8D5D0",
    paddingTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  footerText: { fontSize: 7.5, color: "#8A857D" },
});

function fmtXof(value: number | undefined | null): string {
  const rounded = Math.round(Number(value || 0));
  const num = new Intl.NumberFormat("fr-FR").format(rounded).replace(/[\u202F\u00A0\s]/g, " ");
  return `${num} F CFA`;
}

export function DsfPDF({
  report,
  company,
}: {
  report: DsfReport;
  company: {
    name: string;
    ifu?: string | null;
    rccm?: string | null;
    address?: string | null;
    city?: string | null;
  };
}) {
  const { bilan, compteResultat, tafire, fiscalYear } = report;
  const generatedAt = new Date().toLocaleDateString("fr-FR");
  const isBalanced = bilan.equilibre.estEquilibre;

  const tafireItems = [
    { label: "Capacite d'Autofinancement (CAF)", val: tafire.caf },
    { label: "Variation du BFR", val: tafire.variationBFR },
    { label: "Flux de tresorerie d'exploitation", val: tafire.fluxTresorerieExploitation },
    { label: "Flux d'investissements", val: tafire.investissements },
    { label: "Flux de financements", val: tafire.financements },
    { label: "Variation de tresorerie nette", val: tafire.variationTresorerieNette },
  ];

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.companyName}>{company.name || "Entreprise"}</Text>
            {company.ifu ? <Text style={styles.mutedText}>{`IFU : ${company.ifu}`}</Text> : null}
            {company.rccm ? <Text style={styles.mutedText}>{`RCCM : ${company.rccm}`}</Text> : null}
            {company.address ? (
              <Text style={styles.mutedText}>
                {`${company.address}${company.city ? `, ${company.city}` : ""}`}
              </Text>
            ) : null}
          </View>
          <View style={styles.docTitleBox}>
            <Text style={styles.docTitle}>{`DSF SYSCOHADA revise ${fiscalYear}`}</Text>
            <Text style={styles.docSub}>{`Exercice clos le 31/12/${fiscalYear}`}</Text>
            <Text style={styles.docSub}>{`Edite le ${generatedAt} via Ceilow`}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>1. Bilan SYSCOHADA (Actif et Passif)</Text>
        <View style={styles.twoCols}>
          <View style={styles.col}>
            <Text style={styles.colHead}>ACTIF (Emplois)</Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Actif immobilise (Classe 2)</Text>
              <Text style={styles.rowVal}>{fmtXof(bilan.actif.actifImmobilise.net)}</Text>
            </View>
            <Text style={styles.subDetail}>
              {`Brut : ${fmtXof(bilan.actif.actifImmobilise.brut)} | Amort. : ${fmtXof(bilan.actif.actifImmobilise.amortissements)}`}
            </Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Actif circulant (Classes 3 et 4)</Text>
              <Text style={styles.rowVal}>{fmtXof(bilan.actif.actifCirculant.net)}</Text>
            </View>
            <Text style={styles.subDetail}>
              {`Brut : ${fmtXof(bilan.actif.actifCirculant.brut)} | Depr. : ${fmtXof(bilan.actif.actifCirculant.depreciations)}`}
            </Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Tresorerie-Actif (Classe 5)</Text>
              <Text style={styles.rowVal}>{fmtXof(bilan.actif.tresorerieActif.montant)}</Text>
            </View>
            <View style={styles.rowTotal}>
              <Text style={styles.rowLabel}>TOTAL ACTIF</Text>
              <Text style={styles.rowVal}>{fmtXof(bilan.actif.totalActif)}</Text>
            </View>
          </View>

          <View style={styles.col}>
            <Text style={styles.colHead}>PASSIF (Ressources)</Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Capitaux propres (Classe 1)</Text>
              <Text style={styles.rowVal}>{fmtXof(bilan.passif.capitauxPropres.montant)}</Text>
            </View>
            <Text style={styles.subDetail}>
              {`Dont resultat net : ${fmtXof(bilan.equilibre.resultatNetExercice)}`}
            </Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Dettes financieres (16, 17, 19)</Text>
              <Text style={styles.rowVal}>{fmtXof(bilan.passif.dettesFinancieres.montant)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Passif circulant (Classe 4)</Text>
              <Text style={styles.rowVal}>{fmtXof(bilan.passif.passifCirculant.montant)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Tresorerie-Passif (Compte 56)</Text>
              <Text style={styles.rowVal}>{fmtXof(bilan.passif.tresoreriePassif.montant)}</Text>
            </View>
            <View style={styles.rowTotal}>
              <Text style={styles.rowLabel}>TOTAL PASSIF</Text>
              <Text style={styles.rowVal}>{fmtXof(bilan.passif.totalPassif)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.statusBar}>
          <Text style={styles.rowLabel}>Controle d&apos;equilibre bilanciel</Text>
          <Text
            style={{
              ...styles.rowVal,
              color: isBalanced ? "#0D6E4B" : "#AA1D1D",
            }}
          >
            {isBalanced ? "Equilibre (Actif = Passif)" : `Ecart de ${fmtXof(bilan.equilibre.difference)}`}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>3. TAFIRE (Flux financiers de l&apos;exercice)</Text>
        <View style={styles.tafireGrid}>
          {tafireItems.map((item) => (
            <View key={item.label} style={styles.tafireCard}>
              <Text style={styles.mutedText}>{item.label}</Text>
              <Text style={{ ...styles.rowVal, fontSize: 10, marginTop: 3 }}>{fmtXof(item.val)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>DSF SYSCOHADA revise, Republique du Benin</Text>
          <Text style={styles.footerText}>Page 1 / 2</Text>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.companyName}>{company.name || "Entreprise"}</Text>
            <Text style={styles.mutedText}>{`Compte de Resultat SIG - Exercice ${fiscalYear}`}</Text>
          </View>
          <View style={styles.docTitleBox}>
            <Text style={styles.docTitle}>{`Resultat net : ${fmtXof(compteResultat.resultatNet)}`}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>2. Soldes Intermediaires de Gestion (SIG SYSCOHADA)</Text>
        <View style={{ borderWidth: 1, borderColor: "#D8D5D0" }}>
          <View style={styles.sigTableHead}>
            <Text style={{ ...styles.sigHeadText, width: 65 }}>Code</Text>
            <Text style={{ ...styles.sigHeadText, flex: 1 }}>Libelle</Text>
            <Text style={{ ...styles.sigHeadText, width: 100, textAlign: "right" }}>Montant</Text>
          </View>
          {compteResultat.sigDetails.map((row, idx) => {
            const highlight = Boolean(row.isTotal || row.isSubtotal);
            return (
              <View key={`${row.code}-${idx}`} style={highlight ? styles.sigRowHighlight : styles.sigRow}>
                <Text style={styles.sigCode}>{row.code}</Text>
                <Text style={{ ...styles.sigLabel, fontWeight: highlight ? "bold" : "normal" }}>
                  {row.label}
                </Text>
                <Text style={{ ...styles.sigVal, fontWeight: highlight ? "bold" : "normal" }}>
                  {fmtXof(row.montant)}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Genere automatiquement depuis les ecritures validees Ceilow</Text>
          <Text style={styles.footerText}>Page 2 / 2</Text>
        </View>
      </Page>
    </Document>
  );
}
