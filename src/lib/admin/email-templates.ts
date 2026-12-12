import * as z from "zod";

export interface EmailTemplateDefinition {
  id: string;
  name: string;
  description: string;
  schema: z.ZodObject<any>;
  renderSubject: (variables: Record<string, any>) => string;
  renderText: (variables: Record<string, any>) => string;
  renderHtml: (variables: Record<string, any>) => string;
}

export const EMAIL_TEMPLATES: Record<string, EmailTemplateDefinition> = {
  relance_paiement: {
    id: "relance_paiement",
    name: "Relance de paiement d'abonnement",
    description: "Notification amiable pour échéance d'abonnement impayée avec modalités de régularisation.",
    schema: z.object({
      companyName: z.string().min(1, "Nom de l'entreprise requis."),
      contactName: z.string().min(1, "Nom du contact requis."),
      amountXof: z.number().positive("Montant requis."),
      dueDate: z.string().min(1, "Date d'échéance requise."),
      daysOverdue: z.number().nonnegative(),
    }),
    renderSubject: (vars) => `Ceilow — Rappel de règlement de votre abonnement (${vars.companyName})`,
    renderText: (vars) =>
      `Bonjour ${vars.contactName},\n\nNous vous informons que le renouvellement de votre abonnement Ceilow pour l'entreprise ${
        vars.companyName
      } d'un montant de ${vars.amountXof.toLocaleString("fr-FR")} FCFA est en attente de règlement depuis le ${
        vars.dueDate
      } (retard de ${vars.daysOverdue} jours).\n\nPour assurer la continuité sans interruption de vos télédéclarations e-MECeF et de votre comptabilité, merci de bien vouloir régulariser ce montant par virement ou Mobile Money.\n\nL'équipe Ceilow\nsupport@ceilow.bj`,
    renderHtml: (vars) =>
      `<div style="font-family: sans-serif; font-size: 14px; line-height: 1.6; color: #332E29;">
        <p>Bonjour <strong>${vars.contactName}</strong>,</p>
        <p>Nous vous informons que le renouvellement de votre abonnement Ceilow pour l'entreprise <strong>${
          vars.companyName
        }</strong> d'un montant de <strong>${vars.amountXof.toLocaleString("fr-FR")} FCFA</strong> est en attente de règlement depuis le <strong>${
        vars.dueDate
      }</strong> (retard de ${vars.daysOverdue} jours).</p>
        <p>Pour assurer la continuité sans interruption de vos télédéclarations e-MECeF et de vos opérations comptables, merci de bien vouloir régulariser votre situation par virement bancaire ou Mobile Money.</p>
        <p>Restant à votre entière disposition,<br/><strong>L'équipe Support Ceilow</strong><br/>support@ceilow.bj</p>
      </div>`,
  },

  essai_expirant: {
    id: "essai_expirant",
    name: "Fin prochaine de la période d'essai",
    description: "Information client avant l'expiration des 14 jours d'essai gratuit.",
    schema: z.object({
      companyName: z.string().min(1),
      contactName: z.string().min(1),
      daysRemaining: z.number().positive(),
      expiryDate: z.string().min(1),
    }),
    renderSubject: (vars) => `Ceilow — Votre période d'essai expire dans ${vars.daysRemaining} jours`,
    renderText: (vars) =>
      `Bonjour ${vars.contactName},\n\nVotre période d'essai gratuit Ceilow pour ${vars.companyName} se termine le ${vars.expiryDate}.\n\nPour continuer à profiter de toutes vos fonctionnalités de facturation normalisée et comptabilité SYSCOHADA, choisissez dès maintenant votre plan d'abonnement dans votre espace.\n\nL'équipe Ceilow`,
    renderHtml: (vars) =>
      `<div style="font-family: sans-serif; font-size: 14px; color: #332E29;">
        <p>Bonjour <strong>${vars.contactName}</strong>,</p>
        <p>Votre période d'essai gratuit Ceilow pour <strong>${vars.companyName}</strong> se termine le <strong>${vars.expiryDate}</strong> (${vars.daysRemaining} jours restants).</p>
        <p>Pour continuer à bénéficier de la certification e-MECeF et de vos tableaux de bord sans interruption, sélectionnez votre plan dans votre espace paramètres.</p>
        <p>L'équipe Ceilow</p>
      </div>`,
  },

  conformite_dgi: {
    id: "conformite_dgi",
    name: "Alerte de conformité fiscale DGI / NIM",
    description: "Rappel de configuration du NIM ou régularisation de factures bloquées.",
    schema: z.object({
      companyName: z.string().min(1),
      contactName: z.string().min(1),
      stuckInvoicesCount: z.number().nonnegative(),
      ifu: z.string().optional(),
    }),
    renderSubject: (vars) => `Ceilow — Point sur votre conformité e-MECeF (${vars.companyName})`,
    renderText: (vars) =>
      `Bonjour ${vars.contactName},\n\nNous constatons que ${vars.stuckInvoicesCount} facture(s) de votre entreprise ${vars.companyName} sont actuellement en attente de certification fiscale auprès de la DGI.\n\nNos équipes techniques sont mobilisées pour vous assister dans la normalisation complète de vos documents.\n\nSupport Ceilow`,
    renderHtml: (vars) =>
      `<div style="font-family: sans-serif; font-size: 14px; color: #332E29;">
        <p>Bonjour <strong>${vars.contactName}</strong>,</p>
        <p>Nous constatons que <strong>${vars.stuckInvoicesCount} facture(s)</strong> de votre entreprise <strong>${vars.companyName}</strong> sont en attente de régularisation e-MECeF.</p>
        <p>Notre équipe support reste à votre écoute pour débloquer ces transmissions.</p>
      </div>`,
  },

  expiration_licence: {
    id: "expiration_licence",
    name: "Échéance annuelle de souscription",
    description: "Notification d'échéance annuelle pour les entreprises sous facturation annuelle.",
    schema: z.object({
      companyName: z.string().min(1),
      contactName: z.string().min(1),
      expirationDate: z.string().min(1),
      planName: z.string().min(1),
    }),
    renderSubject: (vars) => `Ceilow — Renouvellement de votre plan ${vars.planName} (${vars.companyName})`,
    renderText: (vars) =>
      `Bonjour ${vars.contactName},\n\nVotre abonnement annuel ${vars.planName} pour ${vars.companyName} arrive à échéance le ${vars.expirationDate}.\n\nMerci de contacter votre gestionnaire de compte ou d'effectuer le renouvellement en ligne.\n\nL'équipe Ceilow`,
    renderHtml: (vars) =>
      `<div style="font-family: sans-serif; font-size: 14px; color: #332E29;">
        <p>Bonjour <strong>${vars.contactName}</strong>,</p>
        <p>Votre abonnement annuel <strong>${vars.planName}</strong> pour <strong>${vars.companyName}</strong> arrive à échéance le <strong>${vars.expirationDate}</strong>.</p>
        <p>L'équipe Ceilow</p>
      </div>`,
  },

  incident_resolu: {
    id: "incident_resolu",
    name: "Résolution d'incident technique ou régulation DGI",
    description: "Information client suite à la résolution d'une indisponibilité ou reprise de service.",
    schema: z.object({
      companyName: z.string().min(1),
      contactName: z.string().min(1),
      incidentSummary: z.string().min(5),
    }),
    renderSubject: (vars) => `Ceilow — Incident technique résolu pour ${vars.companyName}`,
    renderText: (vars) =>
      `Bonjour ${vars.contactName},\n\nNous vous confirmons que l'incident suivant est désormais totalement résolu : ${vars.incidentSummary}.\n\nToutes les opérations sur votre espace ${vars.companyName} sont de nouveau nominales.\n\nL'équipe Support Ceilow`,
    renderHtml: (vars) =>
      `<div style="font-family: sans-serif; font-size: 14px; color: #332E29;">
        <p>Bonjour <strong>${vars.contactName}</strong>,</p>
        <p>Nous vous confirmons la pleine résolution de l'incident : <em>${vars.incidentSummary}</em>.</p>
        <p>Vos services sont 100% opérationnels.</p>
      </div>`,
  },
};
