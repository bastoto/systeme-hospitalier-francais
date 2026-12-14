# Système hospitalier français — unified hospital platform (proof of concept)

A sovereign, AI-assisted platform for French hospitals. It takes repetitive administrative work off caregivers (doctors, nurses, medical secretaries, admissions staff) so they can spend their time on patients.

**Live demo:** https://systeme-hospitalier-francais.vercel.app. Tap a demo profile to log in. It is hosted on Vercel (Paris region), designed mobile-first, and installable as an app from the browser menu ("Add to Home Screen").

> **Proof of concept.** All data is fictitious. National services (INSi, SESAM-Vitale, CDRi, MSSanté, DMP, ROR) are **simulated** behind the same contracts as the real services. Nothing here is certified for production use with real patient data.

## Why

The research study in [`reports/`](reports/French%20hospital%20administrative%20automation.md) shows that a French hospital runs 80 to 300 separate applications, so the same identity, insurance and stay data is typed again at the admissions desk, at triage, on the ward and on every printed form. The burden is mainly a data-consolidation problem; AI helps only on top of a single, trustworthy record.

**Strategy:** the platform is built as a complete system of record, designed to replace the patient record (DPI) and admissions software (GAM) over time. Hospitals adopt it module by module, with connectors (HL7 v2, CDA, FHIR) to the legacy systems during migration. See the "Strategy" section of the report.

## What the proof of concept does

| Module | What it removes from staff |
|---|---|
| **One patient identity** (RNIV) | Re-typing identity: read once from the Carte Vitale, an ID check or an AI-assisted extraction from a referral letter. Qualified through INSi, with field-level provenance. Duplicate detection on encrypted data, and a merge worklist for the identity-vigilance cell. |
| **Documents generated from the record** | Re-filling forms. Patient labels, *bulletin de situation*, trusted-person form, discharge letter, transport prescription, sick note / work-accident certificate and rehab (SMR) request are all pre-filled. Reprinting days later costs zero keystrokes. |
| **Rights and billing pre-check agent** | FIDES/ROC rejections weeks later. Missing or expired rights, missing complementary insurance and incomplete contact data are flagged at the desk. |
| **Discharge preparation agent** | Assembling the discharge pack. One discharge plan produces every document, a drafted *lettre de liaison* (Mistral, with cited sources) for the physician to validate, and transport and GP tasks. After validation the letter goes out by MSSanté and to the DMP. |
| **Bed and flow board** | Phone calls and manual rounds to find beds. A live map by unit, with readiness states (discharge planned → left → cleaning → available) and ROR capacity concepts (beds closed for lack of staff are counted separately). Discharge-to-ready turnaround is measured. |
| **Connected-bed fleet** (hardware-ready) | Pairing by 6-digit code, signed device messages, a 3-step bed button and BLE tags for stretchers. The patient record always wins: a conflicting button press opens a task instead of overwriting data. A simulator stands in for the hardware. |
| **Worklists by role** | Hunting for what to do next. Agents create tasks for the right role: triage nurse, physician, secretary, bed manager, admissions, identity-vigilance. |
| **Security and audit** | — Every access is traced in a tamper-evident log, with an integrity check, a "break the glass" view and a security overview. |

Roles with their own workspaces: admissions agent, triage nurse (IOA), ward nurse, physician, medical secretary, bed manager, identity-vigilance cell, medical information physician (DIM), security officer / DPO.

## Run it

Requirements: Node.js 24 or later (uses the built-in `node:sqlite` and native TypeScript type stripping). Nothing else is needed: no database server, no Docker.

```bash
npm install
npm start            # builds the web app, starts http://127.0.0.1:3000
```

Demo accounts (password `demo`) are listed on the login page: `accueil`, `ioa`, `ide.urg`, `ide.med`, `dr.urg`, `dr.med`, `secretariat`, `lits`, `idv`, `dim`, `rssi`.

Other commands:

```bash
npm run dev          # API with auto-restart + Vite hot reload on http://localhost:5173
npm test             # automated tests (encryption, identity, audit, AI safeguards, devices)
npm run check:replication                  # multi-instance replication check with a local Turso stand-in (no account needed)
node scripts/replication-check.mjs --redis # same check with Redis over its REST API
node scripts/replication-check.mjs --tcp   # same check with Redis over its native protocol (REDIS_URL)
npm run typecheck
npm run seed         # reset the demo data
```

### Suggested demo path

1. **`accueil`**: *Patients et admissions → Nouvelle admission*. Read a Carte Vitale or paste a referral letter into *Saisie assistée*. The duplicate warning appears live (try `NGUYEN`, born 25/07/1992). Create the record, then check the ID document and query INSi.
2. **`ioa`**: *Urgences*. Triage the waiting patient without re-entering any identity.
3. **`dr.urg`**: open MARTIN Claire → *Sortie*. Plan the discharge and watch the agents prepare every document. Open the *lettre de liaison*, inspect the cited sources and automatic checks, validate it, and see it sent by MSSanté and to the DMP.
4. **`dr.urg`**: open BENALI Yasmine (chest pain) → *Changer de lit sur le plan*. Switch to the 3rd floor: Cardiology beds are locked for the ED doctor, so *Demander ce lit* reserves the bed and alerts the bed manager. Log in as **`dr.cardio`** or **`lits`** to validate it from the bed plan.
5. **`lits`**: *Lits et flux*. Press a simulated bed button on an occupied bed (conflict task), discharge, then press again (cleaning → available). Pair a new device in *Flotte connectée*. Publish capacity to the ROR.
6. **`idv`**: *Identitovigilance*. Merge the planted duplicate.
7. **`rssi`**: *Sécurité et audit*. Verify the audit chain and see every access, refusal and break-the-glass.

Phase 1 features (from [the department-by-department study](reports/French%20hospital%20issues%20in%20official%20reports.md)):

8. **`dr.urg`**: *Urgences*. Each triaged patient shows a named doctor and nurse, the first-contact deadline and the next re-evaluation. Open BENALI → *Patient vu*, *Réévaluer*; the *Avis* tab sends a written opinion request to Cardiology instead of a phone call.
9. **`dr.cardio`**: *Avis spécialisés*. Answer the request: the answer goes into the record and back to the ED. On ROUSSEAU, the *Sortie prévisionnelle* card asks for the reason the medically fit patient is still in a bed.
10. **`lits`**: *Lits et flux → Demandes et prévisions*. The request queue (orientation chosen from an agreed list, refusals logged with a reason), tomorrow's balance per unit (free beds, expected discharges, planned admissions, BJML), avoidable days by reason, refusal statistics and the automatic ROR feed. Outside the cell's opening hours the receiving unit decides.
11. **`dr.psy`** / **`bureau.psy`**: *Soins sans consentement*. Four measures at different stages: legal deadlines computed from the admission time, signer rules (in-house psychiatrist, distinct authors, certificates over 15 days rejected), isolation timers with renewal, the register and the court file assembled from the signed pieces.

Phase 2 features (capture once, produce many outputs):

12. **`dr.med`**: DUBOIS → *Parcours de sortie*. The ViaTrajectoire request: medical part pre-filled from the record, social part signed by the social worker (**`social`**), at most 5 establishments at once, replies and automatic reminders tracked; confirming one accord sets the discharge date and withdraws the others. The home-discharge checklist (home help, SSIAD, PRADO, equipment) and a one-click HAD pack sent by MSSanté.
13. **`dr.urg`**: MARTIN → *RPU*. Reason, CCMU and diagnosis coded once; dates, arrival mode, exit mode and destination derived from the record; consistency checks; the patient's ED flat fee (FPU). The *Sortie* tab shows the ED discharge pack (letter, prescription, sick note, transport, RPU) and the transport e-prescription. The ED board shows the tension figures, transmitted without a table to fill in.
14. **`secr.chir`** / **`dr.chir`** / **`dr.anest`** / **`cadre.bloc`**: *Bloc opératoire*. Requests with a "waiting for result" state; reprogramming creates a cloned programming that re-orders the material, asks for anaesthesia re-validation, recomputes the anticoagulant instruction and notifies the patient; D-3 / D-1 reminders with acknowledgement; occupancy, late-start, overrun and cancellation indicators from the room timestamps.
15. **`secretariat`**: *Transports*. Prescriptions carry the prescriber's RPPS from their login; orders go to carriers in turn; order, acceptance, promised and actual pick-up are timestamped (bed-hours lost are measured).
16. **`dim`**: *Codage et RPU*. Stays blocked by a missing discharge or operative report, a task to the doctors, coding where every code must cite evidence from the record; RPU validation and the OSCOUR extract.
17. **`qualite`**: *Indicateurs et qualité*. Discharge-letter criteria, flow, ED, theatre, transport, billing and coding indicators computed from the data, with a monthly report signed and sealed by its hash.

Phase 3 features (wider departments and deeper integration):

18. **`dr.urg`** then **`dr.radio`**: BENALI → *Examens*. A structured imaging request (nine clinical situations, Rennes model) with creatinine, allergies, pregnancy and anticoagulant read from the record; the radiologist validates the protocol or proposes an alternative (*Imagerie*), the teleradiology request is generated once from the same object, and the report returns to the record.
19. **`ide.cardio`**: ROUSSEAU → *Examens*. An electronic blood-product order to the EFS, checked against two ABO-RH determinations and an antibody screen under 72 h; reception, bedside control (confirmed by the nurse, never replaced by software), transfusion and traceability are timestamped.
20. **`pharma`** / **`dr.med`**: *Conciliations* → BERNARD → *Médicaments*. DMP, pharmacy record (DP), previous stays and prescription are loaded; the pharmacist confirms the medication history, the doctor classifies each discrepancy; the discharge sheet goes to the community pharmacist by MSSanté.
21. **`cadre.med`**: *Planning*. Four weeks of rosters checked against the public-hospital rules (12 h shift, 12 h daily rest, 36 h weekly rest, 48 h a week); an absence starts the replacement cascade (pool, recall, part-time hours, short contracts, agency) with compliant candidates only; planned versus badged hours; doctors' half-days and additional working time.
22. **`dr.med`**: *RCP cancérologie* → MOULIN. The file is pre-filled from the record and refused while incomplete; one decision produces the RCP report, the PPS and the GP letter, and feeds the regional cancer record (DCC).
23. **`sf`**: *Naissances*. One birth entry produces the child's identity, the delivery certificate, the CS8 birth section, the screening card and the PMSI data, with the 5-day declaration and 48–72 h screening deadlines.
24. **`qualite`** / **`dr.urg`**: an EIGS draft built from the stay's timeline (no identity, no clinical text); part 1 is sent only after the clinician and the quality manager validate, part 2 is tracked over 3 months.
25. **`dr.med`**: any stay → *Dossier clinique*. Voxtral dictation and ambient transcription (patient informed, no objection), audio never stored, draft notes outside the record until their author validates them; without a model, typed text follows the same path.

## Bed placement rights

The rights follow French practice:

- **Own unit:** a unit's staff (nurses, the head nurse, the unit's doctors) place patients in their own unit's beds. The emergency team also runs the short-stay unit (UHCD).
- **Bed manager:** places anywhere, including in another specialty's bed when the patient's own unit is full ("hébergement").
- **Other units:** anyone else requests the bed. The bed is reserved, a task goes to the bed manager, and the bed manager or the receiving unit validates or refuses.

Beds are chosen on the floor plan, with tabs to switch floors (RDC: Urgences and UHCD; 1st: Médecine; 2nd: Chirurgie; 3rd: Cardiologie; 4th: Psychiatrie adulte).

## Mobile first

The interface is designed for phones first, because staff mostly use their phone on the ward, and it also works on desktop.

- **Navigation:** on phones, a bottom tab bar holds each role's four most-used sections, with a "Plus" sheet for the rest. On desktop, a sidebar shows every section.
- **Touch layout:** lists become touch-friendly cards, dialogs open as bottom sheets, and inputs never trigger zoom. Main actions are pinned within thumb reach.
- **Bed board:** on phones it is a tappable grid of beds grouped by room. On desktop it is a floor plan.
- **Installable app (PWA):** the manifest, icons and a minimal service worker let staff add the app to their home screen. The service worker caches static files only and never stores patient data.

## Hosting on serverless platforms (Vercel)

Vercel runs the server as several short-lived instances with no shared disk. If each instance had its own database, sessions and patients would differ between requests: you log in on one instance, and the next request lands on another that has never heard of you.

The platform solves this with a shared, durable write log (`server/src/replication.ts`), stored in **Turso** (libSQL, the hosted SQLite that matches the platform's own database) or, alternatively, in Redis:

1. Each instance keeps a fast local SQLite copy.
2. Each API request takes a short global lock and replays the log entries it has not applied yet.
3. The request runs, and its writes are recorded exactly (SQL plus parameters).
4. The writes are appended to the log before the response is sent.

Every instance therefore converges to the same database, including the tamper-evident audit chain, and the data survives restarts. When the log grows too long, the demo resets automatically. `npm run check:replication` proves it end to end with three local instances and a local server speaking Turso's HTTP protocol.

For real deployments, libSQL can also be self-hosted (`sqld`, open source) on certified health-data (HDS) infrastructure inside the hospital, keeping the same code.

Configuration (environment variables):

| Variable | Purpose |
|---|---|
| `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` (preferred) | Shared Turso / libSQL database. Any variable holding a `libsql://` URL is also detected, with its `…AUTH_TOKEN` under the same prefix. |
| `REDIS_URL`, or `KV_REST_API_URL` + `KV_REST_API_TOKEN` | Alternative: shared Redis. |
| *(none of the above)* | The platform runs on a single local database, which is right for one server. |
| `SHF_KEYRING` | Encryption keyring shared by all instances (JSON). Production would use an HSM / KMS held by the hospital. |

## Sovereign AI: Mistral, hosted in the hospital

Speech uses **Voxtral** through the same kind of OpenAI-compatible endpoint (`/audio/transcriptions`): set `VOXTRAL_BASE_URL` and `VOXTRAL_MODEL` (defaults: the Mistral endpoint and `voxtral-mini`). Without a reachable model, dictation falls back to typed text.

The platform talks to any **OpenAI-compatible endpoint** serving Mistral models inside the hospital network: vLLM, Ollama, llama.cpp, or Mistral's on-premise offer. Configure it with environment variables:

```bash
MISTRAL_BASE_URL=http://127.0.0.1:11434/v1   # default (Ollama)
MISTRAL_MODEL=mistral                        # e.g. a Ministral 3 8B/14B or Mistral Small build
MISTRAL_API_KEY=                             # if your inference server requires one
```

For example with Ollama on a 12 GB GPU: `ollama pull mistral`, then start the platform. Without a reachable model the platform keeps working in a clearly labelled **degraded mode**: extractive summaries and rule-based extraction.

Safeguards, whatever the model:

- Direct identifiers are **pseudonymised before any prompt**, even to the local model.
- Identity, allergies and medications are **never generated**: they come from structured data.
- Outputs are **checked automatically**: every paragraph must cite existing sources, numbers and drug names must be traceable to the record, and an "no allergy" claim that contradicts the record is flagged.
- A professional **validates** every AI-assisted document (HAS A.V.E.C. approach). AI is used for drafting and administrative work only, with no clinical decision support, which keeps the product outside medical-device and high-risk AI Act scope.

Check the licence of the model you deploy (Apache 2.0 for the Mistral 3 family; Mistral Large 4's licence needs a commercial agreement for multi-hospital hosting).

## Security architecture

- **Envelope encryption.** Each record is sealed with its own random AES-256-GCM data key, and data keys are wrapped by a key-encryption key. Associated data binds each ciphertext to its table, row and column. KEK rotation re-wraps keys without re-encrypting data. *PoC: keyring file in `data/keys/`. Production: HSM/KMS held by the hospital.*
- **Search without decryption.** Keyed HMAC blind indexes on name, phonetic key, birth date and INS.
- **Access control.** Role-based permissions plus a care-relationship rule: clinical data is visible only to the care team of the patient's unit, or through a justified, one-hour, audited break-the-glass.
- **Audit.** An HMAC-chained log of every access, refusal and change, with an integrity check in the UI. Any edit or deletion is detected.
- **Sessions.** HttpOnly SameSite=Strict cookies, 15-minute idle timeout, scrypt passwords, login throttling, anti-CSRF header, and strict security headers (CSP, no framing, no referrer). *Production: Pro Santé Connect (e-CPS / CPS) replaces passwords.*
- **Devices.** One-time pairing codes, per-device secrets delivered once, HMAC-SHA256 signed events with timestamp window and nonce replay protection.
- **Production path.** On-premise or HDS-certified hosting, TLS 1.3 with hybrid post-quantum key exchange (X25519MLKEM768) at the reverse proxy, a DPIA before go-live, immutable backups, NIS2 and CaRE alignment, and a PASSI penetration test. The full checklist is in the research report.

## Code map

```
server/src/
  main.ts            HTTP server, security headers, CSRF, sessions
  api.ts             REST API (all routes, permission checks, audit)
  auth.ts            roles, permissions, care-relationship rule, break-the-glass
  audit.ts           HMAC-chained audit log
  crypto/            keyring (KEK, HKDF purpose keys), envelope encryption, blind indexes
  events.ts          workflow engine (agents react to domain events, every run is recorded)
  workflows.ts       the automation agents
  modules/
    identity.ts      golden record, RNIV status, provenance, duplicates, merge
    national.ts      simulated INSi, Carte Vitale, CDRi, MSSanté, DMP, ROR
    coverage.ts      rights and billing pre-check
    encounters.ts    stays, triage, beds, discharge, clinical items
    documents.ts     document templates generated from the record
    ai.ts            Mistral client, pseudonymisation, discharge-letter drafting, output checks
    beds.ts          bed layers, readiness flow, ROR capacity, turnaround
    devices.ts       connected-bed fleet: pairing, signed events
    simulator.ts     device simulator (stands in for hardware)
    edtracking.ts    ED: named doctor and nurse, first-contact and re-evaluation clocks
    opinions.ts      written specialist-opinion requests with deadlines and reminders
    bedrequests.ts   bed requests, orientation list, refusals, cell hours, BJML and forecast
    dischargeforecast.ts  forecast discharge date, medically fit, coded delay reasons
    psy.ts           involuntary psychiatric care: legal deadlines, isolation/restraint, register
    orientation.ts   ViaTrajectoire requests (medical/social parts, cap, replies), home-discharge checklist
    transport.ts     transport e-prescription, neutral carrier allocation, timestamps and metrics
    theatre.ts       theatre programming, hold state, reprogramming by cloning, patient reminders, indicators
    rpu.ts           ED visit summary (RPU), FPU billing, tension declaration, ED discharge pack
    coding.ts        coding readiness, evidence-linked stay record, month-end exhaustiveness
    indicators.ts    indicator factory and signed monthly reports
    time.ts          Paris wall-clock helpers
    imaging.ts       structured imaging requests, radiologist decision, teleradiology, report back to the record
    transfusion.ts   electronic blood-product orders, pre-transfusion checks, timestamped steps
    reconciliation.ts medication reconciliation: sources, BMO, discrepancies, discharge sheet
    roster.ts        roster rules engine, replacement cascade, badge counters, medical time
    rcp.ts           oncology RCP file, completeness, report + PPS + GP letter from one decision
    birth.ts         birth data set and its documents and deadlines
    eigs.ts          serious adverse events: timeline, joint validation, part 1 and part 2
    dictation.ts     Voxtral dictation and ambient transcription, draft notes
  api-phase1.ts      routes for the Phase 1 features, deadline sweeps
  api-phase2.ts      routes for the Phase 2 features
  api-phase3.ts      routes for the Phase 3 features
  seed.ts            fictitious demo data
web/src/             React interface (French), one workspace per role
reports/             research study
research_notes/      detailed research notes behind the report
```

## Status and next steps

- **Done:** research studies; working proof of concept for the five priority use cases, the hardware-ready bed fleet, and Phase 1 of the department plan (ED ownership and clocks, specialist opinions, complete bed requests with forecast and automatic ROR feed, forecast discharge dates with delay reasons, psychiatry legal-deadline engine), and Phase 2 (ViaTrajectoire and home discharge, ED discharge pack, transport e-prescription and ordering, theatre reprogramming by cloning with patient reminders, RPU and billing from one visit, coding readiness, indicator factory). Phase 3 is done too (structured imaging and teleradiology, electronic blood-product orders, medication reconciliation, roster and replacement engine, RCP/PPS single entry, birth data set, EIGS drafting, Voxtral dictation). Deadlines, codes, allocations and safety checks are deterministic rules, never AI; AI only drafts text that a professional validates.
- **Next:**
  - a FHIR R4 API facade over the data model;
  - certified connectors (INSi, SESAM-Vitale/ApCV, CDRi, MSSanté, DMP, ROR);
  - Pro Santé Connect login;
  - HL7 v2 PAM listener for coexistence with an incumbent DPI;
  - a pilot that measures re-asks per patient, duplicates created, same-day discharge letters, billing rejections and bed turnaround.
