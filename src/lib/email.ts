import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/observability/logger";
import { SECTORS_LIST } from "@/constants/sector-modules";

const TEAM_SIZE_LABELS: Record<string, string> = {
  "1-5": "1 a 5 personnes",
  "6-20": "6 a 20 personnes",
  "21-50": "21 a 50 personnes",
  "50+": "Plus de 50 personnes",
};

function resolveSectorLabel(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return SECTORS_LIST.find((s) => s.key === trimmed)?.label ?? trimmed;
}

function resolveTeamSizeLabel(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return TEAM_SIZE_LABELS[trimmed] ?? trimmed;
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const MECEF_ALERT_COOLDOWN_MS = 30 * 60 * 1000;
const mecefAlertLastSent = new Map<string, number>();

const HEADER_LOGO_URL = "https://ceilow.com/logo/ceilow_web_jaune.svg";
const FOOTER_LOGO_URL = "https://ceilow.com/logo/ceilow_web_jaune.svg";

export interface SendEmailInput {
  to: string | string[];
  cc?: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: Array<{ filename: string; content: string }>;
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
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 8px 0;">
          <tr>
            <td align="center" bgcolor="#FFD946" style="background-color:#FFD946;border-radius:8px;border:1px solid #332E29;">
              <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;padding:12px 22px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:700;line-height:20px;color:#332E29;text-decoration:none;">
                ${escapeHtml(params.ctaLabel)}
              </a>
            </td>
          </tr>
        </table>`
      : "";

  return `<!DOCTYPE html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="color-scheme" content="light only" />
  <meta name="supported-color-schemes" content="light only" />
  <title>${safeTitle}</title>
  <style type="text/css">
    :root { color-scheme: light only; supported-color-schemes: light only; }
    body, table, td, p, a, h1 { font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; }
  </style>
</head>
<body bgcolor="#F5F4F2" style="margin:0;padding:0;background-color:#F5F4F2;color:#332E29;">
  <div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#F5F4F2;">${safePreheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F5F4F2" style="background-color:#F5F4F2;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#FFFFFF" style="max-width:580px;background-color:#FFFFFF;border:1px solid #D8D5D0;border-radius:10px;overflow:hidden;">
          <tr>
            <td align="left" bgcolor="#332E29" style="background-color:#332E29;padding:20px 24px;">
              <a href="https://ceilow.com" style="text-decoration:none;display:inline-block;">
                <img src="${HEADER_LOGO_URL}" alt="Ceilow" width="126" height="32" style="display:block;width:126px;height:32px;max-width:126px;border:0;outline:none;text-decoration:none;" />
              </a>
            </td>
          </tr>
          <tr>
            <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:28px 24px 24px 24px;color:#332E29;">
              <h1 style="margin:0 0 16px 0;font-size:20px;font-weight:700;line-height:28px;color:#332E29;">${safeTitle}</h1>
              <div style="font-size:14px;line-height:22px;color:#332E29;">
                ${params.bodyHtml}
              </div>
              ${ctaBlock}
            </td>
          </tr>
          <tr>
            <td bgcolor="#332E29" style="background-color:#332E29;padding:20px 24px;border-top:1px solid #D8D5D0;color:#FFFFFF;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" style="padding-bottom:12px;">
                    <a href="https://ceilow.com" style="text-decoration:none;display:inline-block;">
                      <img src="${FOOTER_LOGO_URL}" alt="Ceilow" width="98" height="25" style="display:block;width:98px;height:25px;max-width:98px;border:0;outline:none;text-decoration:none;" />
                    </a>
                  </td>
                </tr>
                <tr>
                  <td style="font-size:12px;line-height:19px;color:#D8D5D0;">
                    Cotonou, Republique du Benin<br />
                    Support : <a href="mailto:contact@ceilow.com" style="color:#FFD946;text-decoration:none;">contact@ceilow.com</a>
                    &nbsp;|&nbsp; <a href="https://wa.me/2290162789305" style="color:#FFD946;text-decoration:none;">WhatsApp : +229 01 62 78 93 05</a>
                    &nbsp;|&nbsp; <a href="https://ceilow.com" style="color:#FFD946;text-decoration:none;">ceilow.com</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:10px;font-size:11px;line-height:17px;color:#B5AFA6;">
                    Message transactionnel automatique. Si vous n'etes pas concerne par cette operation, ignorez cet e-mail ou ecrivez a contact@ceilow.com.
                  </td>
                </tr>
              </table>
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

  const ccRecipients = input.cc
    ? Array.isArray(input.cc)
      ? input.cc.map((e) => e.trim()).filter(Boolean)
      : [input.cc.trim()].filter(Boolean)
    : [];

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
        ...(ccRecipients.length > 0 ? { cc: ccRecipients } : {}),
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        ...(input.attachments?.length ? { attachments: input.attachments } : {}),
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

export async function sendSignupOtpEmail(params: {
  to: string;
  name: string;
  code: string;
}): Promise<SendEmailResult> {
  const digits = params.code.replace(/\D/g, "").slice(0, 6).split("");
  const digitCells = digits
    .map(
      (d) =>
        `<td align="center" valign="middle" width="44" height="48" bgcolor="#F5F4F2" style="width:44px;height:48px;background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;font-family:'Courier New',Courier,monospace;font-size:22px;font-weight:700;color:#332E29;text-align:center;">${escapeHtml(d)}</td>`
    )
    .join(`<td width="8" style="width:8px;">&nbsp;</td>`);

  const html = wrapEmailLayout({
    title: "Code de verification de votre compte",
    preheader: `Votre code de confirmation a 6 chiffres : ${params.code}`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;color:#332E29;">Bonjour ${escapeHtml(params.name)},</p>
      <p style="margin:0 0 18px 0;color:#332E29;">
        Saisissez le code a 6 chiffres ci-dessous pour confirmer votre adresse e-mail et finaliser la creation de votre dossier entreprise :
      </p>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 18px auto;">
        <tr>${digitCells}</tr>
      </table>
      <p style="margin:0;font-size:13px;color:#6B655E;">
        Ce code est valable pendant <strong>10 minutes</strong> et ne doit etre partage avec personne.
      </p>
    `,
  });

  const text = [
    `Bonjour ${params.name},`,
    "",
    `Votre code de verification a 6 chiffres : ${params.code}`,
    "Ce code est valable pendant 10 minutes.",
  ].join("\n");

  return sendTransactionalEmail({
    to: params.to,
    subject: `${params.code} est votre code de verification`,
    html,
    text,
  });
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
    title: `Bienvenue, ${params.name}`,
    preheader: `Votre dossier ${params.companyName} (IFU ${params.ifu}) et le plan SYSCOHADA sont prets.`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;color:#332E29;">Bonjour ${safeName},</p>
      <p style="margin:0 0 12px 0;color:#332E29;">
        Votre espace entreprise <strong>${safeCompany}</strong> (IFU <strong>${safeIfu}</strong>) a bien ete cree et votre plan comptable SYSCOHADA revise a ete initialise automatiquement.
      </p>
      <p style="margin:0 0 8px 0;color:#332E29;">Prochaines etapes recommandees :</p>
      <ul style="margin:0 0 12px 0;padding-left:20px;color:#332E29;">
        <li>Configurez votre jeton e-MECeF DGI dans <strong>Parametres &gt; e-MECeF</strong> pour certifier vos factures en production.</li>
        <li>Creez vos premiers clients et connectez votre ERP/caisse via <strong>Parametres &gt; Integrations</strong>.</li>
      </ul>
    `,
    ctaLabel: "Acceder a mon espace",
    ctaUrl: `${baseUrl}/login`,
  });

  const text = [
    `Bonjour ${params.name},`,
    "",
    `Votre espace entreprise ${params.companyName} (IFU ${params.ifu}) est pret.`,
    "Votre plan comptable SYSCOHADA revise a ete initialise.",
    "",
    `Connexion : ${baseUrl}/login`,
  ].join("\n");

  return sendTransactionalEmail({
    to: params.to,
    subject: `Votre espace ${params.companyName} est pret`,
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
    preheader: "Lien securise valable 1 heure pour definir un nouveau mot de passe.",
    bodyHtml: `
      <p style="margin:0 0 12px 0;color:#332E29;">Bonjour ${safeName},</p>
      <p style="margin:0 0 12px 0;color:#332E29;">
        Une demande de reinitialisation de mot de passe a ete effectuee pour votre compte.
        Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe (lien valable <strong>1 heure</strong> et a usage unique).
      </p>
      <p style="margin:16px 0 0 0;font-size:12px;color:#6B655E;word-break:break-all;">
        Si le bouton ne s'ouvre pas, copiez ce lien dans votre navigateur :<br />
        <a href="${safeUrl}" style="color:#332E29;text-decoration:underline;">${safeUrl}</a>
      </p>
    `,
    ctaLabel: "Definir un nouveau mot de passe",
    ctaUrl: params.resetUrl,
  });

  const text = [
    `Bonjour ${params.name},`,
    "",
    "Une demande de reinitialisation de mot de passe a ete effectuee pour votre compte.",
    "Utilisez ce lien securise (valable 1 heure, usage unique) :",
    params.resetUrl,
    "",
    "Si vous n'etes pas a l'origine de cette demande, ignorez cet email.",
  ].join("\n");

  return sendTransactionalEmail({
    to: params.to,
    subject: "Reinitialisation de votre mot de passe",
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
    title: `Invitation a rejoindre ${params.companyName}`,
    preheader: `${params.invitedByName} vous a cree un acces (${params.roleLabel}).`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;color:#332E29;">Bonjour ${safeName},</p>
      <p style="margin:0 0 12px 0;color:#332E29;">
        <strong>${safeInviter}</strong> vous a ajoute a l'espace de gestion <strong>${safeCompany}</strong> avec le role <strong>${safeRole}</strong>.
      </p>
      <p style="margin:0 0 12px 0;color:#332E29;">
        Connectez-vous avec votre adresse e-mail (<strong>${escapeHtml(params.to)}</strong>) et le mot de passe temporaire transmis par votre administrateur, ou cliquez sur &laquo; Mot de passe oublie ? &raquo; sur la page de connexion pour definir votre mot de passe personnel.
      </p>
    `,
    ctaLabel: "Acceder a la connexion",
    ctaUrl: `${baseUrl}/login`,
  });

  const text = [
    `Bonjour ${params.name},`,
    "",
    `${params.invitedByName} vous a invite dans l'espace ${params.companyName} (role : ${params.roleLabel}).`,
    `Connectez-vous avec ${params.to} sur ${baseUrl}/login (vous pouvez aussi utiliser "Mot de passe oublie ?" pour definir un nouveau mot de passe).`,
  ].join("\n");

  return sendTransactionalEmail({
    to: params.to,
    subject: `Invitation a rejoindre ${params.companyName}`,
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
    title: `Alerte certification e-MECeF : ${params.invoiceRef}`,
    preheader: `Echec DGI sur la facture ${params.invoiceRef} (${companyLabel}).`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;color:#332E29;">
        La certification DGI e-MECeF a echoue pour la facture <strong>${escapeHtml(params.invoiceRef)}</strong> sur le dossier <strong>${escapeHtml(companyLabel)}</strong>.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:14px 0;">
        <tr>
          <td bgcolor="#F5F4F2" style="background-color:#F5F4F2;border:1px solid #FF5C5C;border-radius:6px;padding:12px 14px;font-size:13px;line-height:20px;color:#332E29;">
            <strong>Detail technique :</strong><br />
            ${escapeHtml(params.errorMessage)}
          </td>
        </tr>
      </table>
      <p style="margin:0 0 12px 0;color:#332E29;">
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

const DEFAULT_ADMIN_TEAM_EMAILS = [
  "alhtdharry7@gmail.com",
  "firinzegbenitodossou@gmail.com",
];

function parseEmailList(raw?: string): string[] {
  return (raw || "")
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && s.toLowerCase() !== "contact@ceilow.com");
}

function dedupeEmails(emails: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of emails) {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (!key || key === "contact@ceilow.com" || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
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
  const demoEnv = parseEmailList(process.env.DEMO_ALERT_EMAIL);
  const contactEnv = parseEmailList(process.env.CONTACT_ALERT_EMAIL);
  const dest = dedupeEmails([
    ...DEFAULT_ADMIN_TEAM_EMAILS,
    ...(params.kind === "demo" ? demoEnv : contactEnv),
  ]);
  const prefix = params.kind === "demo" ? "[Demande Demo]" : "[Contact Site]";
  const sectorLabel = resolveSectorLabel(params.secteur);
  const teamSizeLabel = resolveTeamSizeLabel(params.tailleEquipe);

  const html = wrapEmailLayout({
    title: `${prefix} ${params.entreprise}`,
    preheader: `Nouvelle demande de ${params.nom} (${params.entreprise})`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;color:#332E29;">Nouveau message recu depuis la plateforme :</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="6" border="0" style="border-collapse:collapse;font-size:13px;color:#332E29;">
        <tr><td style="color:#6B655E;width:140px;border-bottom:1px solid #D8D5D0;">Nom</td><td style="color:#332E29;border-bottom:1px solid #D8D5D0;"><strong>${escapeHtml(params.nom)}</strong></td></tr>
        <tr><td style="color:#6B655E;border-bottom:1px solid #D8D5D0;">Entreprise</td><td style="color:#332E29;border-bottom:1px solid #D8D5D0;"><strong>${escapeHtml(params.entreprise)}</strong></td></tr>
        <tr><td style="color:#6B655E;border-bottom:1px solid #D8D5D0;">Email</td><td style="color:#332E29;border-bottom:1px solid #D8D5D0;">${escapeHtml(params.email)}</td></tr>
        <tr><td style="color:#6B655E;border-bottom:1px solid #D8D5D0;">Telephone</td><td style="color:#332E29;border-bottom:1px solid #D8D5D0;">${escapeHtml(params.telephone)}</td></tr>
        <tr><td style="color:#6B655E;border-bottom:1px solid #D8D5D0;">Sujet</td><td style="color:#332E29;border-bottom:1px solid #D8D5D0;">${escapeHtml(params.sujet)}</td></tr>
        ${sectorLabel ? `<tr><td style="color:#6B655E;border-bottom:1px solid #D8D5D0;">Secteur</td><td style="color:#332E29;border-bottom:1px solid #D8D5D0;">${escapeHtml(sectorLabel)}</td></tr>` : ""}
        ${teamSizeLabel ? `<tr><td style="color:#6B655E;border-bottom:1px solid #D8D5D0;">Taille equipe</td><td style="color:#332E29;border-bottom:1px solid #D8D5D0;">${escapeHtml(teamSizeLabel)}</td></tr>` : ""}
      </table>
      ${
        params.message
          ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:14px;"><tr><td bgcolor="#F5F4F2" style="background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:6px;padding:12px 14px;white-space:pre-wrap;font-size:13px;line-height:20px;color:#332E29;">${escapeHtml(params.message)}</td></tr></table>`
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
    sectorLabel ? `Secteur : ${sectorLabel}` : "",
    teamSizeLabel ? `Taille : ${teamSizeLabel}` : "",
    params.message ? `\nMessage :\n${params.message}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return sendTransactionalEmail({
    to: dest,
    subject: `${prefix} ${params.entreprise} : ${params.sujet}`,
    html,
    text,
    replyTo: params.email,
  });
}

export interface SendSystemEmailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  from?: string;
}

export interface SendSystemEmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Envoie un e-mail plateforme depuis le back-office admin via Resend.
 */
export async function sendSystemEmail(
  options: SendSystemEmailOptions
): Promise<SendSystemEmailResult> {
  const html =
    options.html ||
    wrapEmailLayout({
      title: options.subject,
      preheader: options.subject,
      bodyHtml: `<div style="white-space:pre-wrap;color:#332E29;">${escapeHtml(options.text)}</div>`,
    });

  const res = await sendTransactionalEmail({
    to: options.to,
    subject: options.subject,
    html,
    text: options.text,
  });

  if (res.ok) {
    return {
      success: true,
      messageId: res.id || `resend_${Date.now()}`,
    };
  }

  return {
    success: false,
    error: res.error || "Échec d'envoi Resend",
  };
}

export async function sendInvoicePdfEmail(params: {
  to: string;
  cc?: string[];
  subject?: string | null;
  companyName: string;
  replyTo?: string;
  invoiceRef: string;
  clientName?: string | null;
  totalTtc: number;
  mecefCode?: string | null;
  mecefNim?: string | null;
  customMessage?: string | null;
  pdfBuffer: Buffer;
  pdfFilename: string;
}): Promise<SendEmailResult> {
  const safeCompany = escapeHtml(params.companyName);
  const safeRef = escapeHtml(params.invoiceRef);
  const safeClient = params.clientName ? escapeHtml(params.clientName) : null;
  const formattedTotal = new Intl.NumberFormat("fr-FR")
    .format(Math.round(Number(params.totalTtc || 0)))
    .replace(/[\u202F\u00A0\s]/g, " ");
  const safeMessage = params.customMessage?.trim()
    ? escapeHtml(params.customMessage.trim())
    : null;

  const subject =
    params.subject?.trim() || `${params.companyName} - Document ${params.invoiceRef}`;
  const mecefRows = params.mecefCode
    ? `
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Code MECeF/DGI</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;font-weight:700;font-family:monospace;color:#332E29;text-align:right;">${escapeHtml(params.mecefCode)}</td>
      </tr>
      ${
        params.mecefNim
          ? `<tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">NIM e-MECeF</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;font-family:monospace;color:#332E29;text-align:right;">${escapeHtml(params.mecefNim)}</td>
      </tr>`
          : ""
      }`
    : "";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;color:#332E29;">
      À l'attention de${safeClient ? ` <strong>${safeClient}</strong>` : " notre client"},
    </p>
    ${
      safeMessage
        ? `<p style="margin:0 0 18px 0;color:#332E29;white-space:pre-wrap;line-height:22px;">${safeMessage}</p>`
        : `<p style="margin:0 0 18px 0;color:#332E29;line-height:22px;">Veuillez trouver ci-joint le document <strong>${safeRef}</strong> émis par <strong>${safeCompany}</strong> au format PDF.</p>`
    }
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F5F4F2" style="background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;margin-bottom:16px;">
      <tr>
        <td style="padding:10px 12px;font-size:13px;color:#8A857D;">Référence</td>
        <td style="padding:10px 12px;font-size:13px;font-weight:700;font-family:monospace;color:#332E29;text-align:right;">${safeRef}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Montant TTC</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:14px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(formattedTotal)} F CFA</td>
      </tr>
      ${mecefRows}
    </table>
    <p style="margin:0;font-size:13px;color:#8A857D;">
      Pour toute question relative à ce document, répondez directement à cet e-mail.
    </p>`;

  const html = wrapEmailLayout({
    title: `Facture ${params.invoiceRef}`,
    preheader: `${params.companyName} - Document ${params.invoiceRef} (${formattedTotal} F CFA)`,
    bodyHtml,
  });

  const textBody =
    params.customMessage?.trim() ||
    `Veuillez trouver ci-joint le document ${params.invoiceRef} émis par ${params.companyName} (${formattedTotal} F CFA).`;

  const textLines = [
    `À l'attention de${params.clientName ? ` ${params.clientName}` : " notre client"},`,
    "",
    textBody,
    ...(params.mecefCode ? ["", `Code MECeF/DGI : ${params.mecefCode}`] : []),
    ...(params.mecefNim ? [`NIM e-MECeF : ${params.mecefNim}`] : []),
    "",
    "Document PDF en pièce jointe.",
  ];

  return sendTransactionalEmail({
    to: params.to,
    cc: params.cc,
    replyTo: params.replyTo,
    subject,
    html,
    text: textLines.join("\n"),
    attachments: [
      {
        filename: params.pdfFilename,
        content: params.pdfBuffer.toString("base64"),
      },
    ],
  });
}

// =============================================================================
// E-MAILS CONTROLE D'ACCES & FACTURATION API (003-api-billing-access)
// =============================================================================

function formatXofEmail(amount: number): string {
  return (
    new Intl.NumberFormat("fr-FR")
      .format(Math.round(amount))
      .replace(/[\u202F\u00A0\s]/g, " ") + " FCFA"
  );
}

export async function getSuperAdminAlertEmails(): Promise<string[]> {
  const candidates: string[] = [
    ...DEFAULT_ADMIN_TEAM_EMAILS,
    ...parseEmailList(process.env.ADMIN_ALERT_EMAIL),
    ...parseEmailList(process.env.RESEND_FALLBACK_ADMIN_EMAIL),
  ];

  try {
    const admins = await prisma.adminUser.findMany({
      where: { is_active: true, role: "super_admin" },
      select: { email: true },
    });
    for (const admin of admins) {
      const em = admin.email.trim().toLowerCase();
      if (
        em &&
        em !== "superadmin@ceilow.com" &&
        !em.startsWith("immutability_") &&
        em !== "contact@ceilow.com"
      ) {
        candidates.push(admin.email.trim());
      }
    }
  } catch {
    // fallback team list deja charge
  }

  return dedupeEmails(candidates);
}

export async function sendApiAccessRequestAdminEmail(params: {
  companyName: string;
  companyIfu: string;
  requesterName: string;
  requesterEmail: string;
  useCase: string;
  estimatedVolume: number;
  preferredMode: "direct" | "partner";
  preferredFrequency: "monthly" | "yearly";
  notes?: string | null;
}): Promise<SendEmailResult> {
  const recipients = await getSuperAdminAlertEmails();
  const baseUrl = getAppBaseUrl();
  const adminUrl = `${baseUrl}/admin/api`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;color:#332E29;">
      Une entreprise vient de demander l'activation du mode reel (Production) de l'API Ceilow.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F5F4F2" style="background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;margin-bottom:16px;">
      <tr>
        <td style="padding:10px 12px;font-size:13px;color:#8A857D;">Entreprise</td>
        <td style="padding:10px 12px;font-size:13px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(params.companyName)} (${escapeHtml(params.companyIfu)})</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Demandeur</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${escapeHtml(params.requesterName)} (${escapeHtml(params.requesterEmail)})</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Usage / Volume</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${escapeHtml(params.useCase)} / ${params.estimatedVolume} factures/mois</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Formule souhaitee</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${params.preferredMode === "partner" ? "Partenaire (Option A)" : "Direct (Option B)"} / ${params.preferredFrequency === "yearly" ? "Annuel" : "Mensuel"}</td>
      </tr>
    </table>
    ${
      params.notes
        ? `<p style="margin:0 0 12px 0;font-size:13px;color:#332E29;"><strong>Commentaire :</strong> ${escapeHtml(params.notes)}</p>`
        : ""
    }`;

  const html = wrapEmailLayout({
    title: "Nouvelle demande d'acces API Production",
    preheader: `${params.companyName} demande l'activation API Production`,
    bodyHtml,
    ctaLabel: "Examiner dans /admin/api",
    ctaUrl: adminUrl,
  });

  return sendTransactionalEmail({
    to: recipients,
    subject: `[Ceilow Admin] Demande API Production : ${params.companyName}`,
    html,
    text: `Nouvelle demande d'acces API Production pour ${params.companyName} (${params.companyIfu}). Usage: ${params.useCase}, volume estime: ${params.estimatedVolume}/mois. Ouvrir ${adminUrl}`,
  });
}

export async function sendApiAccessDecisionEmail(params: {
  to: string;
  companyName: string;
  decision: "approved" | "rejected" | "revoked";
  reason: string;
  monthlyFeeXof?: number;
  annualFeeXof?: number;
  includedInvoices?: number;
  overageFeeXof?: number;
}): Promise<SendEmailResult> {
  const integrationsUrl = `${getAppBaseUrl()}/parametres?tab=integrations`;
  const titleMap = {
    approved: "Acces API Production autorise",
    rejected: "Demande d'acces API Production refusee",
    revoked: "Acces API Production revoque",
  };

  const summaryBlock =
    params.decision === "approved"
      ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F5F4F2" style="background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;margin:16px 0;">
        <tr>
          <td style="padding:10px 12px;font-size:13px;color:#8A857D;">Forfait mensuel</td>
          <td style="padding:10px 12px;font-size:13px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(formatXofEmail(params.monthlyFeeXof ?? 13000))}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Forfait annuel</td>
          <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(formatXofEmail(params.annualFeeXof ?? 130000))}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Volume inclus</td>
          <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${params.includedInvoices ?? 5000} factures certifiees / mois</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Au-dela (sans coupure)</td>
          <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${escapeHtml(formatXofEmail(params.overageFeeXof ?? 3))} / facture</td>
        </tr>
      </table>`
      : `<p style="margin:12px 0;padding:12px;background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;font-size:13px;color:#332E29;"><strong>Motif :</strong> ${escapeHtml(params.reason)}</p>`;

  const intro =
    params.decision === "approved"
      ? `Bonne nouvelle : l'acces au mode reel (Production) de l'API Ceilow est desormais ouvert pour <strong>${escapeHtml(params.companyName)}</strong>. Vous pouvez creer votre premiere cle de Production et demarrer l'essai gratuit de 7 jours.`
      : params.decision === "rejected"
      ? `Votre demande d'acces au mode reel (Production) pour <strong>${escapeHtml(params.companyName)}</strong> n'a pas pu etre acceptee pour le moment.`
      : `L'acces au mode reel (Production) pour <strong>${escapeHtml(params.companyName)}</strong> a ete revoque. Vos donnees comptables et factures deja certifiees restent intactes.`;

  const html = wrapEmailLayout({
    title: titleMap[params.decision],
    preheader: `${titleMap[params.decision]} - ${params.companyName}`,
    bodyHtml: `<p style="margin:0 0 12px 0;color:#332E29;">${intro}</p>${summaryBlock}`,
    ctaLabel: "Ouvrir Parametres > Integrations",
    ctaUrl: integrationsUrl,
  });

  return sendTransactionalEmail({
    to: params.to,
    subject: `${titleMap[params.decision]} - ${params.companyName}`,
    html,
    text: `${titleMap[params.decision]} pour ${params.companyName}. Motif : ${params.reason}. Rendez-vous sur ${integrationsUrl}`,
  });
}

export async function sendApiPaymentProofAdminEmail(params: {
  companyName: string;
  companyIfu: string;
  profileLabel?: string | null;
  billingFrequency: "monthly" | "yearly";
  expectedAmountXof: number;
  paymentMethod: string;
  transactionRef: string;
}): Promise<SendEmailResult> {
  const recipients = await getSuperAdminAlertEmails();
  const adminUrl = `${getAppBaseUrl()}/admin/api`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;color:#332E29;">
      Une nouvelle preuve de paiement API vient d'etre deposee et attend votre verification.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F5F4F2" style="background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;">
      <tr>
        <td style="padding:10px 12px;font-size:13px;color:#8A857D;">Entreprise</td>
        <td style="padding:10px 12px;font-size:13px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(params.companyName)} (${escapeHtml(params.companyIfu)})</td>
      </tr>
      ${
        params.profileLabel
          ? `<tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Etablissement / Filiale</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${escapeHtml(params.profileLabel)}</td>
      </tr>`
          : ""
      }
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Montant attendu</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(formatXofEmail(params.expectedAmountXof))} (${params.billingFrequency === "yearly" ? "Annuel" : "Mensuel"})</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Canal / Reference</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;font-family:monospace;color:#332E29;text-align:right;">${escapeHtml(params.paymentMethod)} / ${escapeHtml(params.transactionRef)}</td>
      </tr>
    </table>`;

  const html = wrapEmailLayout({
    title: "Nouvelle preuve de paiement API a verifier",
    preheader: `${params.companyName} a soumis une preuve de paiement (${params.transactionRef})`,
    bodyHtml,
    ctaLabel: "Verifier la capture",
    ctaUrl: adminUrl,
  });

  return sendTransactionalEmail({
    to: recipients,
    subject: `[Ceilow Admin] Preuve de paiement API : ${params.companyName}`,
    html,
    text: `Preuve de paiement API soumise par ${params.companyName}${params.profileLabel ? ` (${params.profileLabel})` : ""} (${formatXofEmail(params.expectedAmountXof)}, ref ${params.transactionRef}). Verifier dans ${adminUrl}`,
  });
}

export async function sendApiProfileCreatedAdminEmail(params: {
  ownerCompanyName: string;
  ownerCompanyIfu: string;
  profileName: string;
  branchName?: string | null;
  profileIfu: string;
  billingStatus: string;
  createdByName: string;
  createdByEmail: string;
}): Promise<SendEmailResult> {
  const recipients = await getSuperAdminAlertEmails();
  const adminUrl = `${getAppBaseUrl()}/admin/api`;
  const displayProfile = params.branchName
    ? `${params.profileName} (${params.branchName})`
    : params.profileName;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;color:#332E29;">
      Un partenaire ou client autorise vient d'ajouter un nouvel etablissement ou filiale sur l'API Production.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F5F4F2" style="background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;">
      <tr>
        <td style="padding:10px 12px;font-size:13px;color:#8A857D;">Compte proprietaire</td>
        <td style="padding:10px 12px;font-size:13px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(params.ownerCompanyName)} (${escapeHtml(params.ownerCompanyIfu)})</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Etablissement / Filiale</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(displayProfile)}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">IFU du profil</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;font-family:monospace;color:#332E29;text-align:right;">${escapeHtml(params.profileIfu)}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Statut facturation initial</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${escapeHtml(params.billingStatus)}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Ajoute par</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${escapeHtml(params.createdByName)} (${escapeHtml(params.createdByEmail)})</td>
      </tr>
    </table>`;

  const html = wrapEmailLayout({
    title: "Nouvel etablissement / filiale API ajoute",
    preheader: `${displayProfile} ajoute par ${params.ownerCompanyName}`,
    bodyHtml,
    ctaLabel: "Superviser dans /admin/api",
    ctaUrl: adminUrl,
  });

  return sendTransactionalEmail({
    to: recipients,
    subject: `[Ceilow Admin] Nouvel etablissement / filiale API : ${displayProfile}`,
    html,
    text: `Nouvel etablissement/filiale API "${displayProfile}" (IFU ${params.profileIfu}, statut ${params.billingStatus}) ajoute par ${params.ownerCompanyName}. Consulter ${adminUrl}`,
  });
}

export async function sendApiPaymentDecisionEmail(params: {
  to: string;
  companyName: string;
  decision: "approved" | "rejected";
  reason: string;
  amountXof: number;
  periodEnd?: Date | null;
}): Promise<SendEmailResult> {
  const integrationsUrl = `${getAppBaseUrl()}/parametres?tab=integrations`;
  const title =
    params.decision === "approved"
      ? "Paiement API valide"
      : "Justificatif de paiement API refuse";

  const endStr = params.periodEnd
    ? new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(params.periodEnd)
    : null;

  const bodyHtml =
    params.decision === "approved"
      ? `<p style="margin:0 0 12px 0;color:#332E29;">Votre paiement de <strong>${escapeHtml(formatXofEmail(params.amountXof))}</strong> pour l'API Ceilow de <strong>${escapeHtml(params.companyName)}</strong> a ete valide.${endStr ? ` Votre abonnement est actif jusqu'au <strong>${escapeHtml(endStr)}</strong>.` : ""}</p>`
      : `<p style="margin:0 0 12px 0;color:#332E29;">Votre justificatif de paiement pour <strong>${escapeHtml(params.companyName)}</strong> n'a pas pu etre valide.</p><p style="margin:0;padding:12px;background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;font-size:13px;color:#332E29;"><strong>Motif :</strong> ${escapeHtml(params.reason)}</p>`;

  const html = wrapEmailLayout({
    title,
    preheader: `${title} - ${params.companyName}`,
    bodyHtml,
    ctaLabel: "Voir mon espace API",
    ctaUrl: integrationsUrl,
  });

  return sendTransactionalEmail({
    to: params.to,
    subject: `${title} - ${params.companyName}`,
    html,
    text: `${title} pour ${params.companyName}. ${params.reason}. ${integrationsUrl}`,
  });
}

export async function sendApiTrialReminderEmail(params: {
  to: string;
  companyName: string;
  stage: "trial_j2" | "trial_j1" | "grace" | "suspended";
  deadline?: Date | null;
}): Promise<SendEmailResult> {
  const integrationsUrl = `${getAppBaseUrl()}/parametres?tab=integrations`;
  const deadlineStr = params.deadline
    ? new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(params.deadline)
    : "";

  const copyMap = {
    trial_j2: {
      title: "Fin de votre essai gratuit API dans 2 jours",
      body: `L'essai gratuit de l'API Production pour <strong>${escapeHtml(params.companyName)}</strong> se termine le <strong>${escapeHtml(deadlineStr)}</strong>. Pour eviter toute interruption de votre caisse, deposez votre justificatif de paiement des maintenant.`,
    },
    trial_j1: {
      title: "Dernier jour d'essai gratuit API",
      body: `L'essai gratuit de l'API Production pour <strong>${escapeHtml(params.companyName)}</strong> se termine demain (${escapeHtml(deadlineStr)}). Reglez votre forfait mensuel ou annuel et deposez votre capture pour garder l'API active sans interruption.`,
    },
    grace: {
      title: "Delai de grace de 3 jours active sur votre API",
      body: `La periode API de <strong>${escapeHtml(params.companyName)}</strong> est arrivee a echeance. Votre API continue de fonctionner pendant un delai de grace de 3 jours jusqu'au <strong>${escapeHtml(deadlineStr)}</strong> afin de vous laisser le temps de regler.`,
    },
    suspended: {
      title: "Acces API Production suspendu",
      body: `Le delai de grace est ecoule sans paiement valide pour <strong>${escapeHtml(params.companyName)}</strong>. Les nouvelles certifications via l'API Production sont suspendues, mais vos factures deja certifiees restent accessibles en lecture. Deposez votre preuve de paiement pour reactiver l'API immediatement apres validation.`,
    },
  }[params.stage];

  const html = wrapEmailLayout({
    title: copyMap.title,
    preheader: `${copyMap.title} - ${params.companyName}`,
    bodyHtml: `<p style="margin:0;color:#332E29;">${copyMap.body}</p>`,
    ctaLabel: "Regler et deposer ma preuve",
    ctaUrl: integrationsUrl,
  });

  return sendTransactionalEmail({
    to: params.to,
    subject: `${copyMap.title} - ${params.companyName}`,
    html,
    text: `${copyMap.title} pour ${params.companyName}. Rendez-vous sur ${integrationsUrl}`,
  });
}

export async function sendApiQuotaAlertEmail(params: {
  to: string;
  companyName: string;
  level: 80 | 100;
  certifiedInvoices: number;
  includedQuota: number;
  overageUnitFeeXof: number;
}): Promise<SendEmailResult> {
  const integrationsUrl = `${getAppBaseUrl()}/parametres?tab=integrations`;
  const title =
    params.level === 80
      ? "80 % du volume mensuel API atteint"
      : "Volume mensuel inclus atteint (continuite active)";

  const body =
    params.level === 80
      ? `Votre entreprise <strong>${escapeHtml(params.companyName)}</strong> a certifie <strong>${params.certifiedInvoices}</strong> factures sur les <strong>${params.includedQuota}</strong> incluses ce mois-ci. Au-dela du volume inclus, votre caisse continuera sans coupure au tarif unitaire de ${escapeHtml(formatXofEmail(params.overageUnitFeeXof))} par facture supplementaire.`
      : `Votre entreprise <strong>${escapeHtml(params.companyName)}</strong> a atteint le seuil de <strong>${params.includedQuota}</strong> factures certifiees incluses ce mois-ci (${params.certifiedInvoices} certifiees). <strong>Votre caisse continue de fonctionner sans aucune coupure</strong> : chaque facture supplementaire est simplement comptabilisee a ${escapeHtml(formatXofEmail(params.overageUnitFeeXof))}.`;

  const html = wrapEmailLayout({
    title,
    preheader: `${title} - ${params.companyName}`,
    bodyHtml: `<p style="margin:0;color:#332E29;">${body}</p>`,
    ctaLabel: "Consulter ma consommation API",
    ctaUrl: integrationsUrl,
  });

  return sendTransactionalEmail({
    to: params.to,
    subject: `${title} - ${params.certifiedInvoices}/${params.includedQuota}`,
    html,
    text: `${title} (${params.certifiedInvoices}/${params.includedQuota}). Continuite active sans coupure. ${integrationsUrl}`,
  });
}

// =============================================================================
// E-MAILS ABONNEMENTS SAAS CEILOW (005-onboarding-plan-enforcement)
// =============================================================================

export async function sendSaasTrialReminderEmail(params: {
  to: string;
  companyName: string;
  stage: "trial_j3" | "trial_j1" | "trial_j0_downgraded" | "renewal_j3";
  deadline?: Date | null;
}): Promise<SendEmailResult> {
  const billingUrl = `${getAppBaseUrl()}/parametres?tab=billing`;
  const deadlineStr = params.deadline
    ? new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(params.deadline)
    : "";

  const copyMap = {
    trial_j3: {
      title: "Fin de votre essai gratuit Pro dans 3 jours",
      body: `Votre essai gratuit de 14 jours du Plan Pro pour <strong>${escapeHtml(params.companyName)}</strong> se termine le <strong>${escapeHtml(deadlineStr)}</strong>. Si vous ne passez pas au Plan Pro avant cette date, votre dossier basculera automatiquement sur le Plan Gratuit en conservant 100 % de vos donnees et exports.`,
      cta: "Passer au Plan Pro",
    },
    trial_j1: {
      title: "Dernier jour de votre essai gratuit Pro",
      body: `Votre essai gratuit du Plan Pro pour <strong>${escapeHtml(params.companyName)}</strong> expire demain (${escapeHtml(deadlineStr)}). Reglez votre abonnement (15 000 FCFA/mois ou 150 000 FCFA/an) pour garder l'acces illimite a la facturation DGI, a la paie, a la TVA et a la comptabilite.`,
      cta: "Activer mon Plan Pro",
    },
    trial_j0_downgraded: {
      title: "Passage automatique sur le Plan Gratuit",
      body: `Votre periode d'essai gratuit Pro pour <strong>${escapeHtml(params.companyName)}</strong> est terminee. Votre espace est passe sur le <strong>Plan Gratuit</strong> (10 factures DGI/mois, 1 utilisateur) : toutes vos factures, ecritures et exports restent 100 % accessibles.`,
      cta: "Revenir au Plan Pro",
    },
    renewal_j3: {
      title: "Echeance prochaine de votre abonnement Ceilow",
      body: `La periode active du forfait de <strong>${escapeHtml(params.companyName)}</strong> arrive a echeance le <strong>${escapeHtml(deadlineStr)}</strong>. Pensez a renouveler votre abonnement pour eviter la bascule vers le Plan Gratuit.`,
      cta: "Renouveler mon abonnement",
    },
  }[params.stage];

  const html = wrapEmailLayout({
    title: copyMap.title,
    preheader: `${copyMap.title} - ${params.companyName}`,
    bodyHtml: `<p style="margin:0;color:#332E29;line-height:22px;">${copyMap.body}</p>`,
    ctaLabel: copyMap.cta,
    ctaUrl: billingUrl,
  });

  return sendTransactionalEmail({
    to: params.to,
    subject: `${copyMap.title} - ${params.companyName}`,
    html,
    text: `${copyMap.title} pour ${params.companyName}. Rendez-vous sur ${billingUrl}`,
  });
}

export async function sendSaasPaymentProofAdminAlertEmail(params: {
  companyName: string;
  companyIfu: string;
  submittedByEmail: string;
  targetPlanLabel: string;
  billingFrequency: "monthly" | "yearly";
  amountXof: number;
  paymentMethod: string;
  externalRef: string;
}): Promise<SendEmailResult> {
  const recipients = await getSuperAdminAlertEmails();
  const adminUrl = `${getAppBaseUrl()}/admin/subscriptions`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;color:#332E29;">
      Un client vient de deposer une capture de paiement Mobile Money pour activer ou renouveler son forfait Ceilow.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F5F4F2" style="background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;">
      <tr>
        <td style="padding:10px 12px;font-size:13px;color:#8A857D;">Entreprise</td>
        <td style="padding:10px 12px;font-size:13px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(params.companyName)} (${escapeHtml(params.companyIfu)})</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Formule demandee</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${escapeHtml(params.targetPlanLabel)} (${params.billingFrequency === "yearly" ? "Annuel" : "Mensuel"})</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Montant</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;font-weight:700;color:#332E29;text-align:right;">${escapeHtml(formatXofEmail(params.amountXof))}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Canal / Reference</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;font-family:monospace;color:#332E29;text-align:right;">${escapeHtml(params.paymentMethod)} / ${escapeHtml(params.externalRef)}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#8A857D;">Soumis par</td>
        <td style="padding:8px 12px;border-top:1px solid #D8D5D0;font-size:13px;color:#332E29;text-align:right;">${escapeHtml(params.submittedByEmail)}</td>
      </tr>
    </table>`;

  const html = wrapEmailLayout({
    title: "Justificatif d'abonnement SaaS a verifier",
    preheader: `${params.companyName} a soumis un paiement ${params.targetPlanLabel} (${params.externalRef})`,
    bodyHtml,
    ctaLabel: "Verifier dans /admin/subscriptions",
    ctaUrl: adminUrl,
  });

  return sendTransactionalEmail({
    to: recipients,
    subject: `[Ceilow Admin] Paiement SaaS a verifier : ${params.companyName}`,
    html,
    text: `Justificatif de paiement SaaS soumis par ${params.companyName} (${params.targetPlanLabel}, ${formatXofEmail(params.amountXof)}, ref ${params.externalRef}). Verifier dans ${adminUrl}`,
  });
}

export async function sendSaasPaymentDecisionEmail(params: {
  to: string;
  companyName: string;
  decision: "approved" | "rejected";
  planLabel: string;
  amountXof: number;
  reason?: string | null;
  periodEnd?: Date | null;
}): Promise<SendEmailResult> {
  const billingUrl = `${getAppBaseUrl()}/parametres?tab=billing`;
  const title =
    params.decision === "approved"
      ? `Abonnement ${params.planLabel} active`
      : "Justificatif de paiement non valide";

  const endStr = params.periodEnd
    ? new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(params.periodEnd)
    : null;

  const bodyHtml =
    params.decision === "approved"
      ? `<p style="margin:0 0 12px 0;color:#332E29;line-height:22px;">Votre paiement de <strong>${escapeHtml(formatXofEmail(params.amountXof))}</strong> pour <strong>${escapeHtml(params.companyName)}</strong> a ete valide. Votre forfait <strong>${escapeHtml(params.planLabel)}</strong> est actif${endStr ? ` jusqu'au <strong>${escapeHtml(endStr)}</strong>` : ""}.</p>`
      : `<p style="margin:0 0 12px 0;color:#332E29;line-height:22px;">Votre justificatif de paiement pour <strong>${escapeHtml(params.companyName)}</strong> (${escapeHtml(params.planLabel)}) n'a pas pu etre valide.</p><p style="margin:0;padding:12px;background-color:#F5F4F2;border:1px solid #D8D5D0;border-radius:8px;font-size:13px;color:#332E29;"><strong>Motif :</strong> ${escapeHtml(params.reason || "Reference ou capture non confirmee.")}</p>`;

  const html = wrapEmailLayout({
    title,
    preheader: `${title} - ${params.companyName}`,
    bodyHtml,
    ctaLabel: "Consulter mon abonnement",
    ctaUrl: billingUrl,
  });

  return sendTransactionalEmail({
    to: params.to,
    subject: `${title} - ${params.companyName}`,
    html,
    text: `${title} pour ${params.companyName}. ${params.reason || ""} Rendez-vous sur ${billingUrl}`,
  });
}
