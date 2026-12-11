import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/observability/logger";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const MECEF_ALERT_COOLDOWN_MS = 30 * 60 * 1000;
const mecefAlertLastSent = new Map<string, number>();

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export interface SendEmailResult {
  ok: boolean;
  id?: string;
  skipped?: boolean;
  error?: string;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getAppBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    "https://ceilow.com"
  ).replace(/\/+$/, "");
}

function getFromAddress(): string {
  return process.env.EMAIL_FROM?.trim() || "Ceilow <noreply@ceilow.com>";
}

function wrapEmailLayout(params: {
  title: string;
  preheader: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const safeTitle = escapeHtml(params.title);
  const safePreheader = escapeHtml(params.preheader);
  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `
        <div style="margin:24px 0 8px 0;">
          <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background-color:#FFD946;color:#332E29;font-weight:700;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:8px;border:1px solid #332E29;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </div>`
      : "";

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#F5F4F2;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#332E29;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreheader}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#FFFFFF;border:1px solid #D8D5D0;border-radius:10px;overflow:hidden;">
          <tr>
            <td style="background-color:#332E29;padding:20px 24px;">
              <div style="font-size:18px;font-weight:700;color:#FFD946;letter-spacing:-0.01em;">Ceilow</div>
              <div style="font-size:12px;color:#FFFFFF;opacity:0.8;margin-top:2px;">Comptabilite SYSCOHADA, TVA &amp; Facturation e-MECeF</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px 20px 24px;">
              <h1 style="margin:0 0 14px 0;font-size:20px;line-height:28px;color:#332E29;">${safeTitle}</h1>
              <div style="font-size:14px;line-height:22px;color:#332E29;">
                ${params.bodyHtml}
              </div>
              ${ctaBlock}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px;background-color:#F5F4F2;border-top:1px solid #D8D5D0;font-size:12px;line-height:18px;color:#8A857D;">
              Ce message a ete envoye automatiquement par Ceilow (${escapeHtml(getAppBaseUrl())}).
              Si vous n'etes pas concerne par cette action, ignorez cet e-mail ou contactez notre support.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Envoie un email transactionnel via l'API REST Resend.
 * Ne jette jamais d'exception pour ne pas casser les transactions metier appelantes.
 */
export async function sendTransactionalEmail(
  input: SendEmailInput
): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    logger.warn("email.resend_skipped_missing_key", {
      subject: input.subject,
    });
    return { ok: false, skipped: true, error: "RESEND_API_KEY manquant" };
  }

  const recipients = Array.isArray(input.to)
    ? input.to.map((e) => e.trim()).filter(Boolean)
    : [input.to.trim()].filter(Boolean);

  if (recipients.length === 0) {
    return { ok: false, skipped: true, error: "Aucun destinataire valide" };
  }

  try {
    const resp = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: getFromAddress(),
        to: recipients,
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    const data = await resp.json().catch(() => ({} as Record<string, unknown>));

    if (!resp.ok) {
      const errMsg =
        (typeof data?.message === "string" && data.message) ||
        `Resend HTTP ${resp.status}`;
      logger.error("email.resend_failed", {
        status: resp.status,
        subject: input.subject,
        recipients_count: recipients.length,
        reason: errMsg,
      });
      return { ok: false, error: errMsg };
    }

    const emailId = typeof data?.id === "string" ? data.id : undefined;
    logger.info("email.resend_sent", {
      email_id: emailId,
      subject: input.subject,
      recipients_count: recipients.length,
    });
    return { ok: true, id: emailId };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    logger.error("email.resend_exception", {
      subject: input.subject,
      reason,
    });
    return { ok: false, error: reason };
  }
}

export async function sendWelcomeEmail(params: {
  to: string;
  name: string;
  companyName: string;
  ifu: string;
}): Promise<SendEmailResult> {
  const baseUrl = getAppBaseUrl();
  const safeName = escapeHtml(params.name);
  const safeCompany = escapeHtml(params.companyName);
  const safeIfu = escapeHtml(params.ifu);

  const html = wrapEmailLayout({
    title: `Bienvenue sur Ceilow, ${params.name}`,
    preheader: `Votre dossier ${params.companyName} (IFU ${params.ifu}) et le plan SYSCOHADA sont prets.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Bonjour ${safeName},</p>
      <p style="margin:0 0 12px 0;">
        Votre espace entreprise <strong>${safeCompany}</strong> (IFU <strong>${safeIfu}</strong>) a bien ete cree et votre plan comptable SYSCOHADA revise a ete initialise automatiquement.
      </p>
      <p style="margin:0 0 12px 0;">Prochaines etapes recommandees :</p>
      <ul style="margin:0 0 12px 0;padding-left:20px;">
        <li>Configurez votre jeton e-MECeF DGI dans <strong>Parametres &gt; e-MECeF</strong> pour certifier vos factures en production.</li>
        <li>Creez vos premiers clients et emettez une facture normalisee ou une cle API dans <strong>Parametres &gt; Integrations API</strong>.</li>
      </ul>
    `,
    ctaLabel: "Acceder a mon espace",
    ctaUrl: `${baseUrl}/login`,
  });

  const text = [
    `Bonjour ${params.name},`,
    "",
    `Votre espace entreprise ${params.companyName} (IFU ${params.ifu}) est pret sur Ceilow.`,
    "Votre plan comptable SYSCOHADA revise a ete initialise.",
    "",
    `Connexion : ${baseUrl}/login`,
  ].join("\n");

  return sendTransactionalEmail({
    to: params.to,
    subject: `Bienvenue sur Ceilow — ${params.companyName}`,
    html,
    text,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  resetUrl: string;
}): Promise<SendEmailResult> {
  const safeName = escapeHtml(params.name);
  const safeUrl = escapeHtml(params.resetUrl);

  const html = wrapEmailLayout({
    title: "Reinitialisation de votre mot de passe",
    preheader: "Lien securise valable 1 heure pour definir un nouveau mot de passe Ceilow.",
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Bonjour ${safeName},</p>
      <p style="margin:0 0 12px 0;">
        Une demande de reinitialisation de mot de passe a ete effectuee pour votre compte Ceilow.
        Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe (lien valable <strong>1 heure</strong> et a usage unique).
      </p>
      <p style="margin:16px 0 0 0;font-size:12px;color:#8A857D;word-break:break-all;">
        Si le bouton ne s'ouvre pas, copiez ce lien dans votre navigateur :<br />
        <a href="${safeUrl}" style="color:#332E29;">${safeUrl}</a>
      </p>
    `,
    ctaLabel: "Definir un nouveau mot de passe",
    ctaUrl: params.resetUrl,
  });

  const text = [
    `Bonjour ${params.name},`,
    "",
    "Une demande de reinitialisation de mot de passe a ete effectuee pour votre compte Ceilow.",
    "Utilisez ce lien securise (valable 1 heure, usage unique) :",
    params.resetUrl,
    "",
    "Si vous n'etes pas a l'origine de cette demande, ignorez cet email.",
  ].join("\n");

  return sendTransactionalEmail({
    to: params.to,
    subject: "Reinitialisation de votre mot de passe Ceilow",
    html,
    text,
  });
}

export async function sendUserInvitationEmail(params: {
  to: string;
  name: string;
  companyName: string;
  roleLabel: string;
  invitedByName: string;
}): Promise<SendEmailResult> {
  const baseUrl = getAppBaseUrl();
  const safeName = escapeHtml(params.name);
  const safeCompany = escapeHtml(params.companyName);
  const safeRole = escapeHtml(params.roleLabel);
  const safeInviter = escapeHtml(params.invitedByName);

  const html = wrapEmailLayout({
    title: `Vous avez ete invite sur ${params.companyName}`,
    preheader: `${params.invitedByName} vous a cree un acces (${params.roleLabel}) sur Ceilow.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Bonjour ${safeName},</p>
      <p style="margin:0 0 12px 0;">
        <strong>${safeInviter}</strong> vous a ajoute a l'espace de gestion <strong>${safeCompany}</strong> sur Ceilow avec le role <strong>${safeRole}</strong>.
      </p>
      <p style="margin:0 0 12px 0;">
        Connectez-vous avec votre adresse e-mail (<strong>${escapeHtml(params.to)}</strong>) et le mot de passe temporaire transmis par votre administrateur, ou cliquez sur &laquo; Mot de passe oublie ? &raquo; sur la page de connexion pour definir votre mot de passe personnel.
      </p>
    `,
    ctaLabel: "Se connecter a Ceilow",
    ctaUrl: `${baseUrl}/login`,
  });

  const text = [
    `Bonjour ${params.name},`,
    "",
    `${params.invitedByName} vous a invite dans l'espace ${params.companyName} sur Ceilow (role : ${params.roleLabel}).`,
    `Connectez-vous avec ${params.to} sur ${baseUrl}/login (vous pouvez aussi utiliser "Mot de passe oublie ?" pour definir un nouveau mot de passe).`,
  ].join("\n");

  return sendTransactionalEmail({
    to: params.to,
    subject: `Invitation a rejoindre ${params.companyName} sur Ceilow`,
    html,
    text,
  });
}

export async function sendMecefAlertEmail(params: {
  companyId: string;
  companyName?: string | null;
  invoiceRef: string;
  errorMessage: string;
}): Promise<SendEmailResult> {
  const now = Date.now();
  const lastSent = mecefAlertLastSent.get(params.companyId) ?? 0;
  if (now - lastSent < MECEF_ALERT_COOLDOWN_MS) {
    return { ok: false, skipped: true, error: "Cooldown alerte e-MECeF actif" };
  }

  const admins = await prisma.user.findMany({
    where: {
      company_id: params.companyId,
      is_active: true,
      role: { in: ["owner", "admin"] },
    },
    select: { email: true },
  });

  const emails = admins.map((a) => a.email).filter(Boolean);
  if (emails.length === 0) {
    return { ok: false, skipped: true, error: "Aucun owner/admin actif" };
  }

  mecefAlertLastSent.set(params.companyId, now);
  const baseUrl = getAppBaseUrl();
  const companyLabel = params.companyName || "Votre entreprise";

  const html = wrapEmailLayout({
    title: `Alerte certification e-MECeF — ${params.invoiceRef}`,
    preheader: `Echec DGI sur la facture ${params.invoiceRef} (${companyLabel}).`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">
        La certification DGI e-MECeF a echoue pour la facture <strong>${escapeHtml(params.invoiceRef)}</strong> sur le dossier <strong>${escapeHtml(companyLabel)}</strong>.
      </p>
      <div style="margin:14px 0;padding:12px 14px;background-color:#F5F4F2;border-left:3px solid #FF5C5C;border-radius:4px;font-size:13px;color:#332E29;">
        <strong>Detail technique :</strong><br />
        ${escapeHtml(params.errorMessage)}
      </div>
      <p style="margin:0 0 12px 0;">
        Verifiez la validite de votre jeton e-MECeF dans <strong>Parametres &gt; e-MECeF</strong> ou relancez la certification depuis la fiche facture.
      </p>
    `,
    ctaLabel: "Verifier mes parametres e-MECeF",
    ctaUrl: `${baseUrl}/parametres`,
  });

  const text = [
    `Alerte certification e-MECeF (${companyLabel})`,
    `Facture : ${params.invoiceRef}`,
    `Erreur : ${params.errorMessage}`,
    `Parametres : ${baseUrl}/parametres`,
  ].join("\n");

  return sendTransactionalEmail({
    to: emails,
    subject: `[Action requise] Echec DGI e-MECeF sur ${params.invoiceRef}`,
    html,
    text,
  });
}

export async function sendContactLeadEmail(params: {
  kind: "contact" | "demo";
  nom: string;
  entreprise: string;
  email: string;
  telephone: string;
  sujet: string;
  secteur?: string;
  tailleEquipe?: string;
  message?: string;
}): Promise<SendEmailResult> {
  const dest = process.env.CONTACT_ALERT_EMAIL?.trim() || "contact@ceilow.com";
  const prefix = params.kind === "demo" ? "[Demande Demo]" : "[Contact Site]";

  const html = wrapEmailLayout({
    title: `${prefix} ${params.entreprise}`,
    preheader: `Nouvelle demande de ${params.nom} (${params.entreprise})`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Nouveau message recu depuis le site Ceilow :</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="6" style="border-collapse:collapse;font-size:13px;">
        <tr><td style="color:#8A857D;width:140px;">Nom</td><td><strong>${escapeHtml(params.nom)}</strong></td></tr>
        <tr><td style="color:#8A857D;">Entreprise</td><td><strong>${escapeHtml(params.entreprise)}</strong></td></tr>
        <tr><td style="color:#8A857D;">Email</td><td>${escapeHtml(params.email)}</td></tr>
        <tr><td style="color:#8A857D;">Telephone</td><td>${escapeHtml(params.telephone)}</td></tr>
        <tr><td style="color:#8A857D;">Sujet</td><td>${escapeHtml(params.sujet)}</td></tr>
        ${params.secteur ? `<tr><td style="color:#8A857D;">Secteur</td><td>${escapeHtml(params.secteur)}</td></tr>` : ""}
        ${params.tailleEquipe ? `<tr><td style="color:#8A857D;">Taille equipe</td><td>${escapeHtml(params.tailleEquipe)}</td></tr>` : ""}
      </table>
      ${
        params.message
          ? `<div style="margin-top:14px;padding:12px;background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:6px;white-space:pre-wrap;font-size:13px;">${escapeHtml(params.message)}</div>`
          : ""
      }
    `,
  });

  const text = [
    `${prefix} ${params.entreprise}`,
    `Nom : ${params.nom}`,
    `Email : ${params.email}`,
    `Telephone : ${params.telephone}`,
    `Sujet : ${params.sujet}`,
    params.secteur ? `Secteur : ${params.secteur}` : "",
    params.tailleEquipe ? `Taille : ${params.tailleEquipe}` : "",
    params.message ? `\nMessage :\n${params.message}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return sendTransactionalEmail({
    to: dest,
    subject: `${prefix} ${params.entreprise} — ${params.sujet}`,
    html,
    text,
    replyTo: params.email,
  });
}
