export function formatAmountOnly(val: any): string {
  const num = Math.round(Number(val || 0));
  const formatted = new Intl.NumberFormat("fr-FR").format(num);
  return formatted.replace(/[\u202F\u00A0\s]/g, ".");
}

export function formatCFA_simple(val: any): string {
  return `${formatAmountOnly(val)} F`;
}
