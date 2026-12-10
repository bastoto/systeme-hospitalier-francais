# Capture patient data once, automate everything downstream

French hospitals do not lack software. They run 80 to 300 separate applications each, and up to about 1,000 in the largest CHUs. The same patient identity, coverage data and stay facts are therefore re-captured at the admissions desk, at emergency triage, on the ward and again on every printed form. The administrative burden is a consolidation problem before it is an AI problem. The strongest proof-of-concept (PoC) is a sovereign platform built to become the hospital's system of record, able in time to replace the incumbent patient record (DPI) and patient-administration module (GAM), but adopted module by module while connectors keep it running alongside them. It holds one INS-qualified identity and one stay record, and generates everything else from them. That covers the pre-filled forms and documents, the admission rights pre-check, a drafted discharge letter (lettre de liaison) and a live bed-and-flow board, with self-hosted Mistral models used only where language must be read or written. This matters because the burden is real but thinly measured. Emergency physicians at CH Firminy spent under 40% of their time on purely clinical work. The discharge-letter quality score sits near 66/100 against an 80/100 target. Duplicate identities ran at 1.5% to 3.59% of patient bases. Billing has moved to direct, per-invoice flows where an admission error becomes an immediate rejection. The market is crowded in some slices (PMSI coding, inbound document integration, ambient scribes) and empty in the seams between applications. No product was found that consolidates demographics across non-interfaced software or pre-fills recurring administrative forms. Your connected-bed idea is worth building for, but not as a free/occupied button. French "beds" are closed for lack of staff, not furniture. The useful signals are "patient physically left" and "cleaning done", and these must reconcile with the DPI's admission and transfer movements and the national ROR (Répertoire Opérationnel des Ressources) capacity concepts. Most quantitative claims about AI savings in this space are vendor figures. Treat them as hypotheses that the PoC itself should measure.

## One patient, many applications: how French hospitals actually run

A French hospital information system (SIH) is a patchwork, not a platform. The Cour des comptes counted **80 to 300 process-specific applications per establishment and 518 at the Hospices Civils de Lyon** ([Cour des comptes 2016](https://www.ccomptes.fr/sites/default/files/EzPublish/20160920-rapport-securite-sociale-2016-modernisation-systemes-information-hospitaliers.pdf)). CHU de Brest runs about 180 applications ([CHU Brest](https://www.chu-brest.fr/nous-connaitre/en-ce-moment/lhopital-compte-180-applications-informatiques)). The CHU de Rouen IT department (DSI) manages 250 to 300 applications ([Solutions Numériques](https://www.solutions-numeriques.com/dossiers/securite-et-dossier-patient-les-cles-de-la-transformation-du-chu-de-rouen/)).

The DPI market is concentrated among a handful of vendors. Black Book's 2026 survey of 267 French hospital IT leaders profiles Dedalus (DxCare/ORBIS), Maincare (now Docaposte Santé), SIB (Sillage), Softway Medical and Cegedim, but publishes no market shares ([Black Book 2026](https://www.newswire.com/news/black-book-research-releases-france-state-of-acute-care-ehr-and-22733061)). Even a hospital with a single DPI still runs separate lab, imaging, pharmacy, theatre, HR, finance, PMSI coding, document-management and integration-engine (EAI) systems. Data moves between them through point-to-point interfaces that are billed separately.

Group-level convergence was legally due in 2021. The Cour des comptes found convergence across the territorial hospital groups (GHTs) "inaboutie" (incomplete) in 2020, with only 45% of GHTs even planning a single DPI ([Cour des comptes 2020](https://www.ccomptes.fr/system/files/2020-10/20201008-rapport-Groupements-hospitaliers-de-territoire.pdf)). It judged convergence still "très inégale" (very uneven) across the 136 GHTs in 2025 ([Le Monde Informatique](https://www.lemondeinformatique.fr/actualites/lire-la-cour-des-comptes-au-chevet-de-la-securite-des-etablissements-de-sante-95661.html)).

The patient journey reflects this fragmentation step by step.

**Admission.** AP-HP asks for photo ID and, unless pre-admission was completed online, the Carte Vitale (or attestation de droits) and the mutuelle card ([AP-HP](https://www.aphp.fr/vos-demarches)). Rights are checked online through CDR, or CDRi when built into hospital software, when the card is missing, which is common in emergencies ([SESAM-Vitale](https://www.sesam-vitale.fr/documents/20182/57112/CDR-support-information.pdf)). Admission is handled in a GAM module that is distinct from the DPI ([Cegedim](https://dicom-portail-sante2.cegedim.cloud/IMG/pdf/admission_en_mco_et_ssr-2.pdf)).

**Emergency department.** The ED adds a parallel chain: administrative registration, then nurse triage by the IOA (infirmier organisateur de l'accueil) on the FRENCH or CIMU scale ([SFMU](https://www.sfmu.org/upload/referentielsSFMU/IOA_r%C3%A9f%C3%A9rentiel_SFMU2020.pdf); [DREES](https://drees.solidarites-sante.gouv.fr/sites/default/files/2023-04/Questionnaire%20Structure.pdf)), then the medical record, then the emergency visit summary (RPU) sent nationally. That chain ran **21.3 million times in 2024 across 682 ED structures** ([DREES 2026](https://drees.solidarites-sante.gouv.fr/sites/default/files/2026-07/ES%202026%20-%20Fiche%2021%20-%20La%20m%C3%A9decine%20d%27urgence.pdf)).

**Identity.** Identity is regulated tightly. A patient's national health identifier (INS) must be "qualifiée" before it is attached to health data. Qualification means an INSi teleservice call plus a check against a strong ID document ([ARS Grand Est](https://www.grand-est.ars.sante.fr/media/128422/download)). It is governed by the national identity-vigilance framework, RNIV 1 and 2, both v2.0 dated December 2024 ([ANS RNIV 2](https://esante.gouv.fr/espace_documentation/identite-nationale-de-sante/2-mise-en-oeuvre-de-lidentitovigilance-dans-les-etablissements-de-sante/actual)). Even so, duplicates persist. One acute hospital measured **1.5%** of patients holding two or more identifiers ([ResearchGate](https://www.researchgate.net/publication/342977533_Identitovigilance_dans_un_hopital_aigu)). AP-HP counted **280,164 duplicates among 7.8 million identities (3.59%) in 2018** ([AP-HP CME](https://cme.aphp.fr/sites/default/files/CMEDoc/cme6fevrier2018_identitovigilance.pdf)). Every duplicate costs merge work and creates a safety risk.

**Discharge.** Discharge multiplies documents. The lettre de liaison is legally due on the day of discharge (CSP R1112-1-2). HAS scores it on 12 criteria, two of them eliminatory: the letter is found in the file, and it is dated the day of discharge ([HAS QLS MCO 2025](https://www.has-sante.fr/upload/docs/application/pdf/2025-01/iqss_2025_fiche_descriptive_qls_mco.pdf)). The national acute-care score rose only **from 56 to 66 out of 100, against an 80 target** ([ScienceDirect 2026](https://www.sciencedirect.com/science/article/pii/S295043332600176X)). Around that letter sit several other documents, each carrying the same header of identity, social-security number, address, GP and stay dates:

- the full hospital report (CRH) and the operative report (CRO);
- discharge prescriptions;
- sick-leave notices and work-accident certificates;
- transport prescriptions;
- the bulletin de situation (attestation of hospital stay).

That repeated header is the core duplicate-entry surface. This last point is an inference: no source counted documents per stay.

**National services.** The national rails exist, and a platform must plug into them rather than reinvent them. The minimum set in 2026 is:

- INSi (identity qualification);
- the DMP / Mon espace santé (shared record), which now holds **more than 420 million documents deposited in 2025, fed by 3,800 establishments** ([Assurance Maladie 2026](https://www.assurance-maladie.ameli.fr/sites/default/files/2026-01-29-cp-mon-espace-sante-quatre-ans.pdf));
- MSSanté secure messaging;
- Pro Santé Connect with CPS or e-CPS for professional login;
- the ROR (bed and service directory);
- the ordonnance numérique (e-prescription), rolling into hospitals in 2026–2027 ([Vidal](https://www.vidal.fr/infos-pratiques/telesante-prescription-electronique-id16556.html));
- the billing services CDRi, ROC and FIDES.

**Standards.** Internally, hospitals still speak HL7 v2 (IHE PAM for identity and patient movements). Document sharing uses CDA R2 and IHE XDS. The ANS doctrine says all CI-SIS interoperability specifications will eventually move to FHIR R4 ([ANS doctrine](https://esante.gouv.fr/doctrine/interoperabilite)), but the Ségur Vague 2 DPI requirements do not demand FHIR ([bob-le-developpeur, blog](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet)). The EU health data space regulation (EHDS) sets FHIR-based exchange formats with major obligations from 2029 ([application-sante-numerique.fr](https://application-sante-numerique.fr/developpement-application-sante/ci-sis-interoperabilite-fhir/)).

**Money.** The money flows constrain any newcomer. Ségur SONS funding is paid to vendors of referenced software and does not fund a change of software. Vague 2 hospital DPI referencing closed in 2026 with 28 DPIs referenced (blog source, above). HOP'EN 2 (2026–2028, about €103M in the December 2026 circular) will not fund usage targets met with a new solution that sits outside the GHT convergence plan ([Caducée](https://www.caducee.net/actualite-medicale/16887/hop-en-2-calendrier-2026-depots-et-preuves-a-securiser.html); [DSIH](https://dsih.fr/articles/6494/hopen-2-103-millions-deuros-pour-quelles-priorites-numeriques-a-lhopital)). These sums are modest next to the multi-million cost of a DPI replacement, so funding is not what decides the build-versus-overlay question (this point was revised after review; see the next section). HOP'EN 2's €41.4M regional envelope explicitly prioritises **emergency-department congestion and pathway management** and **staff working-time and scheduling** (DSIH, above), which is a funding hook for a flow module.

## Strategy: a system of record, adopted module by module

An earlier draft of this report concluded that a newcomer could only be a consolidation layer on top of incumbents, citing funding. That reasoning was weak and is revised here.

**Why a pure overlay is the wrong target.**
- Funding is not decisive. Ségur SONS caps of about €6.9k–106k per DPI (blog source) are small next to the cost of a replacement.
- Hospitals do replace core software. AP-HP moved to Dedalus Orbis, and GHT convergence, legally due since 2021, is unfinished: only 45% of GHTs planned a single DPI in 2020 ([Cour des comptes 2020](https://www.ccomptes.fr/system/files/2020-10/20201008-rapport-Groupements-hospitaliers-de-territoire.pdf)). Many choices are still open.
- A new entrant can be Ségur-referenced. 28 DPIs passed Vague 2; the 114 requirements and PASSI penetration test are a bar, not a closed door.
- An overlay contradicts the diagnosis. The problem is 80 to 300 non-communicating applications; a layer adds one more, depends on interfaces incumbents bill per flow and can slow, and leaves fragmentation in place.

**What genuinely constrains a newcomer.**
- Big-bang DPI switches cause months of disruption, and a sector hit by ransomware is risk-averse.
- Procurement runs through multi-year public tenders (UniHA, CAIH, RESAH) and GHT convergence plans.
- No hospital will drop its record system for an unproven product.

**Resulting strategy.** The platform is *architected* as a complete system of record (patient, stay, documents, beds, staff, billing) with its own FHIR R4 data model, designed to replace the DPI and GAM over time. It is *adopted* incrementally: connectors (HL7 v2 PAM, CDA/XDS, FHIR) let it run alongside incumbents from day one, a hospital starts with one module (identity and admissions, documents, or the bed board), and each module becomes the authoritative source for its domain as the legacy application it supersedes is switched off (the "strangler" pattern). The PoC demonstrates the whole platform as one application, with legacy connectors shown as a migration path rather than a dependency.

## Every stay feeds a financial and reporting machine

Administrative data in a French hospital is revenue data, so errors cost money as well as time. In acute care (MCO: medicine, surgery, obstetrics), every stay becomes a discharge summary (RSS). It is coded with CIM-10 diagnoses and CCAM procedures, grouped by the ATIH algorithm into a patient group (GHM) and priced as a tariffed stay group (GHS) that depends on severity and length of stay. Anonymised summaries go monthly to ATIH's e-PMSI platform, and that transmission is what triggers payment ([Cour des comptes 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)). The medical information department (DIM) is legally responsible for completeness and coding quality. The Cour notes that coding quality depends on how complete the patient record is, and that it is "très variable" (highly variable) between establishments (same source).

Activity-based tariffs (T2A) remain heavy even after reform. In 2019 they made up **81.4% of health-insurance revenue for for-profit clinics, 69.2% for non-profits and 59.2% for public hospitals**. The 2021 emergency-funding reform and quality bonuses (IFAQ) pushed the tariff share of MCO funding down from 77% to 71% (Cour des comptes 2023). The emergency reform also made the RPU a financial record: RPUs are the activity base for the population-based allocation and the per-patient flat fee ([ATIH](https://atih.sante.fr/sites/default/files/public/content/2500/document_technique_atih_dcq_urgences1.pdf)).

Controls are back. Assurance Maladie T2A controls fell from 411 establishments in 2008 to 124 in 2018. They were suspended in 2020, restarted in 2024–2025, and a new remote-control guide was issued on 25 June 2026 ([CNAM/FHF guide](https://www.fhf.fr/sites/default/files/2026-07/2026%2025%20Juin%20%20Guide%20Ctl%20Ext.pdf)). The 2024 campaign targeted comorbidity coding ([instruction 2024](https://emploi.fhf.fr/sites/default/files/2024-11/Instruction%20Contr%C3%B4les%20externes%20de%20la%20T2A%20campagne%202024.pdf)). Any coding tool must therefore link each code to evidence in the record, or the risk of overpayment sanctions rises.

Billing has moved upstream. FIDES (direct, invoice-by-invoice billing to Assurance Maladie) requires a **rejection rate below 8% before going live** ([FIDES guide](https://sante.gouv.fr/IMG/pdf/FIDES_-_Guide_de_preproduction_etablissements_et_editeurs_ACE_V0_9.pdf)). A DGOS SIMPHONIE deck shows a **0.1% rejection target**, scope unclear ([DGOS 2023](https://sante.gouv.fr/IMG/pdf/simphonie_reunion_editeurs_280323.pdf)). ROC, real-time tiers payant (third-party payment) with complementary insurers, is in general rollout, with an ANS implementation guide published in March 2025 ([ANS ROC](https://esante.gouv.fr/projets-nationaux/dispositif-roc)). With direct billing, a wrong coverage field typed at the front desk now produces an immediate rejection rather than a delayed one. Admission data quality has become a cash-flow issue.

Reporting piles up on top of the PMSI:

- the annual SAE survey, whose 2025 form now asks whether the DIM uses CIM-10 coding aids "avec ou sans intelligence artificielle" (with or without AI) ([DREES SAE 2025](https://www.sae.drees-faq.sante.gouv.fr/sites/sae.drees-faq.sante.gouv.fr/files/2026-01/INFOMED_AR.pdf));
- the HAS quality indicators (IQSS) and the e-Satis patient surveys;
- sixth-cycle certification since September 2025;
- serious adverse-event declarations (EIGS), with **5,576 declared in 2025, up 20%**, and still considered under-declared ([HAS EIGS 2025](https://has-sante.fr/jcms/p_4391602/fr/evenements-indesirables-graves-associes-aux-soins-eigs-rapport-annuel-2025)).

Much of this reporting is extracted from the same records that feed coding. An extraction layer therefore serves billing, quality and reporting at once.

How much time the paperwork takes is poorly measured in France. The best recent signal is the CH Firminy ED study (2025): **emergency physicians spend under 40% of their time on purely clinical activity** ([Le Quotidien du Médecin](https://www.lequotidiendumedecin.fr/sante-societe/e-sante/aux-urgences-de-firminy-le-temps-medical-la-trace)). The article is paywalled, so the detailed split is unverified. A 2022 Senate inquiry documented doctors typing their own reports, fax still in use between departments, and one establishment employing 500 medical secretaries ([Sénat 2022](https://www.senat.fr/rap/r21-587-1/r21-587-124.html)). International time-motion studies put nurse documentation at roughly **14% to 35% of shift time** ([PMC review](https://pmc.ncbi.nlm.nih.gov/articles/PMC6371290); [PMC10418769](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10418769/)). In one US survey, nurses estimated that about 45% of their documentation was duplicative ([PMC9300261](https://pmc.ncbi.nlm.nih.gov/articles/PMC9300261)). The widely repeated claim that French nurses spend "more than half" their time on admin could not be traced to a Cour des comptes report and should not be used.

## Beds are a staffing problem wrapped in an information gap

The ED crisis is real and deadly, but its cause is mostly not missing information. The median time from registration to exit reached **3h55 in 2023**, 1h15 longer than in 2013 ([DREES 2025](https://drees.solidarites-sante.gouv.fr/publications-communique-de-presse/etudes-et-resultats/250319_ER_urgences-la-moitie-des-patients-y-restent-plus-de-trois-heures-en-2023)). The No Bed Night study (97 centres) found **in-hospital mortality of 15.7% for patients aged 75+ who spent the night in the ED, against 11.1%** for those admitted to a ward before midnight ([AP-HP 2023](https://www.aphp.fr/espace-medias/liste-ressources-presse/etude-no-bed-night-une-nuit-passee-sur-un-brancard-aux)). In the FHF's summer-2025 survey, the top causes of ED difficulty were **access to downstream acute beds (61%) and lack of medical staff (60%)** ([Le Quotidien du Médecin](https://www.lequotidiendumedecin.fr/hopital/urgences/un-ete-2025-stable-aux-urgences-evalue-la-fhf-mais-un-manque-de-mobilisation-des-cliniques-privees)). About 2,300 full-hospitalisation beds closed in 2024, attributed to staff shortages ([Vidal](https://www.vidal.fr/actualites/38068-hopitaux-2-300-lits-d-hospitalisation-completes-fermes-en-2024.html)).

In French usage a "lit" is a staffed place, not a frame on wheels.

A real information gap does sit on top of that constraint. Bed management is an organisational function. ANAP's national programme involved 160 establishments in 2015–2016. Bed managers became mandatory in hospitals with an ED after the Braun report of 2022 ([infirmiers.com](https://www.infirmiers.com/profession-ide/competence-et-role-propre/linfirmier-bed-manager-au-coeur-de-la-gestion-des-lits)). The ARS Bretagne note defining a bed-management cell lists what such a cell needs:

- **patient movements recorded in real time and made reliable**;
- **bed availability shared in real time**;
- coordination with cleaning (bionettoyage) and transport;
- **automated interconnection with the ROR**.

The note also calls the current establishment-level tools "probablement à moderniser" (probably in need of modernising) ([ARS Bretagne 2023](https://bretagne.ars.sante.fr/media/111322/download)).

The ROR models capacity in richer terms than free or occupied: operational capacity, operational availability, temporary allocation, exceptional capacity, and forecast capacity and availability ([ANS ROR form 2025](https://gnius.esante.gouv.fr/sites/default/files/2025-07/ROR_Demande%20d'int%C3%A9gration%20au%20cercle%20de%20confiance_%C3%A9diteurs%20fournisseurs_Juillet2025.pdf)). Availability is still often entered by hand ([e-santé Occitanie](https://www.esante-occitanie.fr/app/uploads/2025/02/saisie-disponibilite-en-lits-ROR.pdf)).

Discharge logistics sit on the critical path. Since the "article 80" reform of 2018, establishments pay for inter-establishment transport and must structure transport ordering from the medical prescription. Some ARS tracking still runs on Excel ([ARS PACA 2024](https://paca.ars.sante.fr/system/files/2024-07/TransportssanitairesVF.pdf)). The chain "discharge planned → transport ordered → patient left → room cleaned → bed declared available" has several hand-entered steps. Each one hides capacity that already exists.

## The AI market covers slices, not the seams

French hospital AI is real but fragmented by task. Most of its performance figures come from vendors.

| Segment | Main players found | Status and evidence |
|---|---|---|
| PMSI coding assistance | Ospi Cod+ (Softway), Sancare (Dedalus PMSI, 400+ establishments), Parallel, Nabla coding; AP-HP innovation partnership on short stays | Most mature segment. Ramsay Santé codes **3,500 stays a day** automatically across 40+ centres. Ospi claims 40% of coder (TIM) time saved, Sancare claims 50–60%. All are vendor claims with no independent French accuracy study ([Softway](https://www.groupesoftwaymedical.com/mediaroom/40-du-temps-de-codage-pmsi-rendu-aux-tim-avec-softway-medical-et-ospi/); [Dedalus/DSIH](https://www.dedalus.com/fr/wp-content/uploads/sites/13/2025/06/DSIH-SantExpo-25-PMSI-Dedalus-et-IA-Sancare.pdf); [AP-HP](https://www.aphp.fr/actualites/lap-hp-sengage-dans-un-partenariat-dinnovation-et-va-utiliser-lintelligence-artificielle)) |
| Inbound document integration and MSSanté sending | Lifen (about 800 establishments, 14 CHUs) | Vendor claims: 85% of documents integrated without human action, about 1 h a day saved per secretary. CHRU Nancy integrates 45,000+ documents a month ([Lifen](https://www.lifen.fr/en/care/lifen-integration)) |
| Ambient scribes and dictation | Nabla (CHU Poitiers pilot), Microsoft Dragon Copilot (in France since Oct 2025), Doctolib consultation assistant | Pilots only. No measured French hospital time savings ([CHU Poitiers](https://www.chu-poitiers.fr/en/le-chu-de-poitiers-pionnier-de-lia-ambiante/); [Microsoft](https://news.microsoft.com/source/emea/2025/10/microsoft-dragon-copilot-disponible-en-france/?lang=fr)) |
| Discharge letters and stay summaries | CHU Montpellier "Alliance Santé IA" (€14.9M France 2030, about 200 pilot users), PARTAGES consortium | In-house CHU builds, each with medical validation. Nothing productised for mid-sized hospitals (CH) ([France 24](https://www.france24.com/fr/info-en-continu/20260615-un-grand-h%C3%B4pital-de-montpellier-teste-l-ia-%C3%A0-tous-les-%C3%A9tages); [Inria HAL](https://inria.hal.science/hal-05556971/document#page=82)) |
| ED triage AI | TIAEU-2 (CHU Lille, Health Data Hub), CHU Toulouse | Evaluations under way. No published results ([HDH](https://health-data-hub.fr/projets/tiaeu-2-triage-intelligent-lentree-des-urgences-2)) |
| Bed and flow software | Dedalus WebPCP, Synovo Rubis Santé, MedBed360, Salesforce at CH Sud Francilien | Status changes are entered by staff. No French flow-prediction outcomes found ([WEKA](https://www.weka.fr/actualite/sante/article/hopital-les-start-up-lancent-l-offensive-sur-la-gestion-des-lits-158917/)) |
| Replacement staffing | Hublo | Commercialised. Interfaces with working-time software ([santementale.fr](https://www.santementale.fr/2019/05/medgo-la-solution-leader-de-gestion-des-remplacements-pour-les-professionnels-de-sante/)) |

Demand is high and largely unmet by sanctioned tools.

**FHF/UniHA/CAIH barometers.** In the 2025 wave, **45% of hospital staff said their establishment had no AI solution** and **32% used AI at work through personal tools**. Only 6% had been trained. Among establishments, 83% cited funding or an unconvincing return on investment as a barrier ([FHF–UniHA–CAIH 2026](https://www.uniha.org/sites/default/files/2026-07/CP-FHF-UniHA_Barometre2ndeedition.pdf)).

**Acsel/Toluna sample.** In a small sample (n=273), 88% of AI-using caregivers used ChatGPT, and 98% considered national or European tools important ([Toluna](https://tolunacorporate.com/fr/barometre-data-ia-en-sante-2026/)).

**Mistral's footprint in hospitals.** It is indirect. Mistral contributes to the PARTAGES consortium and works with Synapse Medicine and Dalvia Santé. AP-HP's November 2025 AI charter describes an internal Mistral assistant as possible but not yet built ([AP-HP charter](https://cme.aphp.fr/sites/default/files/CMEDoc/cme18novembre2025_charteia.pdf)). No direct Mistral–hospital partnership was found.

**Evidence on accuracy.** It is sobering. An August 2026 audit of three deployed commercial scribes in the UK and US found **31.3% of notes contained a verified failure**. The failures clustered in allergies, medications and invented patient identity ([arXiv 2608.31017](https://arxiv.org/abs/2608.31017)). Open models lack systematic evaluation in medical French. Mixtral-8×22B scored about 66% on one benchmark, with insufficient consistency for clinical use ([ResearchGate](https://www.researchgate.net/publication/405126130_Benchmarking_Open-Source_Large_Language_Models_in_Medical_French)). The design lesson follows directly: identity, allergies and medications must come from structured sources, not from free text generation.

The white space follows from the table. No product was found that consolidates identity and demographics across non-interfaced applications, pre-fills recurring administrative forms, or assembles discharge documents for mid-sized hospitals without a CHU-scale data team. This conclusion rests on absence of evidence. RPA (robotic process automation) vendors in hospital back offices were not researched and may cover part of it.

## Ranking the automation use cases and choosing the proof-of-concept

Each candidate is scored below on impact (volume × time or revenue at stake), feasibility (data availability, deterministic versus generative, integration burden) and regulatory risk (medical-device exposure, AI Act, liability, upcoding). Scores are analytic judgements built from the evidence above, not measured values.

| Rank | Use case | Impact | Feasibility | Regulatory risk | Crowding | PoC? |
|---|---|---|---|---|---|---|
| 1 | **Single qualified identity and stay record** ("golden record"): INSi qualification, RNIV status, duplicate detection and merge worklist, propagation to other software through HL7 v2 PAM and FHIR | Very high: every patient, every module; 1.5–3.59% duplicates | High: deterministic, standards exist | Low: administrative; must follow RNIV | Low | **Core** |
| 2 | **Form and document pre-fill engine**: bulletin de situation, consent forms, trusted-person form, sick-leave and work-accident certificates, transport prescriptions, ViaTrajectoire follow-on care requests, discharge transport ordering | High: every stay carries several forms | High: templates bound to structured data, light LLM use | Low | Low (no product found) | **Core** |
| 3 | **Admission rights and billing pre-check agent**: coverage completeness (Carte Vitale or CDRi, mutuelle, ALD, CSS, AME), ROC and FIDES readiness, rejection-triage worklist | High financially under FIDES and ROC | Medium: live SESAM-Vitale and ROC connectors need approval; rules first | Low to medium (possible AI Act Annex III point 5 question on eligibility, unanalysed) | Medium (GAM vendors) | **Core, with simulated connectors** |
| 4 | **Bed and flow board**: discharge planned → transport → left → cleaned → available; ROR concepts; staffed-versus-physical capacity; device-ready | High for ED boarding; HOP'EN 2 priority | Medium: needs the DPI's admission/transfer feed | Low | Medium (DPI modules, startups) | **Core** |
| 5 | **Discharge-pack and lettre de liaison drafting**: deterministic header, meds and allergies; LLM summary of notes with citations; practitioner validation; MSSanté and DMP sending | High: legal same-day duty; QLS at 66/100 | Medium: generative, needs provenance UX | Medium: keep as drafting, not decision support; HAS A.V.E.C. method | Medium (CHU in-house builds) | **Core (assistive)** |
| 6 | RPU and ED structured-record completeness, plus derived reporting (SAE, IQSS extraction) | Medium to high: funding base | High | Low | Low | Light, via rank 1 and 4 data |
| 7 | Inbound document classification, identity matching, OCR | High | High | Low | **High (Lifen)** | Integrate, don't build |
| 8 | PMSI coding assistance with evidence links | Very high revenue | Medium to high | Medium: controls target upcoding | **High** (every DPI vendor has a partner) | No; later "coding-readiness" check only |
| 9 | Dictation and ambient documentation (Voxtral) | High | Medium | Medium: about 31% note-failure evidence abroad | High | Phase 2 |
| 10 | Staff scheduling rule-checks and replacement | Medium to high | Medium | Low | High (Hublo, working-time software) | No |
| 11 | ED triage or clinical prediction | High | Low to medium | **High: medical device (MDR) class IIa+ and high-risk AI** | Pilots | **Exclude** |

The pitchable PoC is ranks 1 to 5 built as one product, not five tools. Data consolidation is the spine.

**Shared record.** A FHIR R4 internal store holds Patient, Encounter, Location, Coverage and DocumentReference resources. Every field carries provenance: who captured it, when, from which source (Carte Vitale, INSi, patient self-entry, the DPI) and with which RNIV status. The platform is the authoritative source for every domain it has taken over. Where an incumbent DPI or GAM still runs, connectors ingest its HL7 v2 PAM admission/transfer/discharge messages and CDA documents through the hospital's integration engine and write back through the same channels, until that legacy application is retired.

**Workflows and agents.** These sit on top of the record:

- a deterministic rules engine for coverage, identity-vigilance and form completeness;
- small Mistral models (Small 4 or Ministral 3) for extraction and classification;
- a larger model (Large 3 or Large 4) only for drafting the lettre de liaison.

Every agent output is a proposal in a human worklist. No agent writes to the DPI without validation.

**Measurement.** The PoC should instrument itself from day one. It should measure:

- re-asks per patient;
- duplicate creation rate;
- minutes to complete the discharge pack;
- share of lettres de liaison dated the day of discharge;
- invoice rejection rate;
- the gap between "patient left" and "bed available".

No French competitor publishes such figures, and the FHF survey shows that 83% of establishments doubt AI's return on investment.

PMSI coding is deliberately left out of the lead pitch despite its value. Ramsay already codes 3,500 stays a day with Ospi, Dedalus bundles Sancare, and the restarted controls penalise any tool suspected of optimising severity. The consolidated record does make coding better upstream, because the Cour notes coding quality depends on record completeness. Exposing a structured, evidence-linked stay record to the hospital's existing coding tool is a stronger message than competing with it.

## Your emergency-room story: where the re-asking comes from and how to end it

Your experience matches the documented architecture exactly. Your identity and contact details were asked several times in the ED, and days later staff re-filled the same data on a newly printed document. The re-asking has several sources:

- **Accueil agent.** Creates the administrative record and IPP (local patient ID), sometimes as a provisional identity under pressure.
- **IOA nurse.** Captures triage data, often in the ED software.
- **Physician.** Works in the medical record.
- **Ward nurse.** Collects data again at admission.
- **Paper or standalone forms.** CERFA certificates, transport prescriptions, the bulletin de situation and consent forms are printed from different tools or filled by hand.

The step sequence is reconstructed from domain knowledge in the notes, not from a single source. The structural causes are documented. At CH Chalon the ED software did not talk to intensive care or theatre, and **75% of transfers into the DPI were PDF-only**, meaning no structured data and therefore re-entry ([Dedalus 2021](https://www.dedalus.com/fr/wp-content/uploads/sites/13/2021/10/Actualite-Interoperabilite-Decision-Strategie-sante-n326.pdf)). The ANS itself frames Ségur software upgrades as aimed at avoiding "toute double saisie" (any double entry) ([ANS FAQ](https://esante.gouv.fr/faq/pour-les-couloirs-sages-femmes-chirurgiens-dentistes-paramedicaux-est-ce-au-professionnel-de-sante)). No study has counted how many times a French patient is re-asked. A shadowing measurement in a pilot ED would be an original and pitchable contribution.

One distinction matters before promising to eliminate all repetition. Identity-vigilance practice deliberately asks patients to *state* their identity before critical acts, as a safety check against wrong-patient errors. That is verification, not re-entry. This point is inference from RNIV practice; the notes do not source it. The platform should keep the spoken check and eliminate the re-typing.

The "enter once, reuse everywhere" answer has six parts.

1. **One capture, one status.** Identity is captured once, from the Carte Vitale or ApCV read, an ID-document scan (Mistral OCR 4.1) or patient self-entry via an online pre-admission link or kiosk. It is then qualified through INSi and stamped with its RNIV status (provisional, recovered, validated or qualified). Every downstream screen shows that status.
2. **Confirm instead of re-ask.** The IOA, the physician and the ward nurse see the captured data pre-filled. They confirm or correct a field; they never retype it. Corrections flow back to the golden record with provenance, and an audit trail shows who changed what.
3. **Provisional identities are first-class objects.** An unconscious or undocumented patient gets a provisional record. When real identity is established, it is reconciled automatically, which closes the main source of ED duplicates. A duplicate-suspicion agent proposes merges to the identity-vigilance cell. GRIVES lists the relevant indicators, such as duplicates treated within 72 hours ([GRIVES PACA](https://grives.sante-paca.fr/wp-content/uploads/2021/11/Fiche-pratique-Suivre-des-indicateurs-didentitovigilance-V1.pdf)).
4. **Documents are views, not data-entry sites.** Every form and letter is generated from a template bound to record fields. Reprinting the bulletin de situation days later costs zero keystrokes. Identity, social-security number, GP and stay dates can never diverge between documents.
5. **Propagation to legacy systems.** Identity updates are pushed through HL7 v2 PAM messages to the lab, imaging and pharmacy systems that remain in place during migration. Qualified INS then allows automatic DMP feeding and automatic integration of inbound MSSanté documents ([ANS FAQ](https://esante.gouv.fr/faq/pour-les-couloirs-sages-femmes-chirurgiens-dentistes-paramedicaux-est-ce-au-professionnel-de-sante)).
6. **Cross-establishment reuse.** On transfer to rehabilitation (SMR), a nursing home (EHPAD) or home hospitalisation (HAD), structured content pre-fills the receiving file instead of a PDF. The CI-SIS DLU-FT-SU 2025.01 content for nursing-home-to-ED transfer already standardises this in the other direction ([ANS CI-SIS](https://prod-convergence.esante.gouv.fr/sites/default/files/media_entity/documents/CI-SIS_VOLET_CONTENUS_DLU-FT-SU_2025.01_SFD_20251118.pdf)).

## The connected bed: keep the instinct, change the model

Your idea has three parts: a button on each bed toggling free/occupied, indoor geolocation to map every bed, and a pairing button to add beds to or remove them from the fleet. It is aimed at a real problem, but each part needs adjusting.

**The free/occupied button mostly duplicates the DPI.** Occupancy is already recorded by the admission, transfer and discharge movements in the DPI, and the bed manager's job runs on those movements. A second, manual source of "occupied" would create conflicts, not clarity. The gaps the button can close are the physical events nobody types promptly: **"the patient has physically left"** before the discharge is validated in the DPI, and **"cleaning done, ready"** after bionettoyage. These sit exactly in the ARS Bretagne requirement for real-time, reliable movements and coordination with cleaning ([ARS Bretagne](https://bretagne.ars.sante.fr/media/111322/download)). The button should therefore be a multi-state readiness signal (left → cleaning → ready, plus "blocked or maintenance"), not a binary toggle.

**A free bed frame is not a free bed.** Closures are "faute de personnel" (for lack of staff) ([DREES](https://drees.solidarites-sante.gouv.fr/sites/default/files/2026-07/ES%202026%20-%20Fiche%2021%20-%20La%20m%C3%A9decine%20d%27urgence.pdf)). Boarding is driven by downstream access and staffing ([FHF 2025](https://www.lequotidiendumedecin.fr/hopital/urgences/un-ete-2025-stable-aux-urgences-evalue-la-fhf-mais-un-manque-de-mobilisation-des-cliniques-privees)), and most stretchers in ED corridors carry boarding patients. A map of idle frames creates no capacity. The bed board must show *staffed, open, clean, sex- and isolation-compatible* places. To get there it must map onto ROR concepts (operational capacity, availability, temporary allocation, forecast availability) so that it can feed the ROR automatically instead of by hand ([ANS ROR](https://esante.gouv.fr/produits-services/ror-national/etablissement)).

**GPS cannot do the geolocation.** Satellite signals are too weak through concrete, metal and lead-shielded radiology rooms, and GPS has no reliable floor resolution. Every hospital RTLS (real-time location system) uses local infrastructure; this is general physics, not a hospital-specific source. The options trade precision against cost ([Midmark](https://midmark.com/medical/rtls/choosing-the-right-rtls-tech-mix--where-the-latest-technology-fits---why-multi-tech-matters); [PMC11991048](https://pmc.ncbi.nlm.nih.gov/articles/PMC11991048)):

- **BLE**: about 2–5 m, near room level, cheap tags.
- **Wi-Fi**: zone level, about 5–15 m.
- **UWB**: sub-metre, costlier tags and anchors.
- **Passive RFID**: checkpoint detection only.

Ward beds rarely leave their rooms, so a room assignment made at pairing gives a correct map without any radio location. RTLS earns its cost for mobile stretchers in ED corridors and for equipment. That is where vendors operate in France: Sweepin at CHU Amiens and HCL, Ubudu at Paris Saint-Joseph, ALE and Siemens ([Sweepin](https://sweepin.fr/en/geolocation-of-equipment-in-a-healthcare-facility); [Ubudu](https://ubudu.com/post/ubudu-rtls-is-being-used-by-paris-saint-joseph-hospital-mobile-apps)). No documented French deployment tracking beds or stretchers was found, so the field is open but unproven.

The platform should model the bed as five distinct things:

| Layer | What it represents | Source of truth | Device role |
|---|---|---|---|
| **Location** | Site → building → floor → unit → room → bay, with map coordinates (FHIR Location) | Facilities referential | None |
| **Place (lit)** | A capacity slot in a room, with ROR attributes: open/closed, sex and isolation constraints, specialty | Bed-management cell, ROR | None |
| **Occupancy** | Which patient holds the place | DPI admission/transfer movements (HL7 v2 PAM) | Device events only *propose* changes, e.g. "Patient left? Confirm discharge" |
| **Readiness** | Left → to clean → cleaning → ready → blocked | Platform state machine | Button presses advance the state; cleaning staff confirm |
| **Asset** | The physical bed or stretcher, with serial number and maintenance status | Biomedical/asset registry | Paired device ID; optional RTLS position |

The device integration is out of scope for hardware now, but the software can prepare for it:

1. **Device registry with a pairing lifecycle.** Devices move through provisioned → paired to an asset → assigned to a place → active → unpaired → retired. Your pairing button becomes a signed, audited "claim" event that a supervisor confirms in the app.
2. **Ingestion API.** A versioned event schema covers button pressed, battery, position update and heartbeat. Devices carry their own identities (mTLS certificates), sit on a segmented IoT network and **carry no patient data**.
3. **Device simulator.** The PoC demonstrates the full flow end to end without hardware.
4. **Reconciliation.** The DPI always wins on occupancy. A conflict, such as a button reporting "left" while the DPI still shows the patient, raises a worklist item rather than overwriting.
5. **Map view.** It renders places by readiness and staffing status. Asset position appears only where RTLS exists.

This reframes the pitch from "smart beds" to "hidden capacity recovery": shortening the gap between a patient leaving and the place being declared available in the DPI and the ROR. Hospitals and ARSs already ask for exactly that.

## Security, legal and AI-architecture checklist

The strictest defensible posture is on-premises or HDS-plus-SecNumCloud hosting, hospital-held keys, professional authentication through Pro Santé Connect, care-team access control, tamper-evident logs, and models that are self-hosted with no egress and never write to the DPI unsupervised. Items marked *(inference)* come from best practice in the notes rather than a verified legal text.

| Domain | Requirement | Basis |
|---|---|---|
| Hosting | Prefer **on-premises in the hospital or GHT data centre**. A hospital hosting its own data is not hosting for a third party, so the HDS host certification is not triggered *(inference)*. If the vendor hosts, use an **HDS v2** host (ISO 27001:2022-based, EU storage). v1.1 certificates have been invalid since **16 May 2026** | [ANS HDS FAQ](https://esante.gouv.fr/faq/comment-sorganise-la-transition-avec-la-nouvelle-version-du-referentiel) |
| Sovereignty | For "best of the best", use a host that is both **SecNumCloud-qualified and HDS-certified**, with no non-EU parent. SecNumCloud is mandatory only for the State, its operators and 6 public-interest groups (GIPs) including the ANS and the Health Data Hub (decree 2026-272); HDS v2.1 is in preparation | [Banque des Territoires](https://www.banquedesterritoires.fr/secnumcloud-6-gip-assujettis-les-donnees-sensibles-enfin-definies); [ANS Oct 2026](https://esante.gouv.fr/sites/default/files/media/document/20261007_ANS_SessionCollective_HDS%20v1.0.pdf) |
| Professional identity | **Pro Santé Connect (OIDC) with CPS or e-CPS** for clinicians. Other electronic identification means need a PGSSI-S conformity attestation **by 31 Dec 2026**. CPE/CPA cards are no longer accepted. Target is the eIDAS "substantial" level by 2029 | [ANS doctrine](https://esante.gouv.fr/doctrine/pro-sante-connect-igc-sante); [ANS SantExpo 2026](https://esante.gouv.fr/sites/default/files/media/document/Santexpo%202026%20-%20Pro%20Sant%C3%A9%20Connect%20niveau%202%20-%20CAP%20sur%20la%20trajectoire%20europ%C3%A9enne.pdf) |
| Access control | RBAC plus **ABAC on the care-team relationship** (CSP L1110-4). Break-the-glass access requires a justification, a time limit, an alert and a later review. No shared accounts. AI service accounts have their own identities, linked to the triggering human | [Légifrance L1110-4](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000033862549); checklist *(inference)* |
| Patient identity | Apply RNIV 1 and 2 v2.0. Only a **qualified INS** links to health data. No INS duplicates (requirement EXI SI 32). Track identity-vigilance indicators | [ANS RNIV](https://esante.gouv.fr/sites/default/files/media_entity/documents/RNIV%201%20Principes%20communs_1.pdf) |
| Interoperability | INSi, DMP feed and consult, MSSanté send and receive, ROR, HL7 v2 IHE PAM, CDA R2/XDS, internal **FHIR R4** aligned with the CI-SIS and EHDS (2029). Ségur DSR conformity matters for public purchasing | [ANS doctrine](https://esante.gouv.fr/doctrine/interoperabilite); [DSR DPI Va2](https://esante.gouv.fr/sites/default/files/media/document/DSR-HOP-DPI-Va2.pdf) |
| GDPR | **Data protection impact assessment (DPIA) before go-live**, since health data plus AI at scale makes it mandatory. Art. 30 record of processing. Art. 28 contracts with vendor and host. Legal bases 6.1.e and 9.2.h for operations. A separate basis for any reuse or fine-tuning. Patient information. Follow the CNIL AI checklist (July 2025) | [CNIL checklist](https://www.cnil.fr/sites/default/files/2025-07/ia_liste_de_verification.pdf); details *(inference, verify on cnil.fr)* |
| AI Act | Keep the intended purpose **administrative** so the system is not high-risk. Required anyway: AI literacy (art. 4) and transparency (art. 50). High-risk dates were postponed by the Digital Omnibus to **2 Dec 2027 (Annex III)** and **2 Aug 2028 (Annex I)**. The Omnibus regulation number, 2026/1744, is reported but should be verified in the Official Journal. Check whether admission eligibility automation touches Annex III point 5 | [Hogan Lovells](https://www.hoganlovells.com/en/publications/eu-legislators-agree-to-delay-for-highrisk-ai-rules); [EP legislative train](https://www.europarl.europa.eu/legislative-train/package-digital-package/file-digital-omnibus-on-ai) |
| Medical device (MDR) | **No triage, dosing or diagnosis features** in the PoC. Under MDR Rule 11 these would likely be class IIa or higher, which means a notified body and high-risk AI under MDCG 2025-6. Document the intended-purpose qualification | [MDCG 2025-6](https://health.ec.europa.eu/latest-updates/mdcg-2025-6-faq-interplay-between-medical-devices-regulation-vitro-diagnostic-medical-devices-2025-06-19_en) |
| Clinical AI use | HAS **A.V.E.C.** method (Apprendre, Vérifier, Estimer, Communiquer). Every output is a proposal. Mandatory human validation before signing or sending. Track the HAS–CNIL joint guide (consulted spring 2026) | [HAS](https://has-sante.fr/jcms/p_3703115/fr/premieres-clefs-d-usage-de-l-ia-generative-en-sante); [CNIL draft](https://www.cnil.fr/sites/default/files/2026-03/guide_has_cnil_recommandations_ia.pdf) |
| Cyber resilience | Prepare for **NIS2** essential-entity supply-chain clauses (the loi Résilience passed the Assemblée on 17 Nov 2026 but is not yet promulgated). Align with **CaRE** D1 (Active Directory hardening), D1bis (exposure audits) and D2 (continuity and recovery plans). Ransomware reports fell 30% in 2025 while account compromise rose | [CNB](https://cnb.avocat.fr/actualite/cybersecurite-et-resilience-etat-des-lieux-de-la-transposition-des-directives-europeennes-nis2-et-rec-et-de-l-adaptation-du-droit-francais-au-reglement-dora); [ANS CaRE](https://esante.gouv.fr/produits-services/programme-care-axe-4-securite-operationnelle); [ANS CERT Santé](https://esante.gouv.fr/actualites/cybersecurite-un-niveau-de-menace-qui-s-installe-une-resilience-qui-s-organise) |
| Degraded mode | Fail safe: if the AI or platform is down, admission, document and bed workflows continue manually or in the DPI. Tested restores. Immutable offline backups. Lessons from Corbeil-Essonnes and Cannes (LockBit, 61 GB leaked) | [ANS RETEX Cannes](https://cyberveille.esante.gouv.fr/sites/default/files/media/document/2024-10/RETEX_CH%20%2310_CannesVF.pdf) |
| Cryptography | TLS 1.3 with **hybrid X25519+ML-KEM** key exchange. ANSSI requires hybridation and a PQC migration by 2030, built into product qualification from 2027–2028. mTLS between services. AES-256-GCM with envelope encryption, keys in a **hospital-held HSM or KMS**. Field-level encryption of the social-security number, name and birth date | [ANSSI PQC FAQ](https://cyber.gouv.fr/enjeux-technologiques/cryptographie-post-quantique/faq-pqc/); [ANSSI Dec 2026](https://cyber.gouv.fr/actualites/avis-de-lanssi-sur-avancees-permises-par-lia-et-leur-impact-sur-la-cryptographie/) |
| Audit | Append-only, **hash-chained and signed** logs on WORM storage, shipped to the hospital's SIEM/SOC. Each entry records user, pseudonymised patient, action, model version and prompt hash. Prompts are not retained in clear | *(inference, ANSSI guides to cite directly)* |
| Model hosting | **Self-hosted Mistral weights, network egress blocked, no telemetry**. Weight hashes verified and versions pinned. Medium 3.5 retires on 30 Apr 2027, a sign of how fast models turn over | [Mistral docs](https://docs.mistral.ai/models) |
| Model choice | **Small 4 / Ministral 3** (1–2 GPUs) for extraction and classification. **Large 3 (Apache 2.0)** for drafting, needing roughly 8–16 H100s (secondary estimate). **Large 4** uses a modified-MIT licence that needs a commercial licence for model-as-a-service, which matters for multi-hospital hosting, so get a legal review. **Voxtral** for dictation (phase 2), **OCR 4.1** for ID and scanned documents | [Mistral 3](https://mistral.ai/news/mistral-3); [Datastudios](https://www.datastudios.org/post/mistral-large-4-open-weights-1m-context-modified-mit-license); [DEV Community](https://dev.to/jangwook_kim_e31e7291ad98/mistral-large-3-the-675b-open-weight-moe-model-developer-guide-250a) |
| LLM guardrails | De-identify text before the prompt and re-identify in the trusted zone. **Identity, allergies and medications always come from structured data, never from generation**. Isolate against prompt injection on inbound documents. No direct writes to the DPI or EHR. Cited sources for every generated sentence. Red-teaming against the OWASP LLM Top 10. Evaluate on French benchmarks, since no French faithfulness benchmark exists | [arXiv 2608.31017](https://arxiv.org/abs/2608.31017); *(inference)* |
| Procurement | Route through **UniHA/CAIH or RESAH** catalogues. Fit inside the GHT convergence plan to stay HOP'EN 2-compatible. A PASSI-certified penetration test is expected in the Ségur DSR | [UniHA InitIAtive](https://www.uniha.org/programmes-action/initiative-vous-accompagner-dans-le-deploiement-de-lintelligence-artificielle); [Caducée](https://www.caducee.net/actualite-medicale/16887/hop-en-2-calendrier-2026-depots-et-preuves-a-securiser.html) |

## Which numbers to trust

Much of the quantitative landscape is vendor-sourced or secondary. A pitch that repeats these numbers as facts will be challenged by any DIM physician or hospital IT director.

| Figure | Status |
|---|---|
| Ospi: 40% of TIM coding time saved, "100% precision" on simple stays; Sancare: 50–60% coding-time savings | **Vendor claims**, no published methodology |
| Lifen: 85% of documents integrated without human action, about 1 h a day per secretary, Haguenau 1h30 → 18 min; MACSF "about 90%" | **Vendor or investor claims** |
| Ubudu 60–80% equipment search-time cut; Midmark and Purple RTLS savings; HIMSS 21–60 min per shift searching | **Vendor or US-only**, no French RTLS return-on-investment study |
| Nuance "40% of time on documentation" (2016) | **Old vendor infographic** |
| Vigident "up to 15%" duplicate identities; "up to 8%" (Formavenir) | **Commercial or unsourced**; use the 1.5% and 3.59% figures instead |
| French nurses "more than half" of time on admin (attributed to the Cour des comptes); "35% of practitioners' time" (FHF); "20% doctors / 30% nurses" | **Unverified attributions**, do not use |
| Firminy split (doctors 26–39% direct care, nurses about 50%) | **Secondary summary of a paywalled article**; only "under 40% clinical" is cited |
| CHU Toulouse triage AI: 91% concordance, 4 min saved per patient | **Unverified secondary site** |
| Ségur Vague 2 details (28 DPI, 21 PFI, deadlines, funding caps); Mon espace santé "25 M active users" | **Blog sources**; prefer official ANS and Assurance Maladie figures (24 M activated, 420 M documents) |
| Digital Omnibus as Regulation 2026/1744; CJEU referral of France over NIS2 | **Single source each**, verify in the Official Journal |
| Mistral Large 4 at about 1T parameters / 52B active, 1M context; Large 3 hardware 8–16 H100 | **Secondary sources** |
| NIS2 fine level (summary said 10%; directive sets €10M/2%) | **Conflicting**, verify |
| Doctolib assistant pricing; RESAH generative AI framework to Orange/COM NETWORK | **Unverified** |

The gaps matter as much as the claims. **Not found** in any source:

- a French time-motion study of nurse documentation;
- the time per admission or per INS qualification;
- the number of times patients are re-asked for identity;
- national INS qualification and duplicate rates for 2025–2026;
- national FIDES or ROC rejection rates;
- PMSI coding lead time and under-coding losses;
- an independent evaluation of any French AI coding or document tool;
- a French faithfulness benchmark for LLM discharge letters;
- bionettoyage turnaround times;
- a census of bed-management cells;
- a French bed or stretcher RTLS deployment;
- DPI market shares.

RPA vendors in hospital back offices were not researched.

## Conclusion

The core insight is that French hospital administrative burden comes from fragmentation more than from difficulty. The national system has already built most of the rails needed to fix it: qualified INS, DMP, MSSanté, ROR, the CI-SIS move toward FHIR and Pro Santé Connect. Incumbent vendors have little incentive to consolidate across one another, and the AI market has followed the vendors into single-task tools. A newcomer wins by owning the seams: one provenance-tracked identity and stay record that every form, letter, billing check and bed status reads from. Generative AI is used narrowly, for drafting and extraction, under deterministic guardrails and human sign-off. That ordering keeps the PoC administrative, which means not a medical device and not high-risk under the AI Act. It also makes every safety-critical field auditable, and it gives Mistral models a bounded, sovereign role rather than a central, hallucination-exposed one.

The second implication is strategic. In a market where nearly every figure is a vendor claim and 83% of establishments doubt the return on investment, **measured outcomes are the differentiator**. A pilot that publishes re-asks per patient, duplicates created, the share of lettres de liaison dated the day of discharge, rejection rates and the "left-to-available" bed gap would answer questions that neither the State, the vendors nor the CHU programmes have yet answered. Designing the bed model so that a future button is one more event source, reconciled against the DPI and exported to the ROR, turns the hardware idea from a gadget into the capacity-recovery instrument that bed managers and ARSs are already asking for.
