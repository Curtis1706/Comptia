"use client";

export type InvoicePrintFormat = "ticket" | "ticket58" | "a4";

export const PRINT_FORMAT_LABELS: Record<InvoicePrintFormat, string> = {
  ticket: "Ticket 80mm",
  ticket58: "Ticket 58mm",
  a4: "Format A4",
};

const STORAGE_KEY = "ceilow_preferred_print_format";

export function getPreferredPrintFormat(): InvoicePrintFormat {
  if (typeof window === "undefined") return "ticket";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "ticket" || saved === "ticket58" || saved === "a4") {
      return saved;
    }
  } catch {
    // Stockage local indisponible (navigation privee stricte)
  }
  return "ticket";
}

export function setPreferredPrintFormat(format: InvoicePrintFormat): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, format);
  } catch {
    // Ignorer si quota ou stockage bloque
  }
}

/**
 * Telecharge le PDF serveur au format choisi et declenche l'impression navigateur
 * via une iframe masquee (compatible --kiosk-printing sur PC caisse Chrome/Edge).
 */
export async function printInvoicePdf(
  invoiceId: string,
  format: InvoicePrintFormat = getPreferredPrintFormat()
): Promise<void> {
  const res = await fetch(
    `/api/invoices/${invoiceId}/pdf?format=${format}&disposition=inline`,
    { credentials: "include" }
  );

  if (res.status === 401 || res.status === 403) {
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
    throw new Error("Session expirée. Veuillez vous reconnecter.");
  }

  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    throw new Error(
      errJson?.error || `Impossible de générer le document à imprimer (HTTP ${res.status}).`
    );
  }

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  iframe.setAttribute("aria-hidden", "true");
  iframe.src = blobUrl;

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
      URL.revokeObjectURL(blobUrl);
    }, 1000);
  };

  await new Promise<void>((resolve) => {
    const fallbackTimer = setTimeout(() => {
      cleanup();
      resolve();
    }, 60000);

    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) {
          window.open(blobUrl, "_blank", "noopener,noreferrer");
          clearTimeout(fallbackTimer);
          cleanup();
          resolve();
          return;
        }
        win.addEventListener(
          "afterprint",
          () => {
            clearTimeout(fallbackTimer);
            cleanup();
          },
          { once: true }
        );
        win.focus();
        win.print();
        resolve();
      } catch {
        window.open(blobUrl, "_blank", "noopener,noreferrer");
        clearTimeout(fallbackTimer);
        cleanup();
        resolve();
      }
    };

    iframe.onerror = () => {
      clearTimeout(fallbackTimer);
      cleanup();
      window.open(blobUrl, "_blank", "noopener,noreferrer");
      resolve();
    };

    document.body.appendChild(iframe);
  });
}
