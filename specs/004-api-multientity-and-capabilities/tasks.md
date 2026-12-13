# Tasks: Gestion multi-IFU, filiales e-MECeF et capacites completes de facturation API

**Input**: Design documents from `/specs/004-api-multientity-and-capabilities/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/api-v1-multientity.md](./contracts/api-v1-multientity.md), [contracts/tenant-and-admin-ui.md](./contracts/tenant-and-admin-ui.md), [quickstart.md](./quickstart.md)

**Organization**: Tasks are grouped by user story (`US1`..`US4`) so each increment can be implemented and validated independently while keeping 100 % additive database compatibility and strict Ceilow Constitution compliance.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`US1`, `US2`, `US3`, `US4`)
- Exact repository file paths are included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Additive Prisma schema extensions, live PostgreSQL DDL migration script, and API/UI Zod validators.

- [x] T001 Add additive enums (`ApiProfileType`, `ApiMecefTokenSource`, `AdminAuditAction` extensions), models (`ApiFiscalProfile`, `ApiInvoicePublicLink`, `ApiProfileMonthlyUsage`), and additive fields on `ApiKey`, `Invoice`, `ApiPaymentProof`, and `Company` in `prisma/schema.prisma`
- [x] T002 Create idempotent additive PostgreSQL DDL script for Coolify live database in `scripts/apply-004-multientity-ddl.ts` and regenerate Prisma Client via `npx prisma generate` (depends on T001)
- [x] T003 [P] Extend API v1 scopes (`company:mecef_write`), error codes (`MECEF_IFU_MISMATCH`, `MECEF_TOKEN_INVALID`, `MECEF_DGI_UNREACHABLE`, `API_PROFILE_REVOKED`, `API_PROFILE_SUSPENDED`, `MISSING_CLIENT_EMAIL`, `PUBLIC_LINK_EXPIRED`), and payload schemas (`operator_name`/`cashier_name`, `branch_name`, `PUT /company/mecef`, `public-link`, `send-email`) in `src/lib/validators/api-v1.ts` and `src/lib/api-v1-response.ts`
- [x] T004 [P] Create Zod schemas for establishments, branches, pre-save e-MECeF token tests, payment proof attachment, API invoice history filters, and Sandbox visual tester in `src/lib/validators/api-profiles.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core auth, DGI e-MECeF resolution, accounting isolation, billing enforcement, and middleware exclusions required by all user stories.

**CRITICAL**: No user story phase should begin until this phase is complete.

- [x] T005 Extend `src/lib/mecef.ts` with `resolveFiscalProfileMecefConfig`, strict DGI `/api/info/status` IFU concordance verification, structured French `remediation_steps` builder, and `operator.name` propagation from `invoice.operator_name` in `buildMecefInvoicePayload` (depends on T002)
- [x] T006 Extend `src/lib/services/api-access.service.ts` with per-profile billing state evaluation (`computeProfileBillingState`, `assertProfileProductionAllowed`, trust-first `payment_review` live allowance, and isolated per-branch revocation check) and add `recordProfileCertifiedInvoice` (`ApiProfileMonthlyUsage` UTC+1 upsert) to `src/lib/services/api-usage.service.ts` (depends on T002)
- [x] T007 Update `src/lib/api-v1-auth.ts` to resolve `fiscalProfileId` on live `ApiKey`, enforce `API_PROFILE_REVOKED` and `API_PROFILE_SUSPENDED` (keeping certified invoice read/PDF access open when suspended), and expose `fiscalProfileId` in `ApiAuthContext` (depends on T003, T006)
- [x] T008 Update `src/lib/services/mecef-state-machine.service.ts` to resolve e-MECeF configuration via `invoice.fiscal_profile_id`, persist `mecef_qr_raw` (real DGI and deterministic Sandbox `SIM1;...`), call `recordProfileCertifiedInvoice` (`src/lib/services/api-usage.service.ts`), and guard `AccountingService.ensureSalesEntryValidatedOnConfirm` behind `if (invoice.is_web_accounting_synced)` (depends on T005, T006)
- [x] T009 Update `src/lib/services/invoice.service.ts` to persist `fiscal_profile_id`, `branch_name`, `operator_name`, `is_web_accounting_synced` (strictly `false` whenever `profile.ifu !== ownerCompany.ifu`), scope `external_ref` storage per profile (`${fiscal_profile_id}:${external_ref}` while serializing raw `external_ref`) to prevent cross-establishment collisions, enforce strict `fiscalProfileId` isolation (`404 RESOURCE_NOT_FOUND` on cross-profile access) across `list`, `getById`, mutations, `listMecefLogs`, `recordPayment`, and `convertQuoteToInvoice`, and enrich `serializeInvoiceV1` with `fiscal_profile_id`, `branch_name`, `operator_name`, `mecef.qr_code_raw`, `mecef.verification_url`, `ticket_58mm_pdf_url`, `qrcode_raw_url`, and profile-first `issuer` (depends on T008)
- [x] T010 [P] Update `src/app/api/invoices/route.ts` so Ceilow web Facturation filters `is_web_accounting_synced: true` by default and never mixes multi-IFU API invoices into the web accounting ledger (depends on T009)
- [x] T011 [P] Update `src/middleware.ts` to whitelist `/public/invoices` and `/api/public/invoices` from NextAuth authentication and maintenance redirects with `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store`

**Checkpoint**: Foundation ready. All user stories (`US1`..`US4`) can now proceed systematically.

---

## Phase 3: User Story 1 - Profil fiscal (IFU et jeton e-MECeF) dedie par etablissement ou filiale (Priority: P1) - MVP

**Goal**: Allow any approved Production API account to create and manage distinct establishments (different IFUs) and branches (same IFU), validate DGI token-IFU concordance with step-by-step remediation, copy the verified Ceilow web token in 1 click when IFU matches, apply trust-first per-profile billing with Super-Admin control, and keep API invoice history strictly isolated from web accounting.

**Independent Test**: Configure two distinct establishments (two IFUs) and a branch under the same IFU in `Parametres > Integrations`, verify that an incompatible DGI token is blocked with `remediation_steps`, emit one invoice per key, verify `/facturation` stays clean for foreign IFUs, and test isolated Super-Admin revocation of one branch without affecting sibling branches.

### Implementation for User Story 1

- [x] T012 [US1] Implement `src/lib/services/api-fiscal-profile.service.ts` covering establishment and branch CRUD, AES-256-GCM encryption keyed by `(profile.id, "api_mecef")`, 1-click web token copy when `profile.ifu === ownerCompany.ifu`, IFU-change verification reset, strict accounting sync guard, DGI test with `remediation_steps`, trust-first `ApiPaymentProof` activation, and `AuditLog` entries (depends on T004, T005, T006)
- [x] T013 [P] [US1] Implement `GET` and `POST` handlers in `src/app/api/settings/api-profiles/route.ts` (depends on T012)
- [x] T014 [P] [US1] Implement `GET`, `PATCH`, and `DELETE` handlers in `src/app/api/settings/api-profiles/[id]/route.ts` (depends on T012)
- [x] T015 [P] [US1] Implement DGI connection and IFU concordance test handler (saved profile or pre-save payload) in `src/app/api/settings/api-profiles/[id]/mecef/test/route.ts` and `src/app/api/settings/api-profiles/mecef-test/route.ts` (depends on T012)
- [x] T016 [P] [US1] Implement explicit 1-click Ceilow web token copy handler in `src/app/api/settings/api-profiles/[id]/mecef/import-web/route.ts` (depends on T012)
- [x] T017 [P] [US1] Implement dedicated API invoice history endpoint filtered by `fiscal_profile_id`, `environment`, and `search` in `src/app/api/settings/api-invoices/route.ts` (depends on T009)
- [x] T018 [US1] Extend `src/app/api/settings/api-keys/route.ts` to bind new `live` keys to `fiscal_profile_id` (allowing zero-cost key rotation/additions on an already open profile and rejecting revoked profiles), and extend `src/app/api/settings/api-payments/route.ts` to attach optional `fiscal_profile_id` onto `ApiPaymentProof` and activate the profile as `payment_review` (depends on T012)
- [x] T019 [P] [US1] Extend `src/app/api/admin/api-billing/route.ts` and `src/app/api/admin/api-billing/payments/[id]/route.ts` to return multi-IFU `profiles` and apply payment approval or rejection directly to the linked `ApiFiscalProfile` (depends on T012)
- [x] T020 [P] [US1] Implement Super-Admin per-profile pricing override and 1-click isolated revoke or reactivate handlers with `AdminAuditLog` in `src/app/api/admin/api-billing/profiles/[id]/route.ts` (depends on T012)
- [x] T021 [US1] Search `21st` MCP catalog for wizard stepper, multi-entity profile card, and collapsible data table patterns prior to UI implementation per Ceilow rules
- [x] T022 [P] [US1] Build 3-step multi-entity wizard (`Identite` -> `Connexion e-MECeF DGI` with 1-click web import / parent inherit / guided error remediation -> `Activation & Preuve / Cle`) reusing `ApiPaymentProofForm.tsx` with `fiscalProfileId` and adapted to Ceilow tokens and mobile-first layout in `src/components/features/api/ApiProfileWizardModal.tsx` (depends on T004, T021)
- [x] T023 [P] [US1] Build establishments and branches manager showing explicit `mecef_token_source` badge, active NIM, billing status, monthly usage, `+ Ajouter filiale`, test DGI, 1-click web import, and renewal modal via `ApiPaymentProofForm.tsx` (`fiscalProfileId`) in `src/components/features/api/ApiProfilesManager.tsx` and `src/components/features/api/ApiPaymentProofForm.tsx` (depends on T018, T021, T022)
- [x] T024 [P] [US1] Build collapsible table and mobile stacked cards view for isolated API invoice history filtered by establishment/branch and environment in `src/components/features/api/ApiInvoicesHistoryPanel.tsx` (depends on T017, T021)
- [x] T025 [US1] Integrate `ApiProfilesManager`, `ApiProfileWizardModal`, `ApiInvoicesHistoryPanel`, and `fiscal_profile_id` selector for Production keys into `src/components/features/api/ApiKeysManager.tsx` and `src/components/features/api/ApiAccessPanel.tsx` (depends on T018, T023, T024)
- [x] T026 [US1] Add Super-Admin « Etablissements & Filiales API » section with pricing edit modal and 1-click isolated revoke/reactivate confirmation modal in `src/app/(admin)/admin/api/page.tsx` (depends on T019, T020)

**Checkpoint**: User Story 1 (MVP) is complete and independently testable across tenant UI, Public API key binding, accounting isolation, and Super-Admin console.

---

## Phase 4: User Story 2 - Previsualisation, impression thermique (80 mm / 58 mm / A4) et QR Code natif depuis toute application connectee (Priority: P1)

**Goal**: Provide full POS/e-commerce document capabilities in Test and Production: exact issuer/branch/operator identity on `80 mm`, `58 mm`, and `A4` PDFs, raw ESC/POS QR string (`qr_code_raw` + `/qrcode?format=raw`), and time-limited revocable public preview/print links (`/public/invoices/[token]`).

**Independent Test**: Certify an invoice tagged with `branch_name` and `operator_name`, retrieve `qr_code_raw` via `/qrcode?format=raw`, open PDFs in `ticket`, `ticket58`, and `a4`, create a temporary public link, open it in an incognito browser, then revoke it and verify HTTP `410` and a neutral expired page.

### Implementation for User Story 2

- [x] T027 [US2] Update `src/lib/services/pdf.service.ts` to accept optional `fiscalProfileId` filter (enforcing strict cross-profile isolation `C1`), load `fiscal_profile` on each invoice, and pass resolved issuer identity (`fiscal_profile` prioritized over `company`), `branch_name`, and `operator_name` to `InvoicePDF`, and wire `ctx.fiscalProfileId` in `src/app/api/v1/invoices/[id]/pdf/route.ts` (depends on T009)
- [x] T028 [US2] Update `src/lib/pdf-templates/InvoicePDF.tsx` across `ticket` (80 mm), `ticket58` (58 mm), and `a4` templates to display the active `fiscal_profile` identity (name, IFU, RCCM, address, phone, logo), `Filiale / Point de vente`, and `Vendeur / Caissier` (depends on T027)
- [x] T029 [P] [US2] Extend `InvoiceService.getQrCodePayload` in `src/lib/services/invoice.service.ts` and `src/app/api/v1/invoices/[id]/qrcode/route.ts` to enforce `ctx.fiscalProfileId`, return `qr_code_raw`, `verification_url`, `branch_name`, `operator_name`, and serve `?format=json|raw|png|svg` (depends on T009)
- [x] T030 [P] [US2] Implement `src/lib/services/api-public-link.service.ts` to generate SHA-256 hashed `clw_pub_...` tokens (default 7 days, configurable `15..43200` minutes), validate and track `view_count`, and revoke links immediately (depends on T002)
- [x] T031 [P] [US2] Implement `POST /api/v1/invoices/[id]/public-link` (enforcing `ctx.fiscalProfileId` isolation) in `src/app/api/v1/invoices/[id]/public-link/route.ts`, `DELETE /api/v1/invoices/[id]/public-link/[linkId]` in `src/app/api/v1/invoices/[id]/public-link/[linkId]/route.ts`, and session-authenticated tenant endpoint in `src/app/api/settings/api-invoices/[id]/public-link/route.ts` (depends on T007, T009, T030)
- [x] T032 [P] [US2] Implement unauthenticated public PDF endpoint (`?format=ticket|ticket58|a4`, `410 PUBLIC_LINK_EXPIRED` when expired or revoked, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex, nofollow`) in `src/app/api/public/invoices/[token]/pdf/route.ts` (depends on T011, T028, T030)
- [x] T033 [US2] Build mobile-first unauthenticated invoice preview and print page (`Ticket 80 mm`, `Ticket 58 mm`, `A4`, e-MECeF verification details, neutral expired/revoked screen without data leakage) in `src/app/public/invoices/[token]/page.tsx` (depends on T011, T030, T032)
- [x] T034 [US2] Add quick « Copier QR brut » and « Generer lien temporaire (7 j) » actions calling `/api/settings/api-invoices/[id]/public-link` in `src/components/features/api/ApiInvoicesHistoryPanel.tsx` (depends on T024, T029, T031)

**Checkpoint**: User Stories 1 and 2 work end-to-end across thermal printers, browser preview links, and PDF downloads.

---

## Phase 5: User Story 3 - Pilotage complet depuis l'application tierce (jeton e-MECeF, envoi e-mail et consommation) (Priority: P2)

**Goal**: Empower third-party ERP/POS applications to configure and verify an establishment's e-MECeF token over API (`PUT /api/v1/company/mecef`), send certified invoice PDFs by email (`POST /api/v1/invoices/[id]/send-email`), pass operator/branch metadata cleanly, and query live monthly/daily usage (`GET /api/v1/usage`).

**Independent Test**: Call `PUT /api/v1/company/mecef` with a `company:mecef_write` key, call `POST /api/v1/invoices/{id}/send-email` (verifying `422 MISSING_CLIENT_EMAIL` when absent and `200` with `AuditLog` when present), and verify `< 1 s` response on `GET /api/v1/usage`.

### Implementation for User Story 3

- [x] T035 [P] [US3] Implement `PUT /api/v1/company/mecef` (scope `company:mecef_write`, encrypted profile token storage, strict IFU concordance validation, safe Sandbox no-op notice) in `src/app/api/v1/company/mecef/route.ts` and enrich `src/app/api/v1/company/mecef/test/route.ts` with `fiscalProfileId` resolution and `remediation_steps` (depends on T005, T007, T012)
- [x] T036 [P] [US3] Extend `sendInvoiceEmail` in `src/lib/email.ts` to support `ticket` / `ticket58` / `a4` attachments and customizable message body, and implement `POST /api/v1/invoices/[id]/send-email` (scope `invoices:write`, strict `ctx.fiscalProfileId` isolation, `422 MISSING_CLIENT_EMAIL` guard, `AuditLog` trace) in `src/app/api/v1/invoices/[id]/send-email/route.ts` (depends on T007, T027)
- [x] T037 [P] [US3] Add fast `getApiUsageSummary` reader combining profile/subscription state, monthly quota/overage from `ApiProfileMonthlyUsage`, and Sandbox daily counter in `src/lib/services/api-usage.service.ts` (depends on T006)
- [x] T038 [US3] Implement `GET /api/v1/usage` in `src/app/api/v1/usage/route.ts` (depends on T007, T037)
- [x] T039 [US3] Update `/api/v1/invoices` (`route.ts`, `[id]/route.ts`, `[id]/validate/route.ts`, `[id]/retry-mecef/route.ts`, `[id]/convert/route.ts`, `[id]/payments/route.ts`, `[id]/mecef-logs/route.ts`) and `src/app/api/v1/company/route.ts` so `ctx.fiscalProfileId` enforces strict cross-profile isolation (`C1`) and `operator_name` (`cashier_name`), `branch_name`, and active `fiscal_profile` metadata flow cleanly (depends on T007, T009)

**Checkpoint**: Third-party integrations are fully autonomous via API v1 for e-MECeF provisioning, emailing, and quota monitoring.

---

## Phase 6: User Story 4 - Verification visuelle instantanee dans l'espace Test (Sandbox) (Priority: P3)

**Goal**: Provide a zero-setup interactive visual test runner inside `Parametres > Integrations` so non-technical owners and beginner developers can generate a simulated invoice and preview `Ticket 80 mm`, `Ticket 58 mm`, `A4`, JSON response, and e-MECeF details in 1 click without external tools.

**Independent Test**: Open `Parametres > Integrations` on a brand-new account without Production approval or DGI token, fill branch and cashier test labels in `SandboxVisualTester`, generate a simulated invoice, and switch between `Ticket 80 mm`, `Ticket 58 mm`, and `A4` previews with `SIMULATION` markings visible.

### Implementation for User Story 4

- [x] T040 [US4] Implement `POST /api/settings/api-sandbox/test-invoice` in `src/app/api/settings/api-sandbox/test-invoice/route.ts` to reuse or provision the isolated Sandbox tenant without Production approval or real DGI token, certify a simulated invoice tagged with `branch_name` and `operator_name`, and return `serializeInvoiceV1` + temporary preview URL (depends on T009, T030)
- [x] T041 [US4] Build mobile-first interactive visual Sandbox runner (inputs for `branch_name`, `operator_name`, item, amount, tax group; 1-click generate button with inline spinner; simplified JSON panel; simulated e-MECeF security card with `qr_code_raw` copy; `Ticket 80 mm` / `Ticket 58 mm` / `A4` preview tabs and Print button) in `src/components/features/api/SandboxVisualTester.tsx` (depends on T021, T040)
- [x] T042 [US4] Mount `SandboxVisualTester` inside the Sandbox area of `src/components/features/api/ApiAccessPanel.tsx` (depends on T025, T041)

**Checkpoint**: All 4 User Stories (`US1`..`US4`) are complete, integrated, and independently verifiable.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: OpenAPI specification updates, beginner-friendly developer documentation, Ceilow Constitution & responsive audit, live DDL rollout, build verification, and project memory tracking.

- [x] T043 [P] Update OpenAPI 3.1 schema in `src/app/api/v1/openapi.json/route.ts` covering `PUT /company/mecef`, `GET /usage`, `POST` & `DELETE /invoices/{id}/public-link`, `POST /invoices/{id}/send-email`, `?format=raw|png|svg` on `/qrcode`, `?format=ticket58` on `/pdf`, `operator_name`/`branch_name` fields, and `qr_code_raw`/`verification_url`
- [x] T044 [P] Update beginner-friendly documentation in `src/app/developers/page.tsx` with clear French step-by-step guides for multi-IFU/branches, ESC/POS `qr_code_raw`, temporary public links, email sending via API, and `/api/v1/usage` (zero emojis, zero em-dashes)
- [x] T045 Audit all created and modified UI components (`ApiProfilesManager.tsx`, `ApiProfileWizardModal.tsx`, `ApiInvoicesHistoryPanel.tsx`, `SandboxVisualTester.tsx`, `src/app/public/invoices/[token]/page.tsx`, `src/app/(admin)/admin/api/page.tsx`) for strict Ceilow rules (tokens only, zero hex, zero emoji, zero `backdrop-blur`, mobile 375px / tablet / desktop responsiveness, toast + loaders) and pass `npx tsc --noEmit` and `pnpm build` (depends on T026, T034, T039, T042, T043, T044)
- [x] T046 Execute `scripts/apply-004-multientity-ddl.ts` against Coolify PostgreSQL, verify all 4 end-to-end scenarios in `specs/004-api-multientity-and-capabilities/quickstart.md`, and update `PROJECT_MEMORY.md` (depends on T045)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup, `T001`..`T004`)**: No dependencies. Can start immediately; `T003` and `T004` run in parallel with `T001`/`T002`.
- **Phase 2 (Foundational, `T005`..`T011`)**: Depends on Phase 1 completion (`T002` Prisma Client generated). Blocks all User Story phases (`US1`..`US4`).
- **Phase 3 (`US1`, P1 MVP, `T012`..`T026`)**: Depends on Phase 2 (`T005`..`T010`). Should complete first as the core MVP and data provider for multi-entity invoices/PDFs.
- **Phase 4 (`US2`, P1, `T027`..`T034`)**: Depends on Phase 2 (`T009`, `T011`) and `T024` (for history quick-actions `T034`); backend PDF/QR/Public-Link tasks (`T027`..`T033`) can run right after Phase 2.
- **Phase 5 (`US3`, P2, `T035`..`T039`)**: Depends on Phase 2 (`T005`..`T009`) and `T012` (`api-fiscal-profile.service.ts`). Can run in parallel with Phase 4 UI tasks.
- **Phase 6 (`US4`, P3, `T040`..`T042`)**: Depends on `T009`, `T021`, `T025`, and `T030` (preview URL support).
- **Phase 7 (Polish, `T043`..`T046`)**: `T043` and `T044` can run in parallel as soon as `US1`..`US3` contracts are stable; `T045` and `T046` close the delivery after all stories.

### Parallel Execution Examples per Story

**User Story 1 (after `T012` & `T021`)**:
- Backend route batch in parallel: `T013`, `T014`, `T015`, `T016`, `T017`, `T019`, `T020`.
- Frontend UI batch in parallel after `T021`: `T022`, `T023`, `T024`.

**User Story 2 (after `T009` & `T011`)**:
- Backend & public stream batch in parallel: `T029`, `T030`, `T031`, `T032` (with `T027` -> `T028` running concurrently on PDF templates).

**User Story 3 (after `T012` & `T027`)**:
- API v1 endpoints batch in parallel: `T035`, `T036`, `T037`.

---

## Implementation Strategy

### MVP First (`Phase 1` -> `Phase 2` -> `Phase 3: US1`)

1. Complete additive schema & validators (`T001`..`T004`).
2. Complete Foundational auth, DGI IFU validation, accounting isolation, and usage core (`T005`..`T011`).
3. Deliver `US1` (`T012`..`T026`): an integrator or merchant can add multiple establishments and branches, validate their DGI token with IFU check, submit proof after trial, isolate third-party IFUs from Ceilow accounting, and be governed by Super-Admin in `/admin/api`.
4. **Validate US1 independently** via Scenario 1 and Scenario 4 of `quickstart.md`.

### Incremental Delivery (`US2` -> `US3` -> `US4` -> `Polish`)

1. Add `US2` (`T027`..`T034`): thermal `58 mm`/`80 mm`/`A4` with branch/cashier labels, `qr_code_raw`, and revocable temporary public links.
2. Add `US3` (`T035`..`T039`): autonomous ERP endpoints (`PUT /company/mecef`, `POST /send-email`, `GET /usage`).
3. Add `US4` (`T040`..`T042`): interactive beginner Sandbox visual runner.
4. Close with OpenAPI 3.1, `/developers` documentation, Constitution audit, live DDL rollout, `npx tsc --noEmit`, and `pnpm build` (`T043`..`T046`).
