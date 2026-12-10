# Contrat des Notifications Sortantes : Webhooks Ceilow (`v1`)

**Branche** : `002-public-api-v1` | **Date** : 2026-12-10 | **Spec** : [spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md)

---

## 1. Événements Pris en Charge


| Événement                  | Déclencheur (Outbox dans `prisma.$transaction`)                                                | Environnements |
| ------------------------------ | ------------------------------------------------------------------------------------------------- | ---------------- |
| `invoice.normalized`         | Passage de la facture ou de l'avoir à `mecef_state = "confirmed"` (et archivage PDF effectué) | `test`, `live` |
| `invoice.mecef_failed`       | Passage définitif à `mecef_state = "failed"` (rejet DGI ou expiration réconciliation)        | `test`, `live` |
| `invoice.paid`               | Enregistrement d'un règlement partiel ou total sur une facture                                 | `test`, `live` |
| `invoice.converted`          | Conversion d'une proforma (`quote`) en facture définitive (`invoice`)                          | `test`, `live` |
| `accounting_entry.validated` | Validation d'une écriture comptable (`status = "validated"`)                                   | `test`, `live` |
| `webhook.ping`               | Envoi manuel de test depuis l'API ou `Paramètres > Intégrations`                              | `test`, `live` |

---

## 2. Format des Requêtes Émises

### 2.1 En-têtes HTTP

- `Content-Type: application/json; charset=utf-8`
- `User-Agent: Ceilow-Webhooks/1.0`
- `X-Ceilow-Event: <nom_evenement>`
- `X-Ceilow-Delivery-Id: <webhook_delivery_id>`
- `X-Ceilow-Environment: test | live`
- `X-Ceilow-Signature: t=<unix_ts_secondes>,v1=<hmac_sha256_hex>`

### 2.2 Structure du Payload JSON

```json
{
  "id": "whdel_01J...",
  "event": "invoice.normalized",
  "environment": "live",
  "company_id": "cmp_...",
  "created_at": "2026-12-10T18:45:00.000Z",
  "data": {
    "invoice_id": "inv_...",
    "reference": "FAC-2026-00042",
    "external_ref": "KILI-POS-991",
    "type": "invoice",
    "currency": "XOF",
    "total_ttc": 12500,
    "mecef": {
      "state": "confirmed",
      "dgi_code": "XXXX-YYYY-...",
      "nim": "EP0100...",
      "counters": "42/42 FV",
      "is_sandbox": false
    }
  }
}
```

---

## 3. Signature Cryptographique et Vérification Côté Client

- **Calcul Ceilow** : `v1 = HMAC_SHA256(secret_brut, "${t}.${raw_body_utf8}")` avec `secret_brut` déchiffré depuis `WebhookEndpoint.secret_encrypted` (AAD = `company_id`).
- **Vérification recommandée côté destinataire** :
  1. Extraire `t` et `v1` de `X-Ceilow-Signature`.
  2. Rejeter si `|now_unix - Number(t)| > 300` (fenêtre anti-rejeu de 5 minutes).
  3. Recalculer le HMAC-SHA256 sur `"${t}.${rawBody}"` et comparer en temps constant (`crypto.timingSafeEqual`).
  4. Répondre en `2xx` dans un délai inférieur à 5 secondes avant tout traitement lourd asynchrone.

---

## 4. Politique de Réessais (Worker Cron 1 Minute)

En cas d'erreur réseau, timeout (5 secondes) ou statut HTTP hors `200..299` :


| Tentative  | Délai avant prochain essai (`next_retry_at`) | Statut résultant                                   |
| ------------ | ----------------------------------------------- | ----------------------------------------------------- |
| 1er échec | + 1 minute                                    | `pending`                                           |
| 2e échec  | + 5 minutes                                   | `pending`                                           |
| 3e échec  | + 30 minutes                                  | `pending`                                           |
| 4e échec  | + 2 heures                                    | `pending`                                           |
| 5e échec  | + 12 heures                                   | `pending`                                           |
| 6e échec  | Aucun                                         | `dead_letter` (relançable manuellement via UI/API) |

---

## 5. Règles de Sécurité Anti-SSRF (Création ET Livraison)

1. **Schéma strict** : Seul `https://` est accepté en production (`http://` refusé ; dérogation `http://` limitée au mode développement local explicite).
2. **Résolution DNS préalable** : Avant la sauvegarde de l'endpoint et avant chaque tentative HTTP, exécuter `dns.lookup(hostname, { all: true })`.
3. **Plages IP bloquées systématiquement** :
   - Loopback (`127.0.0.0/8`, `::1`, `0.0.0.0/8`)
   - Réseaux privés (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`)
   - Link-local et métadonnées cloud (`169.254.0.0/16`, `fe80::/10`)
   - Multicast / adresses réservées (`224.0.0.0/4`, `::`)
4. **Anti DNS-Rebinding & Zéro Redirection** : La connexion HTTP sortante doit cibler directement l'IP validée avec `redirect: "error"` (toute réponse `3xx` est rejetée comme échec) et timeout strict de **5 secondes**.
