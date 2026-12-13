import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { formatCFA_simple } from "@/lib/pdf-templates/pdf-utils";

const styles = StyleSheet.create({
  page: {
    padding: 36,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: "#332E29",
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 2,
    borderBottomColor: "#332E29",
    paddingBottom: 14,
    marginBottom: 18,
  },
  companyName: { fontSize: 16, fontWeight: "bold", color: "#332E29", marginBottom: 4 },
  muted: { fontSize: 8.5, color: "#8A857D", marginBottom: 2 },
  titleBox: { alignItems: "flex-end" },
  title: { fontSize: 16, fontWeight: "bold", color: "#332E29" },
  periodBadge: {
    marginTop: 5,
    backgroundColor: "#FFD946",
    paddingHorizontal: 8,
    paddingVertical: 3,
    fontSize: 9,
    fontWeight: "bold",
    color: "#332E29",
  },
  empBox: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#F5F4F2",
    borderWidth: 1,
    borderColor: "#D8D5D0",
    padding: 12,
    marginBottom: 18,
  },
  empCol: { width: "48%" },
  empName: { fontSize: 12, fontWeight: "bold", color: "#332E29", marginBottom: 4 },
  empLine: { fontSize: 8.5, color: "#332E29", marginBottom: 2 },
  table: { borderWidth: 1, borderColor: "#D8D5D0", marginBottom: 18 },
  tHead: {
    flexDirection: "row",
    backgroundColor: "#332E29",
    paddingVertical: 7,
    paddingHorizontal: 8,
  },
  thDesc: { flex: 4, color: "#FFFFFF", fontSize: 8.5, fontWeight: "bold" },
  thNum: { flex: 2, color: "#FFFFFF", fontSize: 8.5, fontWeight: "bold", textAlign: "right" },
  row: {
    flexDirection: "row",
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: "#D8D5D0",
  },
  rowAlt: {
    flexDirection: "row",
    paddingVertical: 7,
    paddingHorizontal: 8,
    backgroundColor: "#F5F4F2",
    borderBottomWidth: 0.5,
    borderBottomColor: "#D8D5D0",
  },
  tdDesc: { flex: 4, fontSize: 9, color: "#332E29" },
  tdNum: { flex: 2, fontSize: 9, fontFamily: "Courier", color: "#332E29", textAlign: "right" },
  sectionBar: {
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: "#F5F4F2",
    borderBottomWidth: 1,
    borderBottomColor: "#D8D5D0",
    fontSize: 8.5,
    fontWeight: "bold",
    color: "#332E29",
  },
  summaryWrap: { alignItems: "flex-end", marginTop: 6 },
  summaryBox: { width: "52%", borderWidth: 1, borderColor: "#D8D5D0" },
  sumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: "#D8D5D0",
  },
  netRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: "#FFD946",
  },
  netLabel: { fontSize: 11, fontWeight: "bold", color: "#332E29" },
  netVal: { fontSize: 12, fontFamily: "Courier", fontWeight: "bold", color: "#332E29" },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    borderTopWidth: 0.5,
    borderTopColor: "#D8D5D0",
    paddingTop: 6,
    textAlign: "center",
  },
  footerText: { fontSize: 7.5, color: "#8A857D" },
});

export const PayslipPDF = ({ payslip, company }: { payslip: any; company: any }) => {
  const monthName = new Date(payslip.year, payslip.month - 1).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });
  const emp = payslip.employee || {};
  const lines: any[] = Array.isArray(payslip.lines) ? payslip.lines : [];
  const earnings = lines.filter((l) => l.type === "earning");
  const deductions = lines.filter((l) => l.type === "deduction" || l.type === "tax");
  const employerContribs = lines.filter((l) => l.type === "employer_contribution");
  const totalDeductions = deductions.reduce((s, d) => s + Number(d.amount || 0), 0);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.companyName}>{company?.name || "Entreprise"}</Text>
            {company?.address ? <Text style={styles.muted}>{company.address}</Text> : null}
            {company?.city ? <Text style={styles.muted}>{company.city}</Text> : null}
            {company?.ifu ? <Text style={styles.muted}>{`IFU : ${company.ifu}`}</Text> : null}
            {company?.rccm ? <Text style={styles.muted}>{`RCCM : ${company.rccm}`}</Text> : null}
          </View>
          <View style={styles.titleBox}>
            <Text style={styles.title}>BULLETIN DE PAIE</Text>
            <Text style={styles.periodBadge}>{`Periode : ${monthName}`}</Text>
          </View>
        </View>

        <View style={styles.empBox}>
          <View style={styles.empCol}>
            <Text style={styles.muted}>SALARIE</Text>
            <Text style={styles.empName}>{`${emp.first_name || ""} ${emp.last_name || ""}`.trim() || "Salarie"}</Text>
            {emp.address ? <Text style={styles.empLine}>{emp.address}</Text> : null}
            {emp.city ? <Text style={styles.empLine}>{emp.city}</Text> : null}
            <Text style={styles.empLine}>
              {`N° CNSS : ${emp.social_security_number || "Non renseigne"}`}
            </Text>
          </View>
          <View style={styles.empCol}>
            <Text style={styles.empLine}>{`Poste : ${emp.position || "-"}`}</Text>
            {emp.department ? <Text style={styles.empLine}>{`Service : ${emp.department}`}</Text> : null}
            <Text style={styles.empLine}>{`Contrat : ${emp.contract_type || "-"}`}</Text>
            <Text style={styles.empLine}>
              {`Embauche : ${emp.hire_date ? new Date(emp.hire_date).toLocaleDateString("fr-FR") : "-"}`}
            </Text>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tHead}>
            <Text style={styles.thDesc}>Designation</Text>
            <Text style={styles.thNum}>Base</Text>
            <Text style={styles.thNum}>Taux</Text>
            <Text style={styles.thNum}>Montant</Text>
          </View>

          <View style={styles.rowAlt}>
            <Text style={{ ...styles.tdDesc, fontWeight: "bold" }}>Salaire de base</Text>
            <Text style={styles.tdNum}>-</Text>
            <Text style={styles.tdNum}>-</Text>
            <Text style={{ ...styles.tdNum, fontWeight: "bold" }}>{formatCFA_simple(payslip.base_salary)}</Text>
          </View>

          {earnings.map((e, i) => (
            <View key={`earn-${i}`} style={styles.row}>
              <Text style={styles.tdDesc}>{e.label}</Text>
              <Text style={styles.tdNum}>-</Text>
              <Text style={styles.tdNum}>-</Text>
              <Text style={styles.tdNum}>{formatCFA_simple(e.amount)}</Text>
            </View>
          ))}

          <View style={styles.rowAlt}>
            <Text style={{ ...styles.tdDesc, fontWeight: "bold" }}>Salaire brut total</Text>
            <Text style={styles.tdNum}>-</Text>
            <Text style={styles.tdNum}>-</Text>
            <Text style={{ ...styles.tdNum, fontWeight: "bold" }}>{formatCFA_simple(payslip.gross_salary)}</Text>
          </View>

          {deductions.length > 0 ? (
            <>
              <Text style={styles.sectionBar}>Retenues salariales et impots (CNSS, IPTS)</Text>
              {deductions.map((d, i) => (
                <View key={`ded-${i}`} style={styles.row}>
                  <Text style={styles.tdDesc}>{d.label}</Text>
                  <Text style={styles.tdNum}>{d.base ? formatCFA_simple(d.base) : "-"}</Text>
                  <Text style={styles.tdNum}>{d.rate ? `${(Number(d.rate) * 100).toFixed(2)} %` : "-"}</Text>
                  <Text style={styles.tdNum}>{`- ${formatCFA_simple(d.amount)}`}</Text>
                </View>
              ))}
            </>
          ) : null}

          {employerContribs.length > 0 ? (
            <>
              <Text style={styles.sectionBar}>Charges patronales (pour information)</Text>
              {employerContribs.map((c, i) => (
                <View key={`con-${i}`} style={styles.row}>
                  <Text style={styles.tdDesc}>{c.label}</Text>
                  <Text style={styles.tdNum}>{c.base ? formatCFA_simple(c.base) : "-"}</Text>
                  <Text style={styles.tdNum}>{c.rate ? `${(Number(c.rate) * 100).toFixed(2)} %` : "-"}</Text>
                  <Text style={styles.tdNum}>{formatCFA_simple(c.amount)}</Text>
                </View>
              ))}
            </>
          ) : null}
        </View>

        <View style={styles.summaryWrap}>
          <View style={styles.summaryBox}>
            <View style={styles.sumRow}>
              <Text style={{ fontSize: 9, color: "#8A857D" }}>Total retenues salariales</Text>
              <Text style={{ fontSize: 9.5, fontFamily: "Courier", fontWeight: "bold" }}>
                {formatCFA_simple(totalDeductions)}
              </Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={{ fontSize: 9, color: "#8A857D" }}>Cout total employeur</Text>
              <Text style={{ fontSize: 9.5, fontFamily: "Courier", fontWeight: "bold" }}>
                {formatCFA_simple(payslip.employer_cost)}
              </Text>
            </View>
            <View style={styles.netRow}>
              <Text style={styles.netLabel}>NET A PAYER</Text>
              <Text style={styles.netVal}>{formatCFA_simple(payslip.net_salary)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Conservez ce bulletin de paie sans limitation de duree. Document edite via Ceilow (Republique du Benin).
          </Text>
        </View>
      </Page>
    </Document>
  );
};
