# Capture once, route automatically: fixing French hospital paperwork

**Bottom line.** Official French reports from 2017 to December 2026 tell the same story in every department. Hospitals do not suffer mainly from "too many administrators": administrative staff are only **10 % of public-hospital staff** ([Sénat r21-587, 2022](https://www.senat.fr/rap/r21-587-1/r21-587-1_mono.html)), and medical secretaries are about 3 % ([Cour des comptes, RALFSS 2025](https://www.vie-publique.fr/files/rapport/pdf/298726.pdf)). They suffer from **administrative work done by clinicians, on phones, faxes, paper and disconnected software**, with the same facts re-keyed at each hand-off. The pattern repeats everywhere:

- identity and rights are captured badly at the front door;
- beds are searched for by phone;
- letters wait months in a validation queue;
- deadlines (involuntary psychiatric care, theatre reprogramming, discharge letters) have no owner and no alarm;
- regulators receive tables that are filled in by hand.

The Cour des comptes says that **nurses and care assistants spend "plus de 50 %" of their time on "actions afférentes aux soins"** (handovers, administrative and logistics tasks), **57 % in a 2021 CHU de Bordeaux measurement** ([Cour des comptes, RALFSS 2024](https://web.archive.org/web/20240814111925/https://www.ccomptes.fr/sites/default/files/2024-05/20240529-Ralfss-2024-Reduction-nombre-lits-hopital.pdf)). Almost every other figure on time is a testimony or a declaration. This lack of measurement is itself a finding: the July 2026 IGAS-IGF mission writes that doctors' working time "n'est aujourd'hui ni connu ni suivi" ([IGAS-IGF 2026](https://www.igas.gouv.fr/sites/igas/files/2026-08/Rapport%20IGAS-IGF%20Temps%20de%20travail%20des%20m%C3%A9decins%20-%20introduction%20et%20propositions%20%282026%29.pdf)).

The audit bodies' own remedies point the way: enter data once and reuse it, feed directories automatically, compute indicators from existing data, and give each waiting state an owner. These are platform features, not new staff. The proof-of-concept platform already covers the strongest-evidenced front-door and discharge steps. The next priorities are:

1. a tracked bed-request object and automatic ROR/BJML feeds;
2. a discharge-letter queue that removes the 2–3-month validation wait;
3. legal-deadline engines (involuntary psychiatric care, theatre reprogramming);
4. automatic regulatory returns;
5. built-in time measurement, because pilots must create the evidence that the reports lack.

**How to read this report.**
- Figures keep the evidence tag of the research notes:
  - *(read)*: the primary text was read;
  - *[secondary]*: press or search extract;
  - *[unverified]*;
  - *[vendor]*;
  - *[pre-2019]*.
- Process steps marked **(R)** are reconstructions by the researchers from cited facts. They are not a named hospital's written procedure.
- French institutional terms are glossed the first time they appear.

---

## 1. Executive summary: seven root causes behind hundreds of documented failures

**1. Fragmentation forces re-entry.**
- French hospitals run between ~80 and ~300 applications each:
  - 518 at the Hospices civils de Lyon (HCL) ([Cour des comptes 2016](https://www.ccomptes.fr/sites/default/files/EzPublish/20160920-rapport-securite-sociale-2016-modernisation-systemes-information-hospitaliers.pdf));
  - **383 at CHU Grenoble-Alpes, 35 of them without an assigned owner** (*read*, [CRC Auvergne-Rhône-Alpes 2025](https://www.ccomptes.fr/sites/default/files/2025-03/ARA202486.pdf));
  - **18 different products in the 34 responding EDs of Hauts-de-France** ([Cour des comptes, urgences 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf)).
- The Cour des comptes says a patient's administrative pathway can cross "une dizaine d'espaces" and "autant d'applicatifs différents" ([RALFSS 2025](https://www.vie-publique.fr/files/rapport/pdf/298726.pdf)).
- The HAS-CNIL guide of November 2026 names the consequence: risk "en raison de la double saisie ou d'erreurs de transcription" ([HAS-CNIL 2026](https://www.cnil.fr/sites/default/files/2026-11/guide_ia_en_contexte_de_soin.pdf)).

**2. Phone, fax and paper still carry the critical hand-offs.**
- Specialist opinions in the ED are requested by phone in **87.1 %** of cases. Only **52.5 %** are then written in the record by the specialist (*read*, GHICL Lille thesis 2020, [UAVISPEC](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2020/2020LILUM323.pdf)).
- In-utero transfer requests in Centre-Val de Loire are still sent "par fax" ([ARS CVL](https://www.centre-val-de-loire.ars.sante.fr/media/23145/download)).
- Externs still "faxer des documents dans les différents services" ([Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-1_mono.html)).
- Covid ICU transfers travelled "avec leur dossier papier" ([Cour des comptes, soins critiques 2021](https://www.senat.fr/rap/r20-841/r20-8411.pdf)).

**3. Bed search is the single most-cited repetitive task.**
- 34 % of 6,393 hospital managers and doctors named it a daily irritant, including **51 % of directors of nursing** ([Claris mission 2020](https://www.vie-publique.fr/files/rapport/pdf/274692.pdf)).
- When the ED must phone several wards (23 % of admissions), **one patient in ten waits more than 15 h** for a bed ([DREES ER 1373, 2026](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2026-06/ER1373_Urgences_Dur%C3%A9es_%C3%A9tapes.pdf)).
- 48 % of hospitals do not update bed availability continuously, and **48 % of doctors do not use the bed tool** where it exists ([Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf)).

**4. Billing data are captured badly at the front door and repaired by hand.**
- At CHI Villeneuve-Saint-Georges, the rejection rate was above 10 % every year from 2017 to 2020. **The ED alone generates 80 % of unpaid receivables**, and 6,000 letters a year are undeliverable (*read*, [CRC Île-de-France 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf)).
- Checking rights online (CDRi) cuts rejections from **3.59 % to 1.29 %** ([IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf)).

**5. Manual reporting.**
- Public hospitals receive **"plus de 200 demandes de reporting ou de consignes" in 220 working days**. This is a directors' union estimate, not an audited count ([Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-121.html)).
- More than **350 quality indicators** exist ([Cour des comptes, qualité 2026](https://www.vie-publique.fr/files/rapport/pdf/303029.pdf)).
- The national directory of care supply (ROR) is judged "pas fiable" because it relies on manual entry ([RALFSS 2026](https://www.vie-publique.fr/files/rapport/pdf/303409.pdf)). CHU d'Angers seconded **three full-time nurses** just to feed it during Covid ([Cour des comptes 2021](https://www.senat.fr/rap/r20-841/r20-8411.pdf)).

**6. Missing ownership and alarms.**
- At CH Hyères (death of 1 October 2023), "aucun professionnel de santé n'est identifié comme responsable de ce patient pendant la phase d'attente". The software required a "voluntary click" to take responsibility (*read*, [IGAS 2024-024R](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf)).
- Reprogrammed operations lose their material orders and anticoagulant instructions. **215 such events were analysed, 198 avoidable** ([HAS 2025](https://has-sante.fr/upload/docs/application/pdf/2025-01/ssp_reprogrammation_bloc_operatoire.pdf)).

**7. Clinical documentation queues.**
- Only half of discharge letters are sent on the day of discharge ([Cour des comptes 2026](https://www.vie-publique.fr/files/rapport/pdf/303029.pdf)). The national quality score is **66/100**, and only **51 % of establishments** reach a satisfactory level ([HAS IQSS 2025](https://has-sante.fr/upload/docs/application/pdf/2026-01/dir1/iqss_2025_rapport_resultats_mco.pdf)).
- At Colmar, doctors validated typed letters "rarement en moins de deux à trois mois" ([Le Monde Informatique 2024](https://www.lemondeinformatique.fr/actualites/lire-de-la-reconnaissance-vocale-dopee-a-l-ia-aux-hopitaux-civils-de-colmar-93330.html), press).

**The strongest figures, and how to weigh them.** The Cour's "more than 50 %" of nurse time on non-direct-care tasks is the only quantified, officially endorsed time share. The "two thirds of my time looking for beds" figure is **one physician's testimony** (SFMU president, footnote 167, [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf)). The interns' "two thirds administrative / one third care" ratio is **an opinion reported by some university professors** ([AN n° 3294, 2026](https://www.assemblee-nationale.fr/dyn/docs/RINFANR5L17B3294.raw)). Neither should be presented as a measurement.

---

## 2. Department by department: real processes and where they break

### 2.1 Urgences (emergency department, incl. UHCD short-stay unit and SAMU link)

Volume: **20.9 M ED visits in 2022** in 694 structures. Samu-Centre 15 (the emergency call and dispatch centre) answered 29.7 M calls ([Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf)). The DREES one-day survey (13 June 2023, 55,800 patients) gives step durations ([ER 1373](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2026-06/ER1373_Urgences_Dur%C3%A9es_%C3%A9tapes.pdf)).

**(a) Process.**
1. **Pre-hospital.** The Centre 15 opens a regulation file. The pompiers (fire-brigade rescue crews) or SMUR (mobile ICU team) fill a paper or tablet *fiche bilan* (assessment sheet).
2. **Administrative registration.** The clerk creates the identity, reads the Carte Vitale (health-insurance card) and creates the visit. Until this is done, the patient is not visible on the clinical board.
3. **Triage by the IOA** (*infirmier organisateur de l'accueil*, triage nurse). The IOA records the reason, vital signs, pain score, triage level (FRENCH/CIMU scales) and placement, and may start protocol orders.
4. **Waiting** in the waiting room, on a stretcher or in a corridor slot.
5. **Medical care in the box (R).** The doctor takes ownership, examines, types the note and orders tests. Specialist opinions are requested by phone. Results are checked in a separate server.
6. **Decision**: discharge, UHCD, admission or transfer.
7. **Bed search (R).** Phone calls to wards, the bed manager or the night administrator, then a nursing handover by phone, then a porter request.
8. **Discharge bundle (R)**: letter to the GP, prescriptions, certificates, transport prescription. Then RPU coding (*résumé de passage aux urgences*, the mandatory ED activity record) and billing on a separate circuit.
9. **Daily reporting (R)**: tension declaration, ROR updates and stretcher counts.

**(b) Documented problems, pinned to steps.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 1–3 | Pre-hospital information lost across three records | At Hyères, 7 pre-hospital symptoms were reduced to 2 in the triage note. An abnormal vital sign on the pompiers' sheet was never re-measured. The SAMU file was linked to the visit only 40 min later (*read*, 2023) | [IGAS Hyères 2024](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf) |
| 1 | Regulation, SMUR and RPU records "anciens et disparates, aux faibles capacités d'interfaçage" | Cour recommendation 9: interface the RPU with the SMUR, SAS/Centre 15 and PMSI | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf) |
| 2 | Counter queue makes patients invisible to clinicians | Hyères: a wait of more than 30 min at the desk because of a "panne de lecteur de carte Vitale". CHU Lille paediatric ED: the label appears only after administrative entry (*read*, 2022) | [IGAS Hyères](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf); [Lille thesis 2022](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2022/2022ULILM031.pdf) |
| 2 | Untrained ED desk agents create billing errors | Villeneuve-Saint-Georges: 6 day and 3 night agents "n'ont pas été formés à la facturation". The ED generates 80 % of unpaid receivables (*read*, 2024) | [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf) |
| 1–2 | Ambulances held at the door | SDIS 33 filed many reports with the ARS (regional health agency) of waits of "plusieurs heures" | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf) |
| 3 | Triage delays at peaks | Median 8 min to triage. 11 % wait more than 30 min, rising to 15 % for arrivals between 19:00 and 21:00 (2023) | [DREES ER 1373](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2026-06/ER1373_Urgences_Dur%C3%A9es_%C3%A9tapes.pdf) |
| 3 | Triage scale locked in vendor software | Hyères runs "TRIAGE PACA". The vendor had not implemented FRENCH, and the severity code was entered 71 min late by another nurse (*read*) | [IGAS Hyères](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf) |
| 4 | No owner and no re-evaluation alarm during the wait | Hyères: first nurse ownership 2 h after triage, first doctor at 4 h. Red alerts "triggered nothing". HAS counted 13 waiting-room deaths among 195 ED serious adverse events (2022–23) | [IGAS Hyères](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf); [HAS EIGS urgences 2024](https://www.has-sante.fr/upload/docs/application/pdf/2024-05/spa_302_rapport_analyse_eigs_urgences_vd.pdf) |
| 5 | Specialist opinions handled as an untracked phone queue | 87.1 % requested by phone. 0.8 reminder calls on average. 1 h 18 mean to obtain. Results shared by WhatsApp/SMS in 9.2 %. Only 52.5 % written by the specialist (*read*, GHICL 2020) | [UAVISPEC thesis](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2020/2020LILUM323.pdf) |
| 5 | Record does not match reality | Oral orders entered later. An antibiotic given at 21:37 was prescribed at 22:55. Shared login sessions. An ECG done by an ambulance driver with no login was re-prescribed (*read*) | [IGAS Hyères](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf) |
| 5 | Tests delayed by logistics and separate applications | A biology-only visit lasts 3 h 20 median. At Hyères a blood sample missed the courier and took about 3 h from needle to result, and staff "n'avaient aucun moyen de savoir" whether the courier had passed. At Vichy, imaging waits reach 6 h, with ~70 % of MRI slots pre-empted by private activity | [DREES ER 1372](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2026-06/ER1372_Urgences_Dur%C3%A9e_passage.pdf); [IGAS Hyères](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf); [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf) |
| 7 | Bed search with a long tail | 23 % of admissions need several wards phoned, and 1 in 10 of these waits more than 15 h. For patients aged 75+, 1 in 10 waits more than 11 h 25. Searches started between 8:00 and 12:00 take a median of more than 55 min | [DREES ER 1373](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2026-06/ER1373_Urgences_Dur%C3%A9es_%C3%A9tapes.pdf) |
| 7 | Bed tools exist but are not fed | 30 % of bed managers do not know the next day's scheduled admissions. 69 % of bed cells are closed at weekends. 68 % of hospitals do not use the BJML (daily minimum bed need), whose accuracy depends on the poorly filled RPU exit-mode field. In the GHT 44 hospital group, 31 % of bed tracking is done in Excel | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf) |
| 7 | Night on a stretcher | 45,265 stretcher-night declarations (Dec 2021–Mar 2024). In-hospital mortality for patients aged 75+ is 15.7 % vs 11.1 % | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf); [AP-HP No Bed Night](https://www.aphp.fr/actualites/nuit-passee-aux-urgences-une-etude-sur-les-risques-pour-les-patients-ages) |
| 6 | UHCD overflow | Median UHCD stay 11 h 55. A quarter of UHCD patients have no UHCD bed: 970 patients on the survey day | [DREES ER 1372](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2026-06/ER1372_Urgences_Dur%C3%A9e_passage.pdf); [DREES ER 1334](https://drees.solidarites-sante.gouv.fr/sites/default/files/2025-03/ER%201334%20Urgences_EMB.pdf) |
| 8 | Two parallel codings of one visit | "le RPU lui-même n'est pas connecté au PMSI". Only 57 % of RPUs have a usable reason-for-visit. CCMU severity and billing data are inconsistent | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf) |
| 8 | Discharge letters incomplete; GPs dissatisfied | Arras: 38.2 % of GPs dissatisfied (2024). Saint-Vincent-de-Paul (2017, *pre-2019*): only 11 % of letters reproduce all record items | [Arras thesis 2026](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2026/2026ULILM019.pdf); [Durak 2018](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2018/2018LILUM211.pdf) |
| 8 | Return transport blocks boxes | Le Puy-en-Velay: 80 patients without transport in 10 weeks. 55 of them occupied beds or boxes without justification | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf) |
| 8 (psychiatry) | Illegal holds in the ED | The CGLPL (independent prisons-and-detention inspectorate) found holds of up to 7 days. The initial certificate is re-issued daily, so the legal clock never starts. In Île-de-France, the average wait from call to departure rose from 29.45 h to 39.45 h (H1 2026) *[secondary]* | [Caducee.net 2026](https://www.caducee.net/actualite-medicale/16964/urgences-psychiatriques-le-cglpl-denonce-des-retentions-arbitraires-et-une-procedure-de-certification-illegale.html) |
| 8 (death) | At least five separate declarations re-key the same facts (R) | Hyères: the serious adverse event (EIGS) was not declared until the ARS asked, 2.5 months later. Staff not involved in care accessed the record many times | [IGAS Hyères](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf) |
| 9 | Declarative tension reporting | Hyères: the bed manager fills tables 4 times a day on weekdays. The tension plan needed a chain of five phone steps from 15:29 to 18:30 | [IGAS Hyères](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf) |

**What works.** The hospitals that perform best removed the medical negotiation over beds. At **CHU Poitiers**, "l'urgentiste détermine le service de destination au travers d'un thésaurus" and the cell finds the bed. **CHU Nancy** runs a 36-FTE ordonnancement (bed-scheduling) cell ([Mission aval des urgences, May 2026](https://www.vie-publique.fr/files/rapport/pdf/304248.pdf)). Poitiers's gains shrank when half of its downstream beds closed for lack of staff ([Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf)).

**(c) Who carries the burden.**
- Emergency physicians: bed search, phone opinions, discharge paperwork.
- IOA nurses.
- Admission clerks.
- Bed managers.
- The night administrator and the cadre de garde (on-call nurse manager).
- SAMU regulation assistants.

**(d) Evidence gaps.**
- No post-2019 French count of phone calls or physician minutes per bed search.
- No measured "result available → result seen" delay.
- Interruption rates (16 per hour) are *unverified* press figures.
- No data on certificate workload (sick leave, assault ITT, police requisitions).

### 2.2 Inpatient wards and discharge (médecine, gériatrie, SMR, HAD, service social)

**(a) Process.**

*Admission (R).*
1. Bed assigned by phone or through the bed module.
2. Porter and nurse/care assistant (IDE/AS) receive the patient; oral handover from the ED.
3. Identity and bracelet checked.
4. Belongings and valuables inventoried on paper.
5. Forms: personne de confiance (designated trusted person), advance directives.
6. Nursing entry data in the patient record (DPI, *dossier patient informatisé*): the "macrocible d'entrée". At CH Auch the format was still being harmonised between paper and Crossway in 2023 (*read*, [CH Auch 2023](https://intranet-auch.dev.interludesante.com/app/uploads/2023/07/transmissions-ciblees.pdf)).
7. Risk scores: falls, Braden (pressure ulcers), pain, nutrition.
8. Medical entry note and prescriptions.
9. Medication reconciliation by pharmacy.
10. Diet order.
11. Social screening.

*Daily care (R).*
1. Handover on a personal paper "feuille de relève", typed into the DPI later.
2. Care plan.
3. Rounds and medication administration.
4. Medical visit; new orders arrive mid-morning.
5. Requests for tests, transport and opinions by DPI, phone or paper.
6. Traceability checks: emergency trolley, fridge, narcotics register.
7. Orders and supplies.
8. Targeted transmissions.

*Simple discharge (R).*
1. Decision, ideally against a forecast discharge date (*date prévisionnelle de sortie*).
2. Family informed.
3. Prescriptions, lettre de liaison (mandatory discharge liaison letter), transport prescription and sick note. Treatment is often re-typed between the inpatient and discharge modules.
4. Nursing checks.
5. Transport ordered by phone or platform.
6. Administrative exit movement and bulletin de situation (stay certificate).
7. Cleaning; bed declared free by phone or status.

*Complex discharge (R).*
1. Social signal at entry or at the weekly staff meeting.
2. Social worker (*assistante sociale*) assessment.
3. Orientation decision with the family.
4. **ViaTrajectoire** (national online orientation platform). The doctor writes the medical/autonomy part, often re-typing the DPI; the social worker or secretary writes the social part. The file goes to several establishments, and replies are chased by phone.
5. Home route: APA (personal autonomy allowance), home aid, SSIAD (home nursing service), private nurses, PRADO, mainly by phone, e-mail and paper.
6. Legal protection measure where needed.
7. Transfer documents.
8. Long-stay committee.

*SMR* (*soins médicaux et de réadaptation*, rehabilitation):
- a weekly coded summary (RHS);
- a 6-item dependency rating at the end of each week;
- CSARR rehabilitation acts coded by each therapist (*read*, [ATIH guide SMR 2024](https://atih.sante.fr/sites/default/files/public/content/4665/guide_methodologique_smr_2024.15.sante_.pdf)).

*Death on the ward (R)*:
1. Certificate on CertDc (the electronic death-certificate service) or on paper.
2. Family call.
3. Body care.
4. Belongings inventory.
5. Civil-status declaration.
6. Mortuary transfer.
7. Record movement.
8. Letter and coding.

**(b) Documented problems, pinned to steps.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| Admission 8 | Entry day without acute-level care | "50 % des journées d'admissions sont non-pertinentes" in 11 geriatric-profile units (5 hospitals, 2019, *read*) | [ARS Grand Est 2019](https://www.grand-est.ars.sante.fr/system/files/2019-03/2019_02_20-ARS%20GrandEst_PertinenceDesJourn%C3%A9esHospitalisation-_Restitution%20r%C3%A9gionale%20anonyme.pdf) |
| Admission 9 | Reconciliation is costly | 26–66 min per patient in 9 named hospitals (Bichat 66 min) (*read, pre-2019*) | [HAS Med'Rec 2015](https://www.has-sante.fr/upload/docs/application/pdf/2015-11/rapport_dexperimentation_sur_la_mise_en_oeuvre_conciliation_des_traitements_medicamenteux_par_9_es.pdf) |
| Daily care 3 | Interruptions | 6.7 per hour per nurse. In 566 observed interruptions, 46.3 % were information requests and 50 % happened in the corridor (*read, pre-2019*) | [HAS guide IT 2016](https://has-sante.fr/upload/docs/application/pdf/2016-03/guide_it_140316vf.pdf) |
| Daily care, all | Non-care tasks dominate nurse time | "Plus de 50 %", 57 % at CHU Bordeaux 2021 (*read*) | [Cour des comptes RALFSS 2024](https://web.archive.org/web/20240814111925/https://www.ccomptes.fr/sites/default/files/2024-05/20240529-Ralfss-2024-Reduction-nombre-lits-hopital.pdf) |
| Daily care 4–5 | Waiting for exams and opinions | 32 % of days had a patient stable for discharge. Of the reasons, 56 % were "directives médicales" (waiting for lab, endoscopy, imaging, opinions) and 14 % hospital causes ("attente avis ORL", "attente CR") (*read*, 2019) | [ARS Grand Est 2019](https://www.grand-est.ars.sante.fr/system/files/2019-03/2019_02_20-ARS%20GrandEst_PertinenceDesJourn%C3%A9esHospitalisation-_Restitution%20r%C3%A9gionale%20anonyme.pdf) |
| Daily care, medical | Interns absorb secretarial work, bed search, sample transport and coordination calls | "glissement caractérisé". CHU Caen: wards without their own secretariat. Interns work 59 h/week (2026) | [AN n° 3294](https://www.assemblee-nationale.fr/dyn/docs/RINFANR5L17B3294.raw) |
| Simple discharge 3 | Letter late or missing | National score 66/100; 51 % of establishments satisfactory. Sent the same day in only 1 case in 2. In 2021 data, 13,421 letters were dated after discharge *[secondary]* | [HAS IQSS 2025](https://has-sante.fr/upload/docs/application/pdf/2026-01/dir1/iqss_2025_rapport_resultats_mco.pdf); [Cour des comptes 2026](https://www.vie-publique.fr/files/rapport/pdf/303029.pdf); [HAS 2022 detail](https://has-sante.fr/upload/docs/application/pdf/2023-01/resultats_nationaux_detailles_par_iqss_dpa_mco_qls_2022.pdf) |
| Simple discharge 3 | Validation queue | Colmar: validation "rarement en moins de deux à trois mois" (press 2024). CHRU Lille: ~20 % of letters sent after 3 months *[secondary, CRC 2019]* | [Le Monde Informatique](https://www.lemondeinformatique.fr/actualites/lire-de-la-reconnaissance-vocale-dopee-a-l-ia-aux-hopitaux-civils-de-colmar-93330.html); [CRC Lille 2019](https://www.ccomptes.fr/system/files/2019-07/HFR201941.pdf) |
| Simple discharge 3 | Duplicate sending | CH Roubaix: GPs get letters by post and electronically, through two overlapping secure mail systems. "une perte de temps énorme" (*read*, 2024). CH Dunkerque: 32.5 % received by post (2021) | [Roubaix thesis 2024](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2024/2024ULILM505.pdf); [Dunkerque thesis 2021](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2021/2021LILUM592.pdf) |
| Simple discharge 1, 6 | Forecast discharge dates and morning discharges rarely measured | ARS Bretagne asks for the "taux de complétude de la date prévisionnelle de sortie (si disponible)" and the before-noon discharge rate. The 2026 mission cites "la difficulté à disposer d'une date prévisionnelle de sortie dès l'admission" | [ARS Bretagne 2023](https://bretagne.ars.sante.fr/media/111322/download); [Mission aval 2026](https://www.vie-publique.fr/files/rapport/pdf/304248.pdf) |
| Complex 1–5 | Beds blocked by patients awaiting a solution | PACA one-day survey (15 Oct 2026): 7.9 % of acute days and 6.5 % of SMR days not pertinent, ~67 % of them for lack of a downstream solution. Loire-Atlantique: 8 % of medical days (~€25 M), of which 42 % wait for home aid and 30 % for SMR; 27 % of SMR beds blocked (2023 data) | [ARS PACA 2026](https://www.paca.ars.sante.fr/juste-recours-lhopital-les-resultats-de-lenquete-sur-la-pertinence-des-journees-dhospitalisation-en); [ARS PdL](https://www.pays-de-la-loire.ars.sante.fr/media/134974/download) |
| Complex, national | Inappropriate days | 10.8 M inappropriate days, ~€5.6 bn. Carers "consacrent beaucoup de temps à la recherche de solutions de sortie" | [Cour des comptes RALFSS 2026](https://www.vie-publique.fr/files/rapport/pdf/303409.pdf) |
| Complex 4 | Duplicate ViaTrajectoire requests | 454,000 SMR admissions in 2024. Simultaneous requests "jusqu'à plusieurs dizaines" per patient. EHPAD/USLD urgent files in Alsace: mean 68 days, median 29 (2020) | [RALFSS 2026](https://www.vie-publique.fr/files/rapport/pdf/303409.pdf); [Strasbourg thesis 2020](https://publication-theses.unistra.fr/public/theses_exercice/MED/2020/2020_BERTHOLD_Marie-Laure.pdf) |
| Complex 4 | ROR unreliable | "l'information en temps réel du ROR sur la disponibilité des lits n'est pas fiable". Fixing it needs ARS support "afin d'éviter des tâches de saisie" | [RALFSS 2026](https://www.vie-publique.fr/files/rapport/pdf/303409.pdf) |
| HAD hand-off | Manual document assembly | CHU Nantes "HAD septique" pathway: the ward nurse phones the HAD, and a coordination nurse sends the multidisciplinary-meeting (RCP) report, prescriptions and antibiotic sheets by hand. A software prescription protocol "does not exist yet". 10–12 days of stay avoided per patient (team-declared) | [ARS PdL CRIOGO](https://www.pays-de-la-loire.ars.sante.fr/index.php/media/158607/download) |
| Death 1 | Paper certificates persist | Grand Est Q4 2024: 57.6 % of public-hospital deaths certified electronically. Only 15 % of communes are connected to HubEE (the State platform that delivers them to town halls) (*read*) | [SPF Grand Est 2025](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/bullreg_certif_deces_grand_est_20250618_vf.pdf) |

**(c) Who carries the burden.**
- Ward nurses and care assistants: interruptions, double charting, transport calls, HAD calls.
- Interns: letters, coding, bed search, ViaTrajectoire medical part.
- Seniors: letter validation.
- Social workers: the CHU Lille post-ED unit has 0.5 FTE.
- Cadres de santé (ward nurse managers).
- Coordination nurses.
- Pharmacy staff: reconciliation.

**(d) Evidence gaps.**
- No French time-and-motion study of ward nurses.
- No measured time for handovers, ViaTrajectoire entry, discharge hours or bed turnaround.
- No independent before/after study of voice recognition.

### 2.3 Surgery, theatre, ambulatory surgery and sterilisation

**(a) Process.**

*Pre-operative (R).*
1. Surgical consultation and the programming request: procedure, side, duration, implants, destination.
2. The secretariat books the theatre slot, the bed or ambulatory place, and the anaesthesia consultation.
3. Anaesthesia consultation: record, anticoagulant instructions, exam orders.
4. Exam results.
5. Loaned material checked at D-7 and D-2, per the HAS three-stage material checklist ([HAS 2023](https://has-sante.fr/upload/docs/application/pdf/2023-03/check_list_materiel.pdf)).
6. Pre-admission.
7. Pre-anaesthesia visit (VPA).

*Programming (R).*
1. Weekly staff meeting at ~D-8/D-7.
2. Programme frozen.
3. Final order at D-1.
4. A regulation cell handles emergencies and changes.

*Day of surgery (R).*
1. Transport to theatre.
2. Three-stage safety checklist.
3. Operation, with implant (DMI) traceability.
4. Recovery room (SSPI). Exit is signed or follows a score-based protocol.
5. Return to the ward.
6. Operative report, CCAM procedure codes and post-op prescriptions.

*Ambulatory (R).*
1. D-1 call or SMS.
2. Arrival.
3. Theatre.
4. Scoring.
5. Surgeon or anaesthetist visit.
6. Documents.
7. D+1 call.

*Sterilisation* (AP-HM La Timone, *read*, [Farruggia 2024](https://dumas.ccsd.cnrs.fr/dumas-04953664v1/document)):
1. Sorting in theatre.
2. Pre-disinfection.
3. Cabinets moved on fixed rounds.
4. Reception check. If traceability is incomplete, "le processus de stérilisation s'arrête".
5. Washing, packing and release in SPM/Optim.
6. Each missing instrument creates an adverse-event form.

**(b) Documented problems, pinned to steps.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| Pre-op 3–4 | No "waiting for result" state | Anonymised HAS case: "le logiciel ne permet pas de mettre « en attente » un dossier". The exam date fell after the operation, and three anaesthetists handled the case in turn (*read*) | [HAS SSP reprogrammation 2025](https://has-sante.fr/upload/docs/application/pdf/2025-01/ssp_reprogrammation_bloc_operatoire.pdf) |
| Pre-op 3 / reprogramming | Instructions lost when an operation is moved | 215 reprogramming events: 57 device not available, 28 treatment not stopped, 11 procedure label miscopied, 10 reprogramming forgotten; 198 avoidable. In one case the software forced creation of a new operation, the user changed only the date, and the material was never ordered | [HAS SSP 2025](https://has-sante.fr/upload/docs/application/pdf/2025-01/ssp_reprogrammation_bloc_operatoire.pdf); [HAS Flash 2026](https://www.has-sante.fr/upload/docs/application/pdf/2026-02/fsp_reprogrammation_au_bloc_operatoire.pdf) |
| Programming | ~10 % of planned operations cancelled outside crises | HAS estimate. Reprogramming is used as "variable d'ajustement" when staff are short | [HAS Flash 2026](https://www.has-sante.fr/upload/docs/application/pdf/2026-02/fsp_reprogrammation_au_bloc_operatoire.pdf) |
| Programming | Under-filled sessions alongside overruns | Nouvelle-Aquitaine 2023 (73 theatre suites): median occupancy 68 % vs an 80 % target; early finishes 9 %, overruns 6 % (*read*) | [ARS Nouvelle-Aquitaine 2023](https://www.nouvelle-aquitaine.ars.sante.fr/media/118274/download) |
| Programming | Indicators cannot be produced | Carcassonne: "l'absence de logiciel de bloc… nuit au pilotage". Villeneuve-Saint-Georges could not supply opening and overrun rates. Lannion: 50 % of theatre occupancy unscheduled (*read*) | [CRC Occitanie 2025](https://www.ccomptes.fr/sites/default/files/2025-06/OCR2025-22.pdf); [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf); [CRC Bretagne Lannion](https://splann.org/wp-content/uploads/2025/08/Cours-des-comptes-Lannion.pdf) |
| Emergencies in the programme | Late access to theatre | CHU Lille neurosurgery: 50.2 % of deferrable emergencies late (2022). Strasbourg Hautepierre: 100 % of the most urgent class (NEST 1) late (2020) | [Dumarski 2024](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2024/2024ULILM193.pdf); [Guyon 2023](https://publication-theses.unistra.fr/public/theses_exercice/MED/2023/2023_GUYON_Yoanna.pdf) |
| Day 2 | Checklist ticked late | CHU Besançon: at stage 2, items ticked in real time in 61 % of observations and GO/NO GO verified in 52 % (2023). AP-HP: ~2,000 operations without a checklist despite certification | [CHU Besançon 2024](https://bourgogne-franche-comte.ars.sante.fr/system/files/2024-12/12_CHU_Besancon_intervent1_journee_ARS-BFC_10dec24.pdf); [Cour des comptes qualité 2026](https://www.vie-publique.fr/files/rapport/pdf/303029.pdf) |
| Day 3 | Manual implant traceability | CH Verdun: **25 % error rate** on manually keyed lots and expiry dates (390/1,561). After barcode scanning, the "document de pose" (implant record) was still filed in the DPI by hand and reordering stayed on paper (*read*, 2022). Only ~25 % of establishments have a fully computerised implant circuit *[snippet]* | [Claussner-Simonis 2022](https://hal.univ-lorraine.fr/hal-04042649/document); [OMEDIT ARA](https://www.omedit-auvergne-rhone-alpes.ars.sante.fr/media/51117/download) |
| Ambulatory 5 | Waiting for the operator's signature | Operator visit in a median 54 % of stays, which "peut allonger l'attente post op". J+1 contact success 84 % (*read*, 2023) | [ARS N-A 2023](https://www.nouvelle-aquitaine.ars.sante.fr/media/118274/download) |
| Sterilisation 6 | Incomplete trays | Timone: 27 % → 45 % complete trays after a fix that runs on paper sheets re-keyed into Excel/VBA by pharmacy students. Missing instruments fell from 1,049 to 706 per month | [Farruggia 2024](https://dumas.ccsd.cnrs.fr/dumas-04953664v1/document) |

**(c) Who carries the burden.**
- Surgeons.
- Surgical secretaries.
- Anaesthetists: often several per patient.
- Cadre de bloc (theatre nurse manager).
- IBODE (theatre nurses): checklist coordination in 100 % of cases at Besançon; implant labels.
- Implant referents and pharmacy secretaries.
- Sterilisation agents.
- Ambulatory-unit nurses: calls.

**(d) Evidence gaps.**
- No measured turnover minutes or first-case on-time rate for a named hospital after 2019.
- No data on operative-report delay or CCAM coding delay.
- ANAP's "Organiser son bloc opératoire" (2024) could not be opened.

### 2.4 Critical care (réanimation, soins intensifs, USC)

**(a) Process (R).**
1. Hourly observations. These are hand-copied from monitors where no ICU system exists.
2. Prescriptions and administrations.
3. IGS II severity score and daily marker acts. These determine the supplement payment.
4. ROR bed availability, twice daily under tension.
5. A refusal-register entry after each declined phone request.
6. Transfer summary, re-typed or printed.

**(b) Documented problems** (source: Cour des comptes "Les soins critiques" 2021, in [Sénat r20-841](https://www.senat.fr/rap/r20-841/r20-8411.pdf), *read*, unless stated).

| Step | Problem | Figure / case |
|---|---|---|
| 1 | Manual transcription | 8,000–10,000 data items per patient per day. 122 of 374 establishments have no ICU-specific record; "les données observationnelles font l'objet d'une retranscription manuelle" |
| 1–2 | Second system with no interface | CHU de Nice: Metavision on under 15 % of ICU beds and not connected to the DPI, so staff must make "ressaisies informatiques journalières" |
| 4 | Directory fed by hand | CHU d'Angers seconded three full-time nurses to fill in the ROR. The ROR "oblige les personnels à multiplier les ressaisies". Intensivists kept phoning downstream colleagues |
| 6 | Paper at transfer | In the Alpes-Maritimes the ICU software is all different, so transfers need partial paper transcription. In 2020, 660 Covid patients were transferred with paper records |
| 5 | Refusals untracked | Refusal registers exist only in some hospitals. IGAS recommendation 7 is to generalise them ([IGAS 2021](https://www.vie-publique.fr/files/rapport/pdf/284380.pdf)) |
| 5–6 | Under-declaration of serious events | "sous déclaration majeure des EIGS en réanimation" in Occitanie ([IGAS 2021](https://www.vie-publique.fr/files/rapport/pdf/284380.pdf)) |
| Staff | Turnover | 14.5 % → 17.8 % in CHUs (2019–2020); up to 50 % in some Paris-region units ([IGAS 2021](https://www.vie-publique.fr/files/rapport/pdf/284380.pdf)) |

ICU availability is the one ROR field the Cour judges well filled ([RALFSS 2026](https://www.vie-publique.fr/files/rapport/pdf/303409.pdf)). That is achieved at the cost of the manual effort described above.

**(c) Who carries the burden.**
- ICU nurses: transcription, ROR entry, training newcomers.
- Intensivists: phone bed searches, refusal registers.
- Regional transfer cells.

**(d) Evidence gaps.**
- No French measure of ICU charting time.
- No count of calls per transfer.
- No data on end-of-life (LATA) documentation completeness.
- The Philips-affiliated deployment figures are *vendor*.

### 2.5 Imaging

**(a) Process (R), inpatient CT/MRI.**
1. **Request.** The request is electronic in only ~53 % of establishments ([DGOS Atlas des SIH 2020](https://www.atih.sante.fr/sites/default/files/public/content/4221/atlas_sih_2020_vf.pdf)). Clinical context is often missing.
2. **Radiologist validation and protocol.**
3. **Scheduling** in the radiology information system (RIS). When the exam goes to a remote radiologist, the request is re-entered on the teleradiology platform.
4. **Contraindication checks**: creatinine, allergy, pregnancy.
5. **Porter, then acquisition.**
6. **Report**: voice recognition or typed by secretaries.
7. **Act coding.**
8. **Distribution** through PACS (image archive) and the DPI. Urgent findings go by phone.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 1–2 | Radiologists rarely validate requests | Validation is "souvent réduite, voire absente": contacting the requester is "chronophage", and requests lack context. Eight acts show more than 5 % redundancy within 30 days (2023) | [IGAS/IGF radiologie 2024 (pub. 2025)](https://igas.gouv.fr/sites/igas/files/2025-07/2024-079R2%20Pertinence%20et%20efficience%20des%20d%C3%A9penses%20de%20radiologie.pdf) |
| 3–8 | Teleradiology adds a software layer | Used by two-thirds of 133 responding hospitals. 96 % of them coordinate through several channels at once (platform, phone, e-mail, chat, WhatsApp, fax). "La surcouche logicielle génère de la surcharge de travail pour la numérisation de documents, la double codification des actes et la récupération du compte rendu". Only 44 % trace patient consent | [ASNR 2025](https://www.asnr.fr/sites/asnr/files/2025-10/Etude-sur-la-pratique-de-la-t%C3%A9l%C3%A9radiologie-Perspectives-et-enjeux-de-radioprotection.pdf) |
| 6 | Report writing consumes radiologist time | Analysis and report writing each take ~40 % of radiologist time. CHU Lille reports 30–50 % less report-writing time with voice recognition (hospital-reported, quoted by the mission) | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf) |
| 8 | Results not in the record | Imaging results are integrated into the DPI in only "près de la moitié" of hospitals (lab results: 71 %) (2020) | [Atlas SIH 2020](https://www.atih.sante.fr/sites/default/files/public/content/4221/atlas_sih_2020_vf.pdf) |
| Staffing | Radiologist posts vacant | Statutory vacancy rate 48.5 % (1 Jan 2024) | [IGAS/IGF 2024](https://igas.gouv.fr/sites/igas/files/2025-07/2024-079R2%20Pertinence%20et%20efficience%20des%20d%C3%A9penses%20de%20radiologie.pdf) |
| 3 | Long waits (old baseline) | Median MRI wait 7 days for inpatients and 21 days for outpatients (*pre-2019*, ANAP 2010) | [ANAP 2010](https://bretagne.ars.sante.fr/media/411/download) |

**What works.** CHU Rennes's "Filière SAS imagerie" uses a structured request form covering nine clinical situations, with acceptances and refusals traced. ARS Bretagne's TreBREIZH routes each exam to a radiologist at booking ([IGAS/IGF 2024](https://igas.gouv.fr/sites/igas/files/2025-07/2024-079R2%20Pertinence%20et%20efficience%20des%20d%C3%A9penses%20de%20radiologie.pdf)).

**(c) Who carries the burden.**
- Imaging secretaries: they build the teleradiology files, scan documents and re-integrate reports.
- Radiographers (MERM): they report "suractivité de 30 à 40 % la nuit".
- ED doctors: they enter the request twice, in the RIS and on the platform.
- Radiologists.

**(d) Evidence gaps.** No national measure of inpatient imaging delay after 2019, and no time-per-step figure.

### 2.6 Laboratory and transfusion

**(a) Process (R).**

*Laboratory.*
1. Electronic order. This is in place in ~58 % of hospitals (Atlas 2020); otherwise a paper slip is used.
2. Labels printed.
3. Sample taken.
4. Transport by courier, on foot or by pneumatic tube.
5. Reception and conformity check.
6. Analysis and validation.
7. Result sent to the results server or the DPI. Critical values are phoned.
8. Add-on tests requested by phone.

*Transfusion of labile blood products (PSL).*
1. Prescription, often on paper with a stuck label.
2. Order phoned, faxed or carried to the EFS (national blood service) or the hospital depot.
3. Delivery.
4. Transport by a member of the ward staff.
5. Reception check on the ward.
6. Bedside final check.
7. Traceability returned.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 1–2 | Software defect duplicates labels | DxCare request numbers were truncated to 8 digits, so "numéros d'étiquettes identiques pour plusieurs patients" were possible. Safety notice issued in 2025 | [ANSM/Dedalus 2025](https://ansm.sante.fr/uploads/2025/04/22/20250422-mes-lap-dxcare-dedalus.pdf) |
| 3–5 | Pre-analytical errors | HCL haemostasis samples: 5.4 % haemolysed (3,105/57,691), 51.6 % of them from EDs (2019–20) | [Lyon thesis 2023](https://bibnum.univ-lyon1.fr/nuxeo/nxfile/default/1d71346a-cc99-4452-a7cd-f96d344328b1/file:content/THph_2023LYO1P033.pdf) |
| 4 (ED) | Courier timetable not visible | Hyères: about 3 h from needle to result; staff could not know whether the courier had already passed | [IGAS Hyères](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf) |
| Transfusion 1–6 | Wrong-patient errors | 174 wrong-recipient or wrong-destination incidents in 2023, 65 of them actually transfused. Failures cluster at delivery, ward reception and bedside control. 25,712 products untraced | [ANSM haemovigilance 2023](https://ansm.sante.fr/uploads/2025/01/30/20250130-rapport-hemovigilance-2023.pdf) |
| Transfusion 1–2 | Paper order alongside the ICU software | CHU Toulouse, 2021: ICCA "ne permet pas déclencher une commande de PSL… nécessite une ordonnance papier". A label for the wrong box was stuck on the order, which was walked to the EFS; the error was caught at reception | [CHU Toulouse RCA 2022](https://www.occitanie.ars.sante.fr/media/97436/download?inline) |

**(c) Who carries the burden.**
- ED and ward nurses: sampling, labels, phone orders to the EFS.
- Care assistants: carry orders on foot.
- Laboratory staff: handle non-conformities and phone critical values.

**(d) Evidence gaps.**
- No hospital-wide French rate of non-conforming samples.
- No data on pneumatic-tube versus courier transport times.
- Anatomopathology delays are known only from *snippets*.

### 2.7 Pharmacy and the medication circuit

**(a) Process (R).**
1. **Admission reconciliation.** Done in only 61 % of hospitals, for selected patients ([HAS 2020](https://www.has-sante.fr/upload/docs/application/pdf/2021-06/evaluation_de_l_implementation_ctm.pdf)).
2. **Electronic prescription.** Completed in 76 % of hospitals in 2020, with oral and handwritten orders persisting.
3. **Pharmacist analysis.** Not systematic.
4. **Dispensing.** Global by default, nominative for part of the beds.
5. **Ward stock.**
6. **Nurse preparation.**
7. **Administration and tracing.** The care plan is computerised in 48 % of hospitals.
8. **Discharge.** Discharge prescription, medication section of the letter, discharge reconciliation.

*Chemotherapy:* protocol prescription → "OK chimio" (go-ahead) → pharmacist validation → preparation → delivery → administration.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 2 | Software is now a leading cause of serious prescription errors | 213 serious events linked to prescription: 95 % avoidable, 21 % fatal. Information-system problems appear in 76 of the 152 cases with environmental causes. Observed: "recopiage de prescriptions" "du fait de l'absence d'interopérabilité", non-blocking allergy fields, and too many alerts. HAS Recommendation 4: forbid all re-transcription | [HAS EIGS prescription 2025](https://www.has-sante.fr/upload/docs/application/pdf/2025-09/dir6/analyse_des_declarations_des_evenements_indesirables_graves_associes_aux_soins_eigs_survenus_lors_de_la_prescription_medicam.pdf) |
| 7 | Administration is where most serious errors start | 65 % of 256 serious drug events originate at administration and 28 % at prescription (2017–19) | [HAS 2020](https://www.has-sante.fr/upload/docs/application/pdf/2021-01/rapport_eigs_medicament.pdf) |
| 6 | Interrupted preparation | 53 % of 4,271 doses interrupted; preparation accounts for 45.8 % of interruptions (*pre-2019*) | [HAS guide IT 2016](https://has-sante.fr/upload/docs/application/pdf/2016-03/guide_it_140316vf.pdf) |
| 1, 8 | Reconciliation done at admission, rarely at discharge | 95 % of reconciling hospitals do it at admission, 35 % at discharge. Software integrates a reconciliation step in only 40 %. 84 % never inform the community pharmacist, and ~53 % of those who do, by means other than letter or messaging, use fax (2019) | [HAS 2020](https://www.has-sante.fr/upload/docs/application/pdf/2021-06/evaluation_de_l_implementation_ctm.pdf) |
| 1 | Reconciliation is costly | HUS Strasbourg ED: 52 min of student time plus 17 min of pharmacist time per patient *[secondary, SFPC 2026]* | [Vidal 2026](https://www.vidal.fr/actualites/37629-le-role-du-pharmacien-aux-urgences-se-renforce.html) |
| 3 | Pharmacist checking not systematic | Cour des comptes 2026, read through the Ordre's summary *[secondary]* | [Ordre des pharmaciens 2026](https://www.ordre.pharmacien.fr/les-communications/focus-sur/les-actualites/rapport-de-la-cour-des-comptes-la-politique-d-amelioration-de-la-qualite-des-soins-dans-les-etablissements-de-sante) |
| 5 | Ward stocks not inventoried | ~40 days of stock for drugs and ~100 days for consumables, against a 28-day norm. "Tous les stocks déportés dans les services ne sont pas inventoriés". Returning to the norm would free €490 M | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf) |

**(c) Who carries the burden.**
- Nurses: preparation, interruptions, stock orders.
- Pharmacists and pharmacy students: reconciliation, analysis.
- Doctors: re-transcription, alert fatigue.

**(d) Evidence gaps.**
- No nurse drug-round timing in the 2019–2026 window. The HCL "3 h/day/24 beds" figure is a 2009 measurement reused (*pre-2019*).
- No figures on narcotics-register workload.

### 2.8 Brancardage (internal porters) and transports sanitaires (patient transport)

**(a) Process.**

*Brancardage.* In the reference model at CHU Rennes (*read*, [student report 2020](https://webperso.ensta.fr/jaulin/rapport2020_berhault.pdf)):
1. The ward fills in a request in PTAH, the porter-dispatch software. Oral orders are forbidden.
2. The regulator checks the request.
3. A porter is assigned automatically by geolocation.
4. The porter receives a mission order on a smartphone.
5. Start and end are time-stamped, with incident codes.

In the alternative model (R), the ward phones a porter's DECT handset and hands over a slip; nothing is time-stamped.

*Ambulance/VSL discharge (R).*
1. The doctor signs a paper or online transport prescription.
2. A nurse or secretary phones companies until one accepts.
3. Patient readiness is checked.
4. Waiting for the vehicle.
5. For transfers, the hospital orders, checks and pays the transport under "article 80" (LFSS 2017).

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| ED exit | Waiting for a porter or vehicle after the bed is found | 10 % of patients wait more than 4 h 10 between bed obtained and leaving the ED | [DREES ER 1373](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2026-06/ER1373_Urgences_Dur%C3%A9es_%C3%A9tapes.pdf) |
| Brancardage 1 | Manual slips | Évreux ran on "bons manuscrits" until 2014 (*pre-2019*). CHOG used 2 DECT phones before 2018 (*pre-2019*). No measured delay anywhere | [Solutions Numériques 2015](https://www.solutions-numeriques.com/le-ch-eure-seine-remet-lhumain-au-cur-de-lhopital/); [CHOG 2018](https://gcsguyasis.fr/wp-content/uploads/2018/10/7-Retours-dexpérience-des-établissements-de-santé-PTAH-CHOG.pdf) |
| Transport 1 | Paper prescriptions | Electronic transport prescriptions were 17 % at end 2024. The hospital e-prescription service (SPEI) covers 4 hospitals, held back by prescriber-authentication problems. The prescriber's RPPS number is wrong or missing in two-thirds of prescriptions (Occitanie) | [Cour des comptes RALFSS 2026](https://www.vie-publique.fr/files/rapport/pdf/303409.pdf) |
| Transport 2 | Phone ordering | Ordering platforms are "limitée à quelques établissements". Article 80 brought "importantes difficultés opérationnelles" (public tenders, orders, invoice checks) | [AN rapport n° 5044, 2022](https://www.assemblee-nationale.fr/dyn/15/rapports/cion-soc/l15b5044_rapport-information.pdf) |
| Transport 4 | Waits | A Val-d'Oise ED intern: "ma patiente a attendu en tout 5h". Lariboisière: no light vehicle available at 12–13 h; AP-HP's central regulation handles ~23,000 requests a month | [France Assos Santé 2022](https://www.france-assos-sante.org/wp-content/uploads/2025/09/Note-audition-transports-2022.pdf); [CRC IdF Lariboisière](https://www.ccomptes.fr/sites/default/files/2024-10/IDR2024-34_0.pdf) |

**(c) Who carries the burden.**
- Ward nurses and secretaries: phoning carriers.
- ED interns: arranging transfers.
- Porters and dispatchers.
- Purchasing and finance staff: article 80 invoices.

**(d) Evidence gaps.**
- No measured porter delay, missions per porter or bed-hours lost to transport.
- The ANAP 2019 review of transport platforms was not read.

### 2.9 Outpatient consultations and medical secretariats

**(a) Process.** The Cour des comptes defines the circuit as "accueil administratif, accueil médical, attente, consultation, reprise de rendez-vous ou programmation d'examens complémentaires, paiement, envoi du compte rendu". It found this circuit "encore rarement organisé dans l'ensemble de ses aspects" (*read*, 18 named hospitals, [RALFSS Oct 2019](https://www.vie-publique.fr/files/rapport/pdf/194000767.pdf)).

Reconstructed circuit (R):
1. Phone or referral request; the secretary keys the identity.
2. Reminder.
3. Check-in, where rights are re-checked because pre-admission is rare.
4. Consultation.
5. Follow-up appointment booked.
6. Payment desk, usually skipped, so an invoice is mailed later.
7. Dictation → typing → validation → mailing of the letter.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 1 | Unreachable by phone | ARS Auvergne-Rhône-Alpes benchmark (33 hospitals, 2017): ">30 %" of consultation points hard to reach, and "46 % des appels n'étaient pas décrochés". CHU Lille has 125 separate phone numbers | [Cour des comptes 2019](https://www.vie-publique.fr/files/rapport/pdf/194000767.pdf) |
| 1 | Switchboard blocks direct access | Villeneuve-Saint-Georges: switchboard agents are told not to give secretariat numbers. Only imaging can be booked online, and patients cannot upload documents in advance (*read*, 2024) | [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf) |
| 2 | No-shows | Carcassonne: 18.2 % of 2023 consultations not honoured (16,700 appointments) (*read*). Only 37 % of consultation points sent SMS reminders (2017). Nord survey: no-shows 13.9 % in establishments vs 5.37 % in private practice (2024) | [CRC Occitanie 2025](https://www.ccomptes.fr/sites/default/files/2025-06/OCR2025-22.pdf); [Cour 2019](https://www.vie-publique.fr/files/rapport/pdf/194000767.pdf); [Piérard 2024](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2024/2024ULILM374.pdf) |
| 2 | Waits | Carcassonne: 6–8 months for neurology and 7–8 months for cardiology (2025) | [CRC Occitanie 2025](https://www.ccomptes.fr/sites/default/files/2025-06/OCR2025-22.pdf) |
| 3, 6 | Rights not refreshed; no payment at the desk | €344 M of rejected invoices (2017–18). Share of patient payments collected on site: 0.3 % (Soissons) to 8 % (Compiègne-Noyon). €550 M of patient share unrecovered after one year | [Cour des comptes 2019](https://www.vie-publique.fr/files/rapport/pdf/194000767.pdf) |
| 7 | Typing backlogs | CHU Nantes: more than 30 days before speech recognition, median 4–5 days after; CHRU Nancy: backlog of "jusqu'à deux mois" (*vendor*, Nuance) | [Nuance CHU Nantes](https://www.nuance.com/asset/fr_fr/collateral/healthcare/case-study/ss-university-hospital-nantes-epr-fr-fr.pdf) |
| Record requests | Patient record-access requests consume secretarial and medical time | "sortie des éléments non dématérialisés, sélection, tri par le médecin, impression" | [Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-1_mono.html) |

**(c) Who carries the burden.**
- Medical secretaries: 29,486 FTE ([RALFSS 2025](https://www.vie-publique.fr/files/rapport/pdf/298726.pdf)); one CHU alone employs 500.
- Admission and cashier staff.
- Doctors: dictation and validation.

**(d) Evidence gaps.**
- No official 2019–2026 typing-backlog figure for a named outpatient clinic.
- ANAP secretariat benchmarks (phone reachability, typing delay) could not be opened (HTTP 401).

### 2.10 Day hospital and oncology

**(a) Process.**

*Cancer care pathway* ([INCa 2019](https://www.cancer.fr/Media/files/evolution-du-dispositif-d-annonce-d-un-cancer-septembre-20192); [INCa RCP 2023](https://www.cancer.fr/Media/files/la-rcp-en-cancerologie_actualisation-dec.-2023)):
1. Suspicion.
2. Diagnosis-announcement consultation.
3. RCP (multidisciplinary meeting). The file is registered in the regional communicating cancer record (DCC) with identity, ICD-10 code, TNM stage and history. Clinical-trial screening is part of RCP preparation.
4. Opinion distributed within 7 days.
5. Treatment-proposal consultation and PPS (personalised care plan).
6. Nurse accompaniment time.
7. GP informed by secure messaging.

*Chemotherapy day*, at Centre Léon Bérard (*read*, [booklet 2026](https://www.centreleonberard.fr/sites/default/files/2026-04/2026_03-livretaccueilhj-page.pdf)):
1. SMS at D-3.
2. Town lab result "faxé au service".
3. Consultation.
4. Medical "feu vert" (go-ahead) on arrival.
5. Pharmacy preparation.
6. Administration.

In this circuit the drug preparation time sits inside the patient's wait.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 3 | The same summary is typed three times (letter, RCP form, PPS) (R) | RCPs are "chronophage": a radiologist spends half a day preparing a morning's RCP (testimony). 1.02 M RCP forms in 2018 | [IGAS/IGESR 2020](https://www.vie-publique.fr/files/rapport/pdf/276620.pdf) |
| 3 | Incomplete files postponed | OncoNormandie tracks "fiches incomplètes", which are "occasionnant parfois un report". No result published yet | [OncoNormandie 2026](https://www.onconormandie.fr/wp-content/uploads/nr-files/260629_Methodologie-Fiches-incompletes.pdf) |
| 5, 7 | PPS not reaching the GP | PPS sent to the GP fell from 68.9 % to 42 % (2016–18). "À peine un sur deux" GPs has the RCP report. Delay indicators "ne peuvent être renseignés tant que le DCC n'est pas mis en place" | [IGAS/IGESR 2020](https://www.vie-publique.fr/files/rapport/pdf/276620.pdf) |
| Chemo day 4–5 | Waiting for preparation | Mean 97 ± 60 min from appointment to administration (PEACH 2015, *pre-2019*) | [EM-consulte](https://www.em-consulte.com/article/1019395/resume/programme-d-evaluation-de-l-administration-des-chi) |

**(c) Who carries the burden.** Oncologists, radiologists, 3C coordination units (cancer-care coordination centres), announcement nurses, pharmacists, day-hospital nurses and hostesses.

**(d) Evidence gaps.**
- No measured 2019–2026 chemotherapy wait at a named centre.
- No measurement of double entry between the DCC and the DPI.

### 2.11 Maternity, neonatology and paediatrics

**(a) Process (R).** Around one birth, the same data (mother's identity, time of birth, sex, weight, term, delivery mode) are written on at least six supports:
1. Obstetric record and partogram.
2. Delivery certificate and birth declaration to the town hall, due within 5 days.
3. CS8 paper health certificate, posted to the PMI (mother-and-child health service).
4. Handwritten carnet de santé (child health booklet).
5. Neonatal screening card, posted to the regional screening centre (CRDN).
6. PMSI coding for mother and baby.

Separately, in-utero transfers are requested between maternities.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| Record | Mixed media | <15 % of maternities use paper only and 24.9 % fully electronic, so most use both. Electronic records are not shared with other structures in 63.1 % of cases (2021) | [ENP 2021](https://enp.inserm.fr/wp-content/uploads/2022/10/rapport-2022-v5.pdf) |
| Transfer | Fax and three-way phone calls | "C'est aujourd'hui encore par fax que s'effectue la demande". When a maternity refuses, the fax is re-sent to the next one (undated ARS document) | [ARS Centre-Val de Loire](https://www.centre-val-de-loire.ars.sante.fr/media/23145/download) |
| CS8 | Certificates missing and re-keyed | Only 76 % of children had a CS8 and 33 % a CS9 (2017). Civil-registry bulletins are not reconciled with hospital data: >10 % gap on early neonatal deaths | [Cour des comptes périnatalité 2024](https://www.vie-publique.fr/files/rapport/pdf/294125.pdf) |
| CS8 | Manual keying at the PMI | Gironde: certificates come back in T-envelopes, the reception rate is falling, and the headers must be filled "afin d'en permettre la saisie" (2025) | [Gironde PMI 2025](https://www.gironde.fr/sites/default/files/2025-06/A5-Plaquette-SanteMeresEnfants-PMI-12062025-Web.pdf) |
| Screening | Postal delays | The end of La Poste's next-day priority letter lengthened transport of screening cards *[secondary]* | [AN QE 9849](https://www.assemblee-nationale.fr/dyn/16/questions/QANR5L16QE9849.pdf) |
| Paediatrics | Children in the wrong settings | 23 % of hospitalised minors are in adult psychiatry (Hauts-de-Seine survey, 2025). In 91 % of general EDs without on-site paediatrics, children are treated for all reasons | [CDSP 92 2025](https://www.iledefrance.ars.sante.fr/media/157161/download); [DREES ER 1305](https://drees.solidarites-sante.gouv.fr/sites/default/files/2024-07/ER1305.pdf) |

**(c) Who carries the burden.**
- Midwives.
- Maternity staff: forms.
- SAMU regulators: transfers.
- PMI agents: keying and reminders.
- Parents.

**(d) Evidence gaps.**
- No named-hospital data on birth-declaration workload.
- No data on obstetric-software double entry after 2019.

### 2.12 Psychiatry

**(a) Process.** One admission on third-party request (SDT) up to the first court hearing (R, built from the legal steps in [Himdi thesis 2023](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2023/2023ULILM036.pdf)):
1. Two initial certificates and a handwritten third-party request with identity proof.
2. Director's admission decision.
3. Notification to the patient.
4. 24 h certificate.
5. 72 h certificate.
6. Director's decision on continuation.
7. Reasoned opinion and referral file to the judge.
8. Hearing notice and lawyer form.
9. Hearing before day 12.
10. Order notified.

Isolation and restraint run on hour-level clocks:
- isolation: 12 h, renewable up to 48 h;
- restraint: 6 h, up to 24 h;
- the judge must be informed, then seized before 72 h of isolation or 48 h of restraint.

Each event goes into a register ([Grandin 2023](https://pepite-depot.univ-lille.fr/LIBRE/Mem_Droit/2023/ULIL_DMDT_2023_030.pdf)).

CMPs (community mental-health centres) code their activity in RIM-P, the psychiatry activity database.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| ED / 1 | The legal clock does not start | The ED wait counts in the observation period. It produces "certificats médicaux post datés" and untraced restraint. Max Fourestier: patients tied to a stretcher for up to 72 h (2025) | [CDSP 92 2025](https://www.iledefrance.ars.sante.fr/media/157161/download) |
| 3–5 | Paperwork falsified to meet deadlines | Weekend admissions "notifiées le lundi mais datées de la veille". 24 h/72 h certificates "préparés à l'avance, validés à distance". Register data modifiable "permettant de donner une apparence de conformité" | [CGLPL 2024](https://www.vie-publique.fr/files/rapport/pdf/299425.pdf) |
| 1–9 | Court releases on procedural grounds | CHS Albert Bousquet (Nouméa): 43 release orders out of 912 referrals; "27 soit 63 % sont motivées par une irrégularité de forme" (2018–22). Paul Guiraud: grounds are late referral, uncovered periods ("trous") and missing documents | [Himdi 2023](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2023/2023ULILM036.pdf); [CDSP 92](https://www.iledefrance.ars.sante.fr/media/157161/download) |
| Isolation/restraint | Paperwork reduces time with patients | Henri Ey: "on passe notre temps à remplir de la paperasse". La Réunion: "le logiciel ne permet pas d'obtenir des informations fiables". Requests to maintain measures rose 18 % in 2024 | [AN n° 714, 2024](https://www.assemblee-nationale.fr/dyn/docs/RINFANR5L17B0714.raw); [Justice 2025](https://www.justice.gouv.fr/sites/default/files/2026-01/RSJ2025%20chapitre%206.pdf) |
| Registers | Double entry between the DPI and register software | Corentin Celton: certificates entered in ORBIS, then scanned into Planipsy, with paper backups. At MGEN, a measure keyed after the prescription shows "Soins libres" in the register | [CDSP 92](https://www.iledefrance.ars.sante.fr/media/157161/download) |
| CMP | Delays and invisible work | First medical appointment takes up to 3 months. Child-psychiatry CMPs: up to 8 months in Seine-Saint-Denis. The RIM-P grid omits phone and coordination work, and one act can be coded several times | [IGAS 2020](https://www.vie-publique.fr/files/rapport/pdf/278693.pdf); [Cour des comptes 2023](https://www.vie-publique.fr/files/rapport/pdf/288712.pdf) |
| Coding | Coding seen as lost care time | Coding in psychiatry is seen as "une perte de temps dans les soins aux patients" and incentivises "codage massif" | [AN n° 2874, 2026](https://www.assemblee-nationale.fr/dyn/docs/RINFANR5L17B2874.raw) |

**What works.** Planipsy at CHS Sevrey computes legal deadlines and standardises documents. After ~1.5 years, "aucune main levée n'a été prononcée suite à une erreur de procédure" (*pre-2019*, [Santé mentale 2018](https://www.santementale.fr/2018/03/planipsy-un-logiciel-pour-la-gestion-administrative-des-soins-sous-contrainte/)).

**(c) Who carries the burden.**
- Psychiatrists and on-call doctors: certificates.
- The director's office: decisions and referrals.
- Secretaries.
- Nurses: evaluations and phone work.
- Emergency physicians: they decide holds without a legal basis.

**(d) Evidence gaps.**
- No measured time spent on involuntary-care paperwork.
- The 63 % procedural-release figure comes from a single overseas establishment.

### 2.13 Admissions, billing and recovery (the AFR chain: accueil-facturation-recouvrement)

**(a) Process (R), the revenue chain as it actually runs.**
1. **Booking** by phone, e-mail or web form. No documents are collected.
2. **Registration** at a counter or at the ED. The person registering is a clerk, a care assistant or a nurse, depending on the hour. This step captures identity, address, basic insurance rights (AMO, checked through CDRi where deployed) and the complementary insurer (mutuelle). Duplicates, missing social-security numbers and invalid addresses are created here.
3. **Stay.** Patient movements are recorded; acts are sometimes written on paper circulation sheets.
4. **Discharge.** At the ED, no payment is taken on site.
5. **Coding** from the discharge or operative report.
6. **Monthly PMSI transmission.**
7. **Billing cell.** Each file is keyed into a quality-control tool (e.g. CQFD at Le Havre), valued and invoiced. The basic-insurance share goes through FIDES (direct electronic billing to the health-insurance fund). The mutuelle share goes through ROC (real-time exchange with complementary insurers) or legacy exchanges.
8. **Rejects** are cancelled and re-issued within the 12-month limit.
9. **Patient payment notices** are printed and handed to the DGFiP (public treasury) for posting.
10. **Recovery** by the public accountant, with write-offs.
11. **Unmatched receipts** are matched by hand.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 1 | No online pre-admission or document upload | Villeneuve-Saint-Georges: online pre-admission was only "under discussion" with the vendor at end 2023. The quality directorate "n'a pas été chargée de mettre sous contrôle qualité le processus de pré-admission" | [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf) |
| 2 | Data captured badly at the ED | Villeneuve-Saint-Georges: the ED generates 80 % of unpaid receivables, ~6,000 undeliverable letters a year, €13.1 M written off (2016–22). Lariboisière: walk-ins are registered by care assistants "pour lesquelles ils ne sont pas formés". CHRU Lille: 7,900 duplicate identities = 8.5 % of admissions (2017, *[secondary]*) | [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf); [CRC Lariboisière](https://www.ccomptes.fr/sites/default/files/2024-10/IDR2024-34_0.pdf); [CRC Lille 2019](https://www.ccomptes.fr/system/files/2019-07/HFR201941.pdf) |
| 2 | Rights not checked | Rejects run at 1.29 % with CDRi versus 3.59 % without. CDRi is deployed in 761 hospitals, but its actual usage is unknown | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf) |
| 4 | No payment at the ED | Lariboisière: "Les patients doivent revenir après réception de la facture". The FHF notes that the FPU (flat ED patient fee) "ne résout pas les problèmes de recouvrement" | [CRC Lariboisière](https://www.ccomptes.fr/sites/default/files/2024-10/IDR2024-34_0.pdf); [FHF 2022](https://www.fhf.fr/actualites/communiques-de-presse/entree-en-vigueur-du-forfait-patients-urgences-une-mesure-qui-ne-repond-pas-lessentiel) |
| 7 | Slow billing | ANAP audits find 50–150 days of billing delay against an acceptable 30. Returning to 30 days would free €1.2 bn. Causes are "organisation, de coordination interne… et de pilotage". Some hospitals tele-transmit only 3 days a week. Le Havre: 45.22 days for inpatients | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf); [CRC Normandie Le Havre](https://www.ccomptes.fr/sites/default/files/2024-04/NDR2024-09.pdf) |
| 7 | Complementary insurers | ROC processes only 40–60 % of mutuelle billing. Outside ROC, recovery takes "entre 6 mois et 18 mois". At end 2023 ROC carried 0.007 % of flows. Diapason (on-site payment programme) is "plutôt en échec" | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf); [RALFSS 2025](https://www.vie-publique.fr/files/rapport/pdf/298726.pdf) |
| 8 | Reject causes shift every year | Villeneuve-Saint-Georges: rejects above 10 % in 2017–20, against a 1 % ARS contract target. In 2019 more than 46 % were invoices already sent or paid; in 2021 the main cause was "bénéficiaire inconnu" | [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf) |
| 9 | Notices still printed | PES-ASAP (the treasury's automated mailing service) is deployed at no more than 30 %, so "les hôpitaux publics continuent d'imprimer les titres" | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf) |
| 10 | Recovery not followed | Hospitals ignore unpaid amounts "au motif que c'est la trésorerie qui les a en responsabilité". Nearly half of patient out-of-pocket amounts (~€550 M) remain unrecovered after one year | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf); [RALFSS 2025](https://www.vie-publique.fr/files/rapport/pdf/298726.pdf) |
| 11 | Manual matching | CHU Grenoble: ~€8.1 M on suspense accounts; "importantes ressources humaines" are needed to match small CPAM and mutuelle overpayments | [CRC ARA 2025](https://www.ccomptes.fr/sites/default/files/2025-03/ARA202486.pdf) |

**Counter-example.** CHU Grenoble runs a 120-FTE admissions office with dispute teams, uses CDRi and the INS (national health identifier), and has a recovery partnership with the treasury. Contentious debtors fell from 1.8 % to 1.2 % of activity revenue ([CRC ARA 2025](https://www.ccomptes.fr/sites/default/files/2025-03/ARA202486.pdf)).

**(c) Who carries the burden.**
- ED desk agents: untrained in billing.
- Care assistants and night nurses doing registration.
- Billing clerks: Le Havre's cell has 79 agents.
- Dispute teams.
- The public accountant.
- Finance staff working in spreadsheets.

**(d) Evidence gaps.**
- No national reject typology.
- No measured results from SIMPHONIE pilots (the national billing-dematerialisation programme).
- No time per admission or per identity qualification.

### 2.14 DIM (medical information department) and coding

**(a) Process.**
1. Each stay produces a standardised discharge summary (RSS) that "doit être conforme au contenu du dossier médical".
2. Coding is done in one of three set-ups:
   - centralised at the DIM in 57 % of hospitals;
   - decentralised to clinical units in 12 %;
   - mixed in 31 % ([Cour des comptes T2A 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)).
3. Medical-information technicians (TIM) pre-code; the DIM controls.
4. The monthly anonymised transmission to e-PMSI triggers payment.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 1 | Coding waits for late reports | Le Havre: delays in discharge and operative reports. TIMs pre-code with a flag "CRH/CRO absent". An external T2A control found 32.6 % of 700 stays with a financially significant error | [CRC Normandie Le Havre](https://www.ccomptes.fr/sites/default/files/2024-04/NDR2024-09.pdf) |
| 1–3 | Data not flowing into the record | Villeneuve-Saint-Georges: "L'absence de déversement automatique des données des applications tierces vers Orbis conduit les techniciens… à procéder par extractions". 6.8 % of unit summaries (RUM) not reviewed, rising to 60 % in the ED | [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf) |
| 2–3 | Backlogs | Carcassonne: 664 RUM uncoded at end May 2023, worth €2.5 M not collected. CHU Amiens: ~€24 M of uncoded acts (H1 2023, *[snippet]*). CHRU Brest: €3–4 M lost per year because acts were not entered (*[snippet]*) | [CRC Occitanie 2025](https://www.ccomptes.fr/sites/default/files/2025-06/OCR2025-22.pdf); [CRC Amiens](https://www.ccomptes.fr/sites/default/files/2025-03/HFR2025-017.pdf); [CRC Brest](https://www.ccomptes.fr/sites/default/files/2023-10/BRR2021-04.pdf) |
| 4 | Exhaustiveness | 80 % of stays coded in the first month, against a 95 % norm. Inter-hospital pathways can take up to a year | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf) |
| All | Nomenclature complexity | ~3,700 tariffs, half under-used. DIM teams are absorbed by coding "au détriment de leur fonction d'analyse" | [Cour des comptes T2A 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf); [IGAS GHT 2019](https://www.vie-publique.fr/files/rapport/pdf/273284.pdf) |
| ED | RPU and PMSI kept apart | See 2.1. Cour des comptes recommendation 8: link the RPU to the PMSI | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf) |

**Recommendations.**
- The Sénat recommends "accentuer le transfert des charges de codage PMSI des médecins vers les techniciens d'information médicale" ([Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-124.html)).
- ATIH is building a public AI algorithm for ICD-11 coding assistance, with a first version due mid-2027 ([Stratégie IA 2025-2028](https://health-data-hub.fr/sites/default/files/2025-12/strategie_donnees_de_sante_ia-2_0.pdf)).

**Reported automation results.**
- Le Havre: a semantic recoding tool produced €442,000 of extra revenue for €43,659 of cost (CRC, read in full; PDF URL not confirmed).
- CH Lens is partnering with a university on coding assistance ([RALFSS 2025](https://www.vie-publique.fr/files/rapport/pdf/298726.pdf)).

**(c) Who carries the burden.** TIMs, DIM physicians, clinicians and interns coding in decentralised units.

**(d) Evidence gaps.**
- No figure for the share of stays coded within 30 days, hospital by hospital.
- The "40 % of TIM posts vacant" figure is *unverified*.

### 2.15 HR, rosters and replacement

**(a) Process (R).**
1. Monthly or cycle roster, often drafted in Excel, then entered into the time-management software (GTA).
2. Same-day absence handled through a replacement cascade: float pool → staff recalled from rest → overtime → short contracts → agency staff ([RALFSS 2025](https://www.vie-publique.fr/files/rapport/pdf/298726.pdf)).
3. Counters and payroll variables.
4. Medical rosters and additional working time (TTA) contracts.
5. Reporting in the bilan social (annual HR report).

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 1 | Roster building | ANAP states that "Plus de 50 % du temps" of managers goes on rosters (declarative). In ANAP's 2025 contest, the reference "traditional method" was "le tableur". Only 37 % of 743 hospitals had time-management software (2023) | [ANAP 2024](https://lemediasocial.fr/hulkStatic/EL/ELI/2024/11/fd95bcf67-a304-47f6-80c6-855c7773bbce/sharp_/ANX/cp-anap-challengeia.pdf); [Santé Mentale 2025](https://www.santementale.fr/2025/03/gestion-des-plannings-victoire-de-lia/); [IGF-IGAS absences 2024](https://www.vie-publique.fr/files/rapport/pdf/295386.pdf) |
| 2 | Replacement by phone | A cadre phones agents "parfois même à 5h du matin" (2019 dissertation). Absenteeism is cited as a daily irritant by 60–66 % of nurse and pôle managers. Paramedical absenteeism 11.3 % (2022) | [ILIS 2019](https://pepite-depot.univ-lille.fr/LIBRE/Mem_ILIS/2019/LILU-SMIS-2019-024.pdf); [Claris 2020](https://www.vie-publique.fr/files/rapport/pdf/274692.pdf); [RALFSS 2025](https://www.vie-publique.fr/files/rapport/pdf/298726.pdf) |
| 2 | Agency spend | €825 M of paramedical agency staff in 2023: 830,000 missions averaging 2.3 days | [RALFSS 2025](https://www.vie-publique.fr/files/rapport/pdf/298726.pdf) |
| 3 | No automatic time tracking | Carcassonne: "Depuis 2018, aucun dispositif automatique… Le décompte était effectué par les services via des tableurs, augmentant la charge de travail des cadres". Villeneuve-sur-Lot: badges "sans aucun lien avec le logiciel de suivi du temps de travail" *[snippet]*. Argentan: recommended to "instaurer un contrôle automatisé" *[snippet]* | [CRC Occitanie 2025](https://www.ccomptes.fr/sites/default/files/2025-06/OCR2025-22.pdf); [CRC N-A](https://www.ccomptes.fr/system/files/2023-07/NAR2023-056.pdf); [CRC Normandie](https://www.ccomptes.fr/sites/default/files/2023-12/NDR2023-36.pdf) |
| 4 | Medical time not known | "ni connu ni suivi". 40 % of hospitals have no system for doctors' working time; only 19 % of doctors could state their weekly obligation *[secondary]* | [IGAS-IGF 2026](https://www.igas.gouv.fr/sites/igas/files/2026-08/Rapport%20IGAS-IGF%20Temps%20de%20travail%20des%20m%C3%A9decins%20-%20introduction%20et%20propositions%20%282026%29.pdf); [Acteurs publics 2026](https://acteurspublics.fr/articles/hopitaux-publics-le-temps-de-travail-des-medecins-fait-lobjet-dun-pilotage-defaillant/) |
| 4 | Interns' time entered by hand | Time-tracking tools (GTA Médical, GTMED, Chronos…) are seen as "une tâche administrative supplémentaire". At CHU Caen only about 50 interns filled theirs in | [AN n° 3294](https://www.assemblee-nationale.fr/dyn/docs/RINFANR5L17B3294.raw) |
| 4 | Rosters not validated | Le Havre: "absence de validation des tableaux de service par les médecins". More than 230 doctors were paid TTA in 2022 | [CRC Normandie Le Havre](https://www.ccomptes.fr/sites/default/files/2024-04/NDR2024-09.pdf) |
| 5 | Basic HR data cannot be produced | Vacant posts and beds closed for lack of staff "ne sont pas recensés au niveau national". The SIRH (HR information-system) fragmentation "favorise les remontées manuelles" | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf); [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf) |

**Reported AI result.** AI planning "réduirait de 50 % à 70 %" cadre planning time, and CHU Brest reports a 50 % reduction with Hopia. This is *vendor/hospital-reported*, quoted without method in the IGF-IGAS annex ([IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf)).

**(c) Who carries the burden.**
- Cadres de santé (ward nurse managers).
- Pôle managers.
- HR and medical-affairs staff.
- Interns.
- Administrative staff who rebuild rosters after the fact.

**(d) Evidence gaps.**
- No measured roster hours.
- No same-day replacement call sequence measured.
- No named-hospital results for replacement apps (Hublo-type).

### 2.16 Bed management and nursing direction (direction des soins)

**(a) Process (R).**
1. Wards declare available and expected beds at fixed hours. Lariboisière's service project asks for declarations at 9:00, 13:00 and 17:00 ([CRC Lariboisière](https://www.ccomptes.fr/sites/default/files/2024-10/IDR2024-34_0.pdf)).
2. The ED announces its waiting patients each morning.
3. The bed manager does a round of phone calls.
4. The ROR and the ARS tool are updated.
5. Tension cell or "hôpital en tension" plan.
6. Bed-blocker review with social workers.

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 1 | Bed status declared, not derived | 48 % of hospitals do not update bed status continuously; 48 % of doctors do not use the tool. Lariboisière: the ARS tool "repose encore sur des saisies manuelles qui constituent un frein", and bed-search time is "pas mesuré" | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf); [CRC Lariboisière](https://www.ccomptes.fr/sites/default/files/2024-10/IDR2024-34_0.pdf) |
| 2–3 | Weekday-only cells; no view of planned admissions | 69 % of bed cells are closed at weekends; 30 % of bed managers do not know the next day's planned admissions. About €100 M were delegated in 2020–22 and the obligation had to be restated in 2023 | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf) |
| 3 | Directors of nursing burdened | Bed and downstream search is a daily irritant for 51 % of directors of nursing | [Claris 2020](https://www.vie-publique.fr/files/rapport/pdf/274692.pdf) |
| 4 | ROR fed by hand | See 2.4 and 2.2. Data are "soit encore saisies manuellement… soit communiquées automatiquement par des logiciels de gestion des lits". The ROR has been mandatory since decree 2023-1376 | [Cour des comptes 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf) |
| Capacity | Beds closed for lack of staff | Non-operational beds at CHU Grenoble rose from 7 % to 14 % (2018–23). AP-HM had 11 % of beds closed and HCL 15 % | [CRC ARA 2025](https://www.ccomptes.fr/sites/default/files/2025-03/ARA202486.pdf); [RALFSS 2024](https://web.archive.org/web/20240814111925/https://www.ccomptes.fr/sites/default/files/2024-05/20240529-Ralfss-2024-Reduction-nombre-lits-hopital.pdf) |
| Workload | No measure of care workload | National work on a care-workload measure "n'ont pas abouti". The Sénat asks for an alert when the patient-per-nurse ratio passes a threshold. Legal nurse ratios are due on 1 January 2027 | [RALFSS 2024](https://web.archive.org/web/20240814111925/https://www.ccomptes.fr/sites/default/files/2024-05/20240529-Ralfss-2024-Reduction-nombre-lits-hopital.pdf); [Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-124.html); [FHF](https://www.fhf.fr/expertises/ressources-humaines/personnel-non-medical/creation-de-ratios-de-soignants-par-patient-hospitalise) |

**Older evidence that tools help.** In 2017 the ANAP bed-management programme (159 establishments) reported 28 % fewer night stretcher-beds and **16 % fewer FTE devoted to bed search** (*pre-2019*, [Sénat r16-685](https://www.senat.fr/rap/r16-685/r16-685_mono.html)).

**(c) Who carries the burden.**
- Bed managers.
- Directors of nursing.
- Cadres de santé.
- ED physicians.
- Geriatricians and internists who walk to the ED every morning (Lariboisière).

**(d) Evidence gaps.**
- No measured outcome for any bed-management software after 2019.
- No census of bed cells.

### 2.17 Quality, risk and regulatory reporting

**(a) Process.**
1. **Certification.** A 3–5-day visit every 4 years, prepared through the HAS platform Calista.
2. **IQSS quality indicators.** About 80 % are measured by manually re-reading patient records, up to **70 records per indicator** drawn by the Alice tool.
3. **Serious adverse events (EIGS).** Two-part declaration: part 1 immediately, part 2 within 3 months.
4. **e-Satis** patient survey.
5. **Nosocomial-infection reports** (e-SIN).
6. **SAE annual survey**, PMSI, ROR, plus ad-hoc ARS/ministry tables.

Sources for steps 1–4: [Cour des comptes qualité 2026](https://www.vie-publique.fr/files/rapport/pdf/303029.pdf).

**(b) Problems.**

| Step | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| 2 | Too many indicators, collected by hand | More than 350 indicators, "trop nombreux". HAS checked 302,143 audited records (2019). IGAS asks for automated collection "quitte à… une perte d'information" | [Cour des comptes 2026](https://www.vie-publique.fr/files/rapport/pdf/303029.pdf); [IGAS qualité 2024](https://www.vie-publique.fr/files/rapport/pdf/294800.pdf) |
| 2 | Discharge-letter indicator drives double writing | The certification criteria "peut conduire… à rédiger une seconde lettre plus complète" | [Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-1_mono.html) |
| 3 | Massive under-declaration | Fewer than 7,200 EIGS declared in 2024 against 160,000–375,000 estimated. AP-HP sent ~203 against 15,080–35,400 expected. The portal is "peu intuitif". More than 26 % of establishments fail the 6th-cycle imperative criterion on adverse-event reporting *[secondary]* | [Cour des comptes 2026](https://www.vie-publique.fr/files/rapport/pdf/303029.pdf); [Weka 2026](https://www.weka.fr/actualite/?p=210382) |
| 3 | ED events routed upwards by word of mouth | Lariboisière ED: 0–2 EIGS a year; teams "en référer directement à l'encadrement supérieur", who write the report | [CRC Lariboisière](https://www.ccomptes.fr/sites/default/files/2024-10/IDR2024-34_0.pdf) |
| 4 | Paper questionnaires keyed by hand | Paper exit questionnaires "nécessitent… un traitement manuel chronophage" | [Cour des comptes 2026](https://www.vie-publique.fr/files/rapport/pdf/303029.pdf) |
| 6 | Reporting volume | "Plus de 200 demandes de reporting ou de consignes" in 220 working days (union estimate). Tables come with "un mode d'emploi inexistant ou partiel". The 2022 instruction itself created new monthly hand-kept tables | [Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-121.html); [Instruction 10 July 2022](https://fhf.fr/sites/default/files/2022-09/instruction%20du%2010%20juillet%202022-%20mesures%20Braun.pdf) |
| 1 | Overlapping evaluators | HAS, Cofrac, Agence de la biomédecine, Hcéres. The Sénat asks for a single coordinated visit | [Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-1_mono.html) |

**Direction of official recommendations.**
- The Cour des comptes recommends "systématisant leur production, à partir notamment des bases médico-administratives" (recommendation 4).
- ATIH plans tools "permettant de récupérer les informations directement dans les systèmes d'information" ([ATIH COP 2023-2027](https://atih.sante.fr/sites/default/files/public/content/2196/atih_cop_2023_2027_0.pdf)).

**(c) Who carries the burden.**
- Quality staff.
- Senior nurse managers: they write EIGS reports.
- Nurses: 44 % of incident reports at Lariboisière.
- Directors and deputy directors: surveys.
- Clinicians: record audits.

**(d) Evidence gaps.**
- No official count of the surveys and returns a hospital must complete.
- No time per IQSS campaign or per certification.

### 2.18 IT (DSI) and purchasing/logistics

**(a) Process (R).**
- *IT.* Accounts are created per application unless identity management is automated. Grenoble's HPliance tool, fed from HR twice a day, covers 45 of 383 applications. Tickets are handled in GLPI. Interfaces are maintained between the patient-administration module (GAM), the DPI, HR and finance.
- *Purchasing.* Need → GHT contract → order → delivery note → three-way matching of note, invoice and contract price → payment. Grenoble runs this chain for pharmacy ([CRC ARA 2025](https://www.ccomptes.fr/sites/default/files/2025-03/ARA202486.pdf)).
- *Ward logistics* (two-bin stock, meals, equipment) is mostly done by nurses and care assistants or by new "logisticien d'étage" (floor logistician) posts.

**(b) Problems.**

| Area | Problem | Figure / case (tag) | Source |
|---|---|---|---|
| IT | Obsolete systems; no owners | Grenoble: Windows Server 2008 runs ~60 applications; 35 applications have no owner; "de nombreux postes avec des sessions ouvertes". Lannion: a physician workstation still on Windows XP and no leaver procedure | [CRC ARA 2025](https://www.ccomptes.fr/sites/default/files/2025-03/ARA202486.pdf); [CRC Bretagne Lannion](https://www.ccomptes.fr/sites/default/files/2024-07/BRR2024-16.pdf) |
| IT | Migrations without process mapping | The Villeneuve-Saint-Georges Orbis migration was "n'a été précédée ni d'une identification des processus métier". Billing delays degraded after software changes at Le Havre and Lariboisière | [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf) |
| IT | Low spending; slow convergence | IT is 1.7 % of budgets *[secondary]*. IGAS (2019) put a single GHT patient record "5 à 10 ans" away. IGF-IGAS calls for national convergence of GAM, finance (GEF) and HR (GRH) software | [Banque des territoires](https://www.banquedesterritoires.fr/cybersecurite-des-etablissements-de-sante-une-reponse-tardive-et-incomplete-juge-la-cour-des); [IGAS GHT 2019](https://www.vie-publique.fr/files/rapport/pdf/273284.pdf); [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf) |
| IT | Requests outside the ticketing tool | Fougères: 40 % of IT requests never entered in GLPI (2022) | [CRC Bretagne Fougères](https://www.ccomptes.fr/sites/default/files/2023-10/BRR2023-27.pdf) |
| Purchasing | Late payment | 63.4 days on average against the 50-day legal limit (2024). Carcassonne: 161 days (2023) | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf); [CRC Occitanie 2025](https://www.ccomptes.fr/sites/default/files/2025-06/OCR2025-22.pdf) |
| Purchasing | Excel and broken controls | A GHT purchasing plan run in Excel. Le Havre: "abandon des vérifications des écarts d'inventaire", irregular follow-up of undelivered orders | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf); [CRC Normandie Le Havre](https://www.ccomptes.fr/sites/default/files/2024-04/NDR2024-09.pdf) |
| Stock | Excess, uninventoried stock | 40–100 days of stock against a 28-day norm; ward stocks not inventoried; €490 M of cash locked | [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf) |
| Logistics | Nurses doing stock work | At CHU Bordeaux, logisticians reduced stock-outs (602 respondents). "Les infirmières disent qu'elles n'ont pas choisi ce métier pour gérer du matériel" (qualitative) | [Infirmiers.com 2026](https://www.infirmiers.com/profession-ide/quand-la-logistique-booste-la-qualite-de-vie-au-travail) |

**What works.** At Grenoble, processing delivery notes within 48 h earned more than €1.3 M of supplier credit notes in 2023 ([CRC ARA 2025](https://www.ccomptes.fr/sites/default/files/2025-03/ARA202486.pdf)).

**(c) Who carries the burden.**
- DSI and GHT IT teams.
- On-call technicians.
- Invoice liquidators.
- Reception agents.
- Nurses: stock.

**(d) Evidence gaps.**
- No count of interfaces per hospital.
- No time to create a newcomer's accounts.
- No data on biomedical maintenance (GMAO).
- Equipment-search time claims are *vendor*.

---

## 3. Role by role: who pays the administrative tax

The pattern is consistent: the **most senior or most clinical person available** carries data between systems. Interns, nurses and cadres absorb what missing secretaries, interfaces and owners leave behind.

| Role | Most wasteful repetitive tasks | Evidence (tag, year) |
|---|---|---|
| Emergency physician | Bed search by phone; specialist opinions by phone with reminders; typing discharge letters and certificates; double coding (RPU + billing) | 23 % of admissions need calls to several wards ([DREES 2026](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2026-06/ER1373_Urgences_Dur%C3%A9es_%C3%A9tapes.pdf)); 87.1 % of opinions requested by phone ([GHICL 2020](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2020/2020LILUM323.pdf)); "two thirds of my time" on beds is a single testimony ([Cour 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf)) |
| Ward physician (senior) | Validating typed letters; medical part of ViaTrajectoire; coding where it is decentralised; re-reading dictations | Colmar: validation queue of 2–3 months (press, 2024); "Pourquoi va-t-on passer du temps à relire des comptes rendus" ([Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-124.html)) |
| Intern / extern | Secretarial work, bed search, carrying samples, coordination calls, coding, faxing, acting as porter; entering their own time sheets | "glissement caractérisé"; 59 h/week; the 2/3 admin vs 1/3 care ratio is an opinion only ([AN n° 3294, 2026](https://www.assemblee-nationale.fr/dyn/docs/RINFANR5L17B3294.raw)); 41 % of time on extra-medical tasks (union survey, *[secondary]*) |
| Ward nurse (IDE) | Handovers, admission and discharge paperwork, supplies, carrying samples, preparing drugs while interrupted, phoning transport and HAD, double charting | "Plus de 50 %" of time, 57 % at CHU Bordeaux in 2021 ([RALFSS 2024](https://web.archive.org/web/20240814111925/https://www.ccomptes.fr/sites/default/files/2024-05/20240529-Ralfss-2024-Reduction-nombre-lits-hopital.pdf)); 25 % of nurse time on data entry is an OECD figure, *international* ([Sénat 2024](https://www.senat.fr/rap/r23-611/r23-611_mono.html)); 71 % lack time for patients ([Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-1_mono.html)) |
| IOA (triage nurse) | Re-typing pre-hospital data; registering patients when no clerk is present; re-evaluating manually with no alarms | Hyères ([IGAS 2024](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf)); SFMU: administrative reception "ne devrait donc pas être pris en charge par l'IOA" ([SFMU 2020](https://www.sfmu.org/upload/referentielsSFMU/IOA_r%C3%A9f%C3%A9rentiel_SFMU2020.pdf)) |
| Care assistant (AS) | Registering ED patients without training; walking orders to the EFS (national blood service); belongings inventories; meal orders | Lariboisière ([CRC 2024](https://www.ccomptes.fr/sites/default/files/2024-10/IDR2024-34_0.pdf)); Toulouse ([CHU Toulouse 2022](https://www.occitanie.ars.sante.fr/media/97436/download?inline)) |
| Cadre de santé (ward nurse manager) | Rosters in spreadsheets; same-day replacements by phone; declaring free beds; counting overtime | "Plus de 50 %" of time on rosters (ANAP, declarative); absenteeism an irritant for 60 % ([Claris 2020](https://www.vie-publique.fr/files/rapport/pdf/274692.pdf)); Carcassonne spreadsheets ([CRC 2025](https://www.ccomptes.fr/sites/default/files/2025-06/OCR2025-22.pdf)) |
| Director of nursing / bed manager | Searching for beds and downstream places; filling tables 4 times a day; feeding the ROR (national directory of care capacity) | 51 % cite bed search as an irritant ([Claris 2020](https://www.vie-publique.fr/files/rapport/pdf/274692.pdf)); Hyères ([IGAS 2024](https://igas.gouv.fr/sites/igas/files/2024-12/Rapport%20Igas%20-%20CH%20Hy%C3%A8res_2.pdf)) |
| Social worker | Assessments; social part of ViaTrajectoire; setting up home help by phone; chasing replies | 42 % of medical days beyond the expected stay are spent waiting for home help ([ARS PdL](https://www.pays-de-la-loire.ars.sante.fr/media/134974/download)); 0.5 FTE for a whole post-ED unit (Lille, 2020) |
| Medical secretary | Phone (46 % of calls unanswered); typing; scanning; teleradiology files; patient record-access requests | [Cour 2019](https://www.vie-publique.fr/files/rapport/pdf/194000767.pdf); [ASNR 2025](https://www.asnr.fr/sites/asnr/files/2025-10/Etude-sur-la-pratique-de-la-t%C3%A9l%C3%A9radiologie-Perspectives-et-enjeux-de-radioprotection.pdf) |
| Admission / billing clerk | Re-keying identity and insurance rights; correcting rejected invoices; matching overpayments; printing payment notices | [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf); [IGF-IGAS 2025](https://www.vie-publique.fr/files/rapport/pdf/302136.pdf) |
| TIM (coding technician) / DIM physician | Extracting data from applications with no interface; pre-coding without the reports; external T2A controls | [CRC IdF 2024](https://www.ccomptes.fr/sites/default/files/2024-11/IDR2024-37.pdf); [CRC Normandie](https://www.ccomptes.fr/sites/default/files/2024-04/NDR2024-09.pdf) |
| Pharmacist / pharmacy student | Medication reconciliation (about 1 h per patient); correcting errors caused by software (23 % of ED pharmacist corrections, *[secondary]*) | [HAS 2020](https://www.has-sante.fr/upload/docs/application/pdf/2021-06/evaluation_de_l_implementation_ctm.pdf); [Vidal 2026](https://www.vidal.fr/actualites/37629-le-role-du-pharmacien-aux-urgences-se-renforce.html) |
| Theatre nurse (IBODE) / theatre manager | Coordinating the safety checklist; sticking and keying implant labels; re-ordering material when an operation is reprogrammed | [CHU Besançon 2024](https://bourgogne-franche-comte.ars.sante.fr/system/files/2024-12/12_CHU_Besancon_intervent1_journee_ARS-BFC_10dec24.pdf); [Verdun 2022](https://hal.univ-lorraine.fr/hal-04042649/document) |
| ICU nurse / intensivist | Transcribing monitor data by hand; feeding the ROR; arranging transfers by phone; refusal registers | [Cour des comptes 2021](https://www.senat.fr/rap/r20-841/r20-8411.pdf) |
| Psychiatrist / director's office | Certificates against hour-level legal deadlines; registers; referrals to the judge | [CGLPL 2024](https://www.vie-publique.fr/files/rapport/pdf/299425.pdf); [CDSP 92](https://www.iledefrance.ars.sante.fr/media/157161/download) |
| Directors / quality staff | 200+ reporting requests a year (union estimate); calls for projects; certification; EIGS (serious adverse event) forms | [Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-121.html); [Claris 2020](https://www.vie-publique.fr/files/rapport/pdf/274692.pdf) |

---

## 4. The solutions plan: one record, many agents, humans signing

### 4.1 Design rules drawn from the evidence

1. **Capture once, at the source** (record, device or national teleservice), and generate every downstream artefact from it: RPU, PMSI pre-coding, ROR, lettre de liaison, ViaTrajectoire, CS8, regulatory tables, certificates.
2. **Model every waiting state as a tracked object** with an owner, a deadline and an escalation. Examples: a bed request, a specialist opinion, a pending result, an operation to reprogram, an involuntary-care certificate.
   - Inspectors criticise workflow logic (ownership, actionable alerts, audit trail, accounts for every actor), not screens.
   - Display-only tools fail. The Optimum screen at CHU Lille showed no difference in a randomised trial ([Lille 2022](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2022/2022ULILM031.pdf)). 48 % of doctors do not use the bed tools where they exist ([Cour 2024](https://www.vie-publique.fr/files/rapport/pdf/296200.pdf)).
3. **Agents propose, humans validate.** No agent writes to the record or sends a document without a named professional's validation, as HAS and the Sénat require ("no complete delegation of important decisions").
4. **Stay on the administrative and organisational side of the MDR line.** No triage, dosing, diagnosis or clinical prediction.
5. **Measure time from timestamps, not surveys.** This creates the evidence the reports lack.

### 4.2 Legal and safety frame (applies to every feature)

- **HAS-CNIL guide "IA en contexte de soins" (November 2026).** For AI-drafted documents it requires:
  - patient information at three levels;
  - a standard mention on the document: "établi(e) avec l'assistance du système d'intelligence artificielle [Nom, Version], validé(e) par le Dr [Nom]";
  - validation by a professional **who took part in the encounter**. The final guide gives "la secrétaire médicale ou le professionnel de santé" as examples. The February 2026 consultation draft had instead excluded validation by an absent secretary, so the platform must record who was present;
  - for transcription: the patient's agreement to recording, traced, and **deletion of raw recordings once the transcription is validated**;
  - logging of AI outputs, with specific marking;
  - for the deployer: AI governance, a map of AI systems in use, a usage charter, a DPIA, HDS-certified hosting when a third party hosts health data, and an incident circuit.
  - Sources: [guide](https://www.cnil.fr/sites/default/files/2026-11/guide_ia_en_contexte_de_soin.pdf); [synthesis](https://www.has-sante.fr/upload/docs/application/pdf/2026-11/dir2/ia_contexte_soins_has_cnil_synthese.pdf)
- **AI Act.**
  - The national strategy states that tools for process optimisation, transcription or report generation "ne sont pas nécessairement des DMN, mais peuvent être soumis aux exigences du RIA, au titre de l'annexe III" ([Stratégie IA 2025-2028](https://health-data-hub.fr/sites/default/files/2025-12/strategie_donnees_de_sante_ia-2_0.pdf)).
  - Keep the intended purpose administrative. AI literacy (art. 4) and transparency (art. 50) apply in any case.
  - The Digital Omnibus postponement of high-risk obligations to December 2027 and August 2028 is reported but must be verified in the Official Journal ([EP legislative train](https://www.europarl.europa.eu/legislative-train/package-digital-package/file-digital-omnibus-on-ai)).
  - Open question: whether automated checks of admission eligibility touch Annex III point 5.
- **MDR (Medical Device Regulation).**
  - Triage support, dosing and clinical prediction would likely be class IIa or higher under Rule 11, which means a notified body and high-risk AI ([MDCG 2025-6](https://health.ec.europa.eu/latest-updates/mdcg-2025-6-faq-interplay-between-medical-devices-regulation-vitro-diagnostic-medical-devices-2025-06-19_en)). These functions are excluded.
  - Deterministic deadline and completeness checks are not clinical decision support. Document the intended-purpose qualification anyway; the G_NIUS classification service is promised by end 2026.
- **Hosting, identity and access.**
  - On-premises hosting or HDS v2 hosting; v1.1 certificates have been invalid since 16 May 2026 ([ANS](https://esante.gouv.fr/faq/comment-sorganise-la-transition-avec-la-nouvelle-version-du-referentiel)).
  - Self-hosted Mistral weights with no network egress.
  - Pro Santé Connect for professional login.
  - Access limited to the care team (CSP L1110-4).
  - A qualified INS (national health identifier) before any data exchange ([ANS RNIV](https://esante.gouv.fr/espace_documentation/identite-nationale-de-sante/2-mise-en-oeuvre-de-lidentitovigilance-dans-les-etablissements-de-sante/actual)).
  - Hyères shows why logged access review matters: staff not involved in the care opened the record many times.
- **Model risk.**
  - Identity, allergies and medications must come from structured data, never from generation.
  - A preprint audit (August 2026) found failures in 31.3 % of notes from three commercial AI scribes, clustered in allergies, medications and patient identity ([arXiv 2608.31017](https://arxiv.org/abs/2608.31017), preprint).
  - No French benchmark of faithfulness exists.
- **Degraded mode.**
  - In 2025, 38 % of reported incidents forced degraded mode or interrupted care, and 49 % of the affected structures went back to paper ([CERT Santé 2025](https://esante.gouv.fr/sites/default/files/media/document/ANS_CERTSante_Rapport_Public_Observatoire_Signalements_ISSIS_2025_VF_1.pdf)).
  - Every workflow needs a printable state and a path to re-enter data after recovery.

### 4.3 Feature plan by department

**Status vs the current proof-of-concept (PoC):**
- **HAS**: already built;
- **PART**: partly built;
- **NEW**: to build.

Every expected effect is a **hypothesis to measure in a pilot, not a claim**.

#### Urgences

| Feature | Step / problem fixed | Expected effect (to measure) | Human validation | Constraint | Priority | Status |
|---|---|---|---|---|---|---|
| Single identity at the door: Carte Vitale/INSi, provisional identity as a first-class object, duplicate-merge worklist, rights pre-check (CDRi) at ED registration, nights included | Step 2: untrained desk staff, duplicates, 80 % of unpaid receivables | Rejected invoices (CDRi benchmark 3.59 → 1.29 %); duplicate rate; share of ED visits with valid rights and address | Identity-vigilance cell validates merges | RNIV; INS qualification needs an ID document check | P1 | HAS (extension to the ED night circuit: PART) |
| Pre-hospital intake: SAMU/SMUR/fire-crew data imported into a draft triage note; discrepancies flagged ("7 symptoms vs 2") | Steps 1–3: information lost | Share of pre-hospital items carried over; minutes from registration to triage | IOA confirms each item | Deterministic mapping; LLM extraction from scanned sheets only as a proposal | P2 | NEW (HL7 / Hub Santé connector simulated: PART) |
| Board with an automatic patient owner and re-evaluation timers per triage level; escalation when a deadline passes | Step 4: Hyères had no owner and alarms that triggered nothing | Share of patients with an owner within X min; re-evaluations done on time | Referent doctor assigns or overrides | Timers follow the hospital's own protocol; the FRENCH triage score is entered by the nurse, **no AI triage** (MDR) | P1 | PART (board and IOA triage exist; owner and timers NEW) |
| Specialist-opinion object: structured request with timestamp and reminder; the specialist writes the answer, or it is transcribed and signed | Step 5: phone queue, 52.5 % of opinions unwritten | Median request-to-answer time; share written; calls per opinion | Specialist signs | Secure messaging, no WhatsApp | P1 | NEW (clinical items exist: PART) |
| Worklist of pending results and sample tracking (courier status, results available but not yet seen) | Step 5: Hyères courier; results sit in another application | Delay from result available to result seen | Doctor acknowledges | Interface with the lab system | P2 | NEW |
| Bed-request object: destination chosen from a hospital thesaurus (Poitiers model), allocated by the bed manager; calls and refusals logged with reasons | Step 7: long tail of multi-call searches | 9th-decile decision-to-bed time; calls per placement; nights on a stretcher | Bed manager validates | — | P1 | PART (bed requests validated by the bed manager exist; thesaurus and refusal log NEW) |
| RPU, billing codes and ROR all produced from one visit record, with consistency checks (Cour recommendations 8–10) | Steps 8–9: double coding | Share of RPUs with a usable reason for visit and exit mode (57 % baseline); CCMU/billing mismatches | DIM validates the coding | RPU v3 not yet finalised | P2 | NEW |
| ED discharge pack: GP letter, prescriptions, sick note, transport and certificates pre-filled; AI-drafted letter with citations | Step 8: incomplete letters, re-typing | Minutes to complete the pack; letter completeness against the record | Physician validates | HAS-CNIL mention; no AI on diagnoses | P1 | PART (the ward discharge agent exists; adapt it to the ED) |
| Psychiatric-hold legal clock started at the ED (see Psychiatry) | ED holds | — | — | — | P1 | NEW |
| Tension and reporting returns produced automatically from the board (ROR, tension declaration, stretcher counts) | Step 9: tables filled 4 times a day | Manual tables eliminated; ROR freshness | On-call cadre confirms | — | P2 | PART (ROR concepts exist) |

#### Inpatient wards and discharge

| Feature | Step / problem fixed | Expected effect (to measure) | Human validation | Constraint | Priority | Status |
|---|---|---|---|---|---|---|
| Forecast discharge date set at admission and updated daily; "medically fit" timestamp with coded delay reasons (exam, opinion, home help, SMR, judge) | Discharge step 1: Grand Est (56 % of delays are waits for exams), PACA (7.9 %) | Share of stays with a forecast date; share of discharges before noon; avoidable days by reason | Senior doctor sets the date | No prediction of clinical outcome | P1 | NEW |
| Discharge agent: bulletin de situation, Mistral-drafted lettre de liaison with cited sources and output checks, transport prescription, sick note, SMR request, sending via MSSanté and DMP | Discharge step 3: score of 66/100, letters dated late, validation queue of 2–3 months | Share of letters dated on the discharge day (a criterion that scores zero if missed); validation minutes; delay before the GP receives it | Physician validates before sending | HAS-CNIL mention; validator present at the encounter; medications and allergies from structured data | P1 | HAS |
| Single-channel sending with de-duplication (MSSanté first, post only as a fallback) | Roubaix duplicates | Letters per GP per stay | — | — | P2 | PART |
| ViaTrajectoire request pre-filled from the record (medical and social parts), replies tracked, cap on parallel requests | Complex step 4: "plusieurs dizaines" of requests per patient | Minutes per request; requests per patient; delay from request to admission | Doctor signs the medical part, social worker the social part | ViaTrajectoire interface | P1 | PART (SMR request exists) |
| Checklist and worklist for discharge home (APA, home help, SSIAD, PRADO, equipment); HAD request pack (prescriptions, RCP report, liaison sheets) | Complex step 5: 42 % of days waiting for home help; Nantes assembles packs by hand | Days from medically fit to exit | Coordinator | — | P2 | NEW |
| Ask once at admission: personne de confiance, advance directives and usual treatment carried over from previous stays or the DMP; staff confirm instead of re-asking | Admission steps 3–9: the same data captured three times | Re-asks per patient; minutes per reconciliation | Nurse or pharmacist confirms | DMP data require a qualified INS | P2 | PART (per-field provenance and documents exist) |
| Death pack: CertDc link, log of the call to the family, belongings inventory, declaration forms pre-filled | Death on the ward | Electronic certification rate | Doctor certifies | Paper fallback where the commune is not connected | P3 | NEW |

#### Surgery, theatre, ambulatory and sterilisation

| Feature | Step / problem fixed | Expected effect | Human validation | Constraint | Priority | Status |
|---|---|---|---|---|---|---|
| Structured programming request with a "waiting for result" state. **Reprogramming creates a new programming cloned from the cancelled one** and re-triggers the material order, anticoagulant instruction, anaesthesia re-validation and patient notification | Pre-op steps 3–5: 215 events, 198 avoidable | Cancellations; reprogramming events; missing-device incidents | Surgeon and anaesthetist confirm | HAS SSP 2025 requirements | P1 | NEW |
| Patient reminders with acknowledgement: SMS at D-3 and D-1 on fasting and stopping or resuming treatment | Orthorisq: 124 cases of treatment not stopped | Day-of-surgery cancellations | Nurse reviews reminders not acknowledged | Message content validated by the anaesthetist | P1 | NEW |
| Theatre indicators computed automatically from timestamps: opening, occupancy, overrun, late start, early finish | Carcassonne and Villeneuve-Saint-Georges could not produce them | Indicators available every month | Theatre manager | — | P2 | NEW |
| Implant (DMI) scan to record: one barcode scan feeds the record, the implant card, the reorder and billing | Verdun: 25 % keying errors | Error rate; manual filing eliminated | IBODE | — | P2 | NEW |
| Sterilisation link: incomplete-tray status visible in the operating programme | Timone: 27 % of trays complete | Second instrument sets opened | Sterilisation agent | — | P3 | NEW |
| Ambulatory discharge on a prescribed score, with the operator's remote e-signature | Ambulatory step 5: patients waiting for the operator | Minutes from post-op snack to exit | Operator signs | HAS: a score-based discharge must be a medical prescription | P2 | NEW |

#### Critical care

| Feature | Step / problem fixed | Expected effect | Human validation | Constraint | Priority | Status |
|---|---|---|---|---|---|---|
| Device-to-record feed: monitor data validated by the nurse instead of re-typed | Step 1: manual transcription in 122 of 374 establishments | Transcription minutes | Nurse validates | Connected-device events are signed | P3 | PART (connected-bed fleet exists) |
| ROR critical-care availability derived from bed status, with no manual entry | Step 4: Angers needed 3 FTE | Manual ROR entries | Intensivist confirms | ROR interface | P1 | PART |
| Refusal register and transfer summary generated from the bed-request object and the record | Steps 5–6 | Register completeness | Intensivist | IGAS recommendation 7 | P2 | NEW |

#### Imaging, laboratory, pharmacy

| Feature | Step / problem fixed | Expected effect | Human validation | Constraint | Priority | Status |
|---|---|---|---|---|---|---|
| Structured imaging request (Rennes model, 9 clinical situations) with renal function, allergy and pregnancy taken from the record; teleradiology request generated once | Imaging steps 1–3: double entry, missing context | Re-entries; requests returned for clarification | Radiologist validates the protocol | No automated appropriateness decision (MDR risk) | P2 | NEW |
| Label and identity carried with every object (tube, blood-product order, transport order); blood-product orders sent electronically to the EFS | Lab steps 1–2 and transfusion steps 1–2: Toulouse case | Wrong-label incidents | Nurse checks at the bedside; mandatory transfusion controls stay manual | Transfusion controls are regulated (2021 instruction) | P2 | PART (labels from the record exist) |
| Reconciliation workspace: DMP, pharmacy record and previous stays pre-loaded; discharge medication section filled automatically; community pharmacist notified by MSSanté instead of fax | Pharmacy steps 1 and 8: only 35 % reconcile at discharge; fax | Minutes per reconciliation; share done at discharge | Pharmacist validates | No dosing advice (MDR) | P2 | NEW |
| Ward stock counted by scan; reorder proposals | Stock held 40–100 days and not inventoried | Days of stock | Logistician | — | P3 | NEW |

#### Brancardage and transport

| Feature | Step / problem fixed | Expected effect | Human validation | Constraint | Priority | Status |
|---|---|---|---|---|---|---|
| Porter task created from events (bed found → transport task), with timestamps and incident codes | ED exit: 10 % wait more than 4 h 10 | Minutes from request to pick-up | Dispatcher can override | — | P2 | PART (role-based task worklists exist) |
| Transport e-prescription with the correct RPPS number taken from Pro Santé Connect; ordering platform timestamping order, acceptance, promised and actual pick-up | Transport steps 1–4: 17 % electronic; RPPS wrong in two thirds of cases | Share electronic; pick-up delay; bed-hours lost | Doctor signs | SPEI authentication; neutral allocation between carriers (Cour) | P1 | PART (transport prescription exists) |

#### Outpatients, day hospital, maternity, psychiatry

| Feature | Step / problem fixed | Expected effect | Human validation | Constraint | Priority | Status |
|---|---|---|---|---|---|---|
| Outpatient front end: one entry point; online pre-admission with document upload; rights check; reminders with one-click cancellation and slot reuse; payment at checkout | Outpatient steps 1–3 and 6: 46 % of calls unanswered, 18.2 % no-shows | No-show rate; unanswered calls; share paid on site | Secretary | — | P2 | PART (rights pre-check exists) |
| Consultation letter drafted from the note, validated and sent the same day | Outpatient step 7 | Letter delay | Physician | HAS-CNIL | P2 | PART |
| RCP file generated from the record: RCP form, PPS and GP letter from one entry, with a completeness check before registration | Oncology steps 3 and 5: the same data written three times; files postponed | Files postponed; PPS sent to the GP | Oncologist | Interface with the regional cancer record (DCC) | P3 | NEW |
| "OK chimio" queue prepared in advance from incoming lab results (structured, not faxed) | Chemotherapy-day wait | Minutes from arrival to administration | Oncologist gives the go | No automated go decision | P3 | NEW |
| Birth data captured once, feeding the birth declaration, CS8, screening card and PMSI | Maternity: six separate supports | Fields re-keyed; CS8 completeness | Midwife | Civil-status rules | P3 | NEW |
| Structured in-utero transfer request, sent to several maternities at once, with live capacity | Transfers by fax | Time to acceptance | Obstetrician / SAMU | — | P3 | NEW |
| **Legal engine for involuntary care and isolation/restraint**: document checklist per admission mode; check that the author may sign; hour-level clocks with alerts before deadlines; court-referral file assembled; register derived from prescriptions (no second entry) | Psychiatry steps 1–9: 63 % of releases on procedural grounds at one site; back-dating | Procedural releases; late certificates; register-vs-prescription mismatches | Psychiatrist signs every certificate; director signs decisions | Deterministic legal rules; immutable timestamps prevent back-dating | P1 | NEW |

#### Admissions, DIM, HR, bed management, quality, IT

| Feature | Step / problem fixed | Expected effect | Human validation | Constraint | Priority | Status |
|---|---|---|---|---|---|---|
| Rights and billing pre-check agent (CDRi, ROC/FIDES readiness, findings and tasks); worklist of rejected invoices sorted by cause; payment at discharge | AFR chain steps 2 and 7–8 | Rejection rate against the contractual target; billing delay (ANAP target 30 days) | Billing clerk | FIDES/ROC specifications | P1 | HAS (rejection worklist and payment: NEW) |
| Coding-readiness check: each stay with a missing discharge or operative report is flagged; an evidence-linked stay record is exposed to the hospital's coding tool | DIM steps 1–3: Le Havre and Carcassonne backlogs | Uncoded RUM at month end; first-month exhaustiveness (95 % norm) | TIM / DIM code | T2A controls penalise unexplained upcoding, so every code links to evidence; ATIH public algorithm expected from 2027 | P2 | NEW |
| Rosters and time: rules engine for work cycles and rest; replacement-cascade worklist (pool → recall → overtime → agency) by push notification; actual time from badge or roster events; counters for medical time and additional working time (TTA) | HR steps 1–4: spreadsheets; doctors' time "ni connu ni suivi" | Cadre hours on rosters; time to find a replacement; data for the SAE | Cadre or medical affairs validates | Nurse ratios from 2027; staff acceptance of time capture | P2 | NEW (crowded market: integrate with Hublo-type tools) |
| Bed and flow board by floor and unit with ROR capacity concepts, turnaround measurement, bed picker on the floor plan and unit-based placement rights; plus BJML computed from history, weekend mode and a feed of planned admissions | Bed management steps 1–4 | ROR freshness; bed-turnaround gap; manual declarations eliminated | Bed manager | ROR obligation (decrees of 2023) | P1 | HAS (BJML, planned admissions, weekend mode: NEW) |
| Connected beds sending signed readiness events | Bed turnaround | Minutes from "left" to "available" | — | Devices carry no patient data | P2 | HAS (simulator) |
| Indicator factory: IQSS discharge-letter criteria, e-Satis triggers, theatre and billing indicators, SAE and ARS tables generated from timestamps and structured data | Quality steps 2 and 6: 70 records audited per indicator; 200+ requests a year | Indicators produced automatically; hours of manual audit | Quality manager signs | IGAS accepts some loss of information compared with manual audit | P2 | NEW |
| EIGS draft built from the timeline (audit log plus record); sent to the portal after validation | Quality step 3: under-declaration | Declarations per 1,000 days | Senior clinician and quality manager | The legal declaration stays a human act | P2 | NEW (tamper-evident audit log exists: PART) |
| Identity and access fed from HR, with leavers deprovisioned and break-the-glass access reviewed | IT: sessions left open, no leaver process | Orphan accounts | DSI | Pro Santé Connect; NIS2 / CaRE | P2 | PART (care-team access control and break-the-glass exist) |
| Degraded mode with a printable ward state | Cyberattacks, outages | Recovery time | DSI | — | P2 | PART (Turso replication) |

**Already built and reused by every feature above:**
- tamper-evident audit log;
- envelope encryption;
- role-based task worklists created by agents;
- simulated connectors (HL7v2, MSSanté, DMP, ROR, INSi);
- document generation (labels, consent forms, personne de confiance).

---

## 5. Roadmap and pilot metrics

### 5.1 Build order

**Phase 1 (0–6 months): close the loops the PoC already opens.**
- Complete the bed-request object: destination thesaurus, refusal log, weekend mode, planned-admissions feed, BJML, automatic ROR feed.
- Extend identity and rights capture to the ED night circuit.
- Add a forecast discharge date and a fit-for-discharge timestamp.
- Add an owner and re-evaluation timers for each ED patient.
- Build the specialist-opinion object.
- Build the **psychiatric legal-deadline engine**.

Each of these addresses a documented failure that has an official recommendation. The legal engine is deterministic, so it carries no AI risk, and its legal stakes are measurable.

**Phase 2 (6–12 months): capture once, produce many outputs.**
- ViaTrajectoire pre-fill and tracking, plus HAD and home-help packs.
- ED discharge pack.
- Transport e-prescription with ordering timestamps.
- Theatre reprogramming as a cloned programming, with patient reminders.
- RPU, billing and ROR produced from one visit.
- Coding-readiness check.
- First version of the indicator factory: discharge-letter criteria, theatre and billing indicators.

**Phase 3 (12–24 months): wider departments and deeper integration.**
- Structured imaging requests and single entry for teleradiology.
- Electronic blood-product orders.
- Medication-reconciliation workspace.
- Roster and time engine, or integration with an existing tool.
- RCP/PPS single entry.
- Birth data set.
- EIGS drafting.
- Voxtral dictation and ambient transcription, under the HAS-CNIL recording rules.

**Explicitly excluded:** AI triage scoring, clinical prediction, dosing and appropriateness decisions. These fall under MDR class IIa or higher, count as high-risk AI, and the evidence for them is weak.

### 5.2 What a pilot hospital must measure

Official reports contain almost no time-per-task measurements. A pilot's first deliverable is therefore a **baseline taken from timestamps before go-live**.

**Flow**
- Decision-to-bed time: median and 9th decile.
- Calls and refusals per placement.
- Nights spent on a stretcher.
- Bed "left → available" gap.
- Share of stays with a forecast discharge date.
- Share of discharges before noon.
- Days from fit-for-discharge to exit, by coded reason.

**Documents**
- Share of lettres de liaison dated on the discharge day.
- Age of the validation queue.
- Delay before the GP receives the letter.
- Minutes to complete the discharge pack.
- Letters sent per GP per stay.

**ED**
- Time from triage to a named owner.
- Re-evaluations done on time.
- Opinion request → answer time, and the share of answers written in the record.
- Result available → result seen.
- RPU exploitability.

**Revenue**
- Rejection rate by cause.
- Billing delay.
- Uncoded stays at month end.
- First-month PMSI exhaustiveness.
- Rate of duplicate identities created.
- Re-asks per patient.

**Legal and safety**
- Court releases on procedural grounds.
- Late certificates.
- EIGS declarations per 1,000 days.
- Reprogramming events.
- Wrong-label incidents.

**Workforce**
- Cadre minutes on rosters and replacements, taken from logs.
- Interns' administrative minutes, sampled.
- Interruptions, sampled by observation.

**AI quality**
- Physician edit distance on drafts.
- Output-check failures (numbers, drugs, allergies).
- Validation minutes per document.

Self-reported time can diverge sharply from measured time. A Québec evaluation found a perceived saving of 9 minutes per note against a measured reduction of 10 % ([IA-DocClin](https://extranet.santemonteregie.qc.ca/app/uploads/2026/02/rapportfinal_projeteval-iadocclin.pdf)). Capturing staff time also raises acceptability issues that the IGAS-IGF report does not address, so agree the metrics with staff representatives first.

---

## 6. Limits of this evidence

**Blocked sources**
- ccomptes.fr refused connections for most of the research. Many regional audit-chamber (CRC) findings are therefore search extracts (*[snippet]*): Amiens, Brest, Argentan, Villeneuve-sur-Lot, Maubeuge, Auch.
- The Cour des comptes' January 2025 report on cybersecurity and its July 2024 report on medical temporary staffing were not read in full.
- EHESP and DUMAS dissertations sit behind anti-bot walls. They include CHU Reims on bed-blockers, CHU Nantes on its UPSM, the HCL flow cell, and studies of admissions offices and secretariats. They are probably the richest process descriptions available.
- ANAP resource pages returned errors (401/503): secretariat benchmarks, the AFR (admission-billing-recovery) benchmark, bed-management guides and the review of transport platforms.
- Not read: the full Claris, Notat/Ségur and Braun reports, and the annexes of the IGAS-IGF 2026 report on working time.

**Secondary, vendor and testimony figures that must keep their label**
- The "50–70 % less planning time with AI" and "Brest −50 %" figures: vendor or hospital claims quoted without method by IGF-IGAS.
- CHU Lille's "30–50 %" less time on radiology reports.
- Nuance case studies: Saint-Joseph 80 % same-day; CHU Nantes median of 4–5 days.
- CHU Rennes fracture AI, −1 h 20 (press).
- HCL "3 h/day/24 beds": a 2009 measurement reused.
- Equipment-search claims (Zebra and other suppliers).
- The SFMU president's "two thirds of my time on beds": a single testimony.
- The interns' "two thirds / one third" split: an opinion.
- "200 requests in 220 days": a union estimate.
- ANAP's "plus de 50 %" of managers' time on rosters: declarative.

**Figures not to quote**
- **"Up to 40 % of doctors' and nurses' time on forms and double entry"**: an EY assertion in a sponsored survey article, not an official finding ([Acteurs publics 2025](https://acteurspublics.fr/articles/sondage-exclusif-pour-les-francais-les-hopitaux-souffrent-du-poids-des-taches-administratives/)). The same article's "42 reports calling for a choc de simplification" is also EY's.
- "Up to 80 %" of cadre time on rosters: unattributed.
- "40 % of TIM posts vacant": no original found.
- "35 % of practitioners' time": attributed to the FHF, unverified.
- "More than half of nurses' time is administrative": the Cour's term is "actions afférentes aux soins", which includes handovers and logistics.
- The OECD figure of 25 % of nurse time on data entry is international, not French.

**Structural limits**
- Many process sequences are reconstructions **(R)** built from cited facts.
- Several baselines predate 2019: Med'Rec 2015, HAS interruptions 2016, ANAP imaging 2010, Planipsy 2018.
- Regional coverage is uneven. PACA, Pays de la Loire, Grand Est and Île-de-France dominate.

**What a manual follow-up should read**
1. The full Cour des comptes PDFs:
   - urgences 2024, with annexes;
   - RALFSS 2026, chapters VII–VIII;
   - qualité 2026;
   - cybersecurity, January 2025.
2. The unread CRC reports listed above, plus HCL (ARA202256) and AP-HM (PAR2022-1470).
3. ANAP documents:
   - the 2019 AFR benchmark;
   - the secretariat tools;
   - "Organiser son bloc opératoire" (2024);
   - the 2019 review of transport platforms.
4. The annexes of the IGAS-IGF 2026 report on working time, which should contain the estimates of non-clinical time.
5. The EHESP dissertations on bed cells and admissions offices.
6. The evaluations of the two DGOS AI calls (planning and emergency), due 31 December 2026.
7. The national results of the 15 October 2026 survey on whether hospital days were appropriate.

---

## Conclusion

What stands out is not the size of the burden but its shape. Almost every documented failure sits **between** two systems or two people, not inside a task:
- the courier who has or has not passed;
- the specialist who answered by phone and wrote nothing;
- the reprogrammed operation that kept its date but lost its implant order;
- the certificate dated the day before;
- the bed nobody declared on Saturday.

Official remedies have so far mostly added people (bed managers, coordination nurses, floor logisticians) or added reports. The places that measurably improved removed a hand-off:
- Poitiers's thesaurus;
- Sevrey's legal clock;
- Grenoble's rights check at the front door;
- Verdun's barcode.

A platform that treats each hand-off as a tracked, owned object, and produces regulators' data as a by-product, is therefore aligned with what inspectors actually recommend, not merely plausible.

France also does not know how much clinician time administration consumes. The first hospital to measure it credibly, from timestamps, will hold evidence the State says it lacks. That evidence is what the IGAS-IGF 2026 proposal on digital tools and medical time, the DGOS AI-call evaluations and the HAS evaluation framework all ask for. Instrumentation should therefore ship with the first feature, not after the last.
