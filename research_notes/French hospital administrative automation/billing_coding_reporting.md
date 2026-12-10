# Financing, medical coding, billing and mandatory reporting in French hospitals: what can be automated (as of Dec 2026)

Research date: 10 Dec 2026. About 20 tool calls. Several primary PDFs (Cour des comptes T2A report, FHF/CNAM 2026 guide to external controls, SAE 2025 INFOMED form, DSIH article on Sancare) were downloaded and read as full text. Statements with no inline source are marked "unverified background" and should not be used as cited facts.

## 1. The PMSI and T2A machinery: coding, DIM organisation, transmission, controls

### Takeaway
Each hospital stay is summarised in a standard discharge summary (RSS). The summary is coded with CIM-10 diagnoses (ICD-10) and CCAM acts, then grouped by ATIH's algorithm into a patient group (GHM). The GHM maps to a tariffed stay group (GHS) whose price depends on severity and length of stay. Anonymised summaries go to ATIH's e-PMSI platform every month, and this triggers payment. The medical information department (DIM) is legally responsible for complete and correct coding. Coding quality varies a lot. Assurance Maladie controls fell sharply from 2008 to 2018, stopped in 2020, and restarted in 2024-2025 under a new guide published in June 2026.

### Cited Findings
**Coding chain and monthly transmission**
- The coding chain works as follows:
  - Discharge summaries are grouped into GHMs by an ATIH algorithm.
  - Each GHM maps to one or more GHS, and the GHS sets the price.
  - Prices are calculated for a mean length of stay. Extra days are paid above the "borne haute" (upper length-of-stay threshold), and the price is cut below the "borne basse" (lower threshold).
  - Daily supplements are paid for intensive care, continuous care and reanimation units.
  - A higher severity level raises the price.
  - — [Cour des comptes, La tarification à l'activité, 2023, p.15-16](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- After anonymisation, summaries are sent to ATIH's e-PMSI platform. Each hospital's DIM sends the anonymised summaries to the regional health agency (ARS) every month, and is "garant de l'exhaustivité et du respect des règles de codage" (guarantor of completeness and of compliance with coding rules). The monthly transmission is what allows Assurance Maladie to pay the stays. — [Cour des comptes 2023, p.16](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- The discharge summary must match the medical record. Completeness and quality of the patient file therefore determine coding quality. — [Cour des comptes 2023, p.15](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)

**Classification complexity and severity drift**
- From 2009 to 2022, the number of GHMs grew by about 15% (public +15%, private for-profit +15.2%). The number of GHS grew by about 59-60% (public +58.6%, private +60.1%). — [Cour des comptes 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- Activity is spread thinly: the most frequent GHM was only 0.6% of public/ESPIC stays before Covid. — [Cour des comptes 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- Severity drift: the lowest severity level made up a quarter of stays in 2014 but 18% in 2021. The Cour flags a possible incentive to code higher severity. — [Cour des comptes 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- Volume: about 18.6 million MCO stays in 2021 (MCO = medicine, surgery, obstetrics). — [Cour des comptes 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)

**DIM organisation**
- In 2021, among 1,394 MCO establishments:
  - 791 (57%) had a DIM centralised at establishment level;
  - 170 (12%) had a DIM decentralised to the medical units;
  - 433 (31%) had a partly centralised DIM;
  - these shares were similar in 2013 and 2018.
  - — [Cour des comptes 2023, p.61](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- Part of the medical profession sees coding as too burdensome. Completeness and quality of coding are "très variables" (very variable) between establishments. — [Cour des comptes 2023, p.61](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- The 2016 health modernisation law made DIM functions shared within regional hospital groups (GHT) mandatory (art. L.6132-3 of the public health code, CSP). In practice the territorial DIM is limited to macro-level monitoring. No establishment the Cour met had a group DIM with functional authority over member hospitals' DIMs. — [Cour des comptes 2023, p.61-62](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- Private clinic groups instead use a national head-office DIM and regional DIMs. These check coding quality before the monthly transmission, "afin de minimiser le risque de perte de recettes" (to minimise the risk of lost revenue). — [Cour des comptes 2023, p.62](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- Cour recommendation no. 3 (to DGOS): unify coding practices within GHTs under the authority of the territorial DIM. — [Cour des comptes 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)

**SAE 2025 survey on information-medicine teams (INFOMED form)**
- The SAE 2025 now asks, for each collection (MCO, HAD, SMR, psychiatry RPS and RAA), what share of diagnosis coding is done by professional coders with no clinician involvement. Answers come in bands: 0-25%, 25-50%, 50-75% and 75-100%. — [DREES SAE 2025, INFOMED form](https://www.sae.drees-faq.sante.gouv.fr/sites/sae.drees-faq.sante.gouv.fr/files/2026-01/INFOMED_AR.pdf)
- It also asks:
  - whether an external contractor took part in coding, data entry, e-PMSI transmission, analysis or coding-quality control (boxes A13-A17);
  - whether the hospital has CIM-10 coding-aid tools, "avec ou sans intelligence artificielle" (with or without AI), for source coding (A38) or for coding-quality control (A39);
  - full-time equivalents (FTE) in the DIM, including FTE dedicated to professional coding, split between non-medical staff (TIM, the medical-information technicians) and physicians (A24-A32);
  - whether the DIM also handles archives, quality and patient-identity monitoring (identitovigilance, IQSS), billing, electronic patient record (DPI) administration or hospital IT.
  - — [DREES SAE 2025, INFOMED form](https://www.sae.drees-faq.sante.gouv.fr/sites/sae.drees-faq.sante.gouv.fr/files/2026-01/INFOMED_AR.pdf)

**Assurance Maladie T2A controls**
- Controls are run in year N+1 on year N activity, under art. L.162-22-6 of the social security code (CSS). — [Cour des comptes 2023, p.60](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- Number of establishments controlled: 411 in 2008, only 124 in 2018. Since 2015 only high-stakes controls are targeted. Controls were suspended in summer 2020. — [Cour des comptes 2023, p.60](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- 2008-2018 results:
  - 2,490 controls produced 2,450 notices of undue payments (indus) totalling €297.68m (€240.14m public sector, €57.54m private for-profit);
  - sanctions notified totalled €118.76m;
  - had ARS directors applied all 1,354 sanctions proposed by the regional control units, the total recovered would have been €457.56m.
  - The Cour calls for controls to restart and widen. It says coding errors that lead to unjustified payments are "insuffisamment contrôlées" (insufficiently controlled).
  - — [Cour des comptes 2023, p.8, 60-61](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- Older figure: in 2009 the Cour cited an Assurance Maladie estimate of about €55m in potential anomalies. Only 22 public hospitals and 19 clinics were sanctioned in 2007. — [AN written question QE 60196 citing the Cour des comptes](https://www.assemblee-nationale.fr/dyn/13/questions/QANR5L13QE60196.pdf)
- Restart and new guide:
  - T2A controls restarted in 2024-2025 after being suspended during Covid.
  - The 2025 campaign came after 5 years without controls.
  - A new external-control guide, dated 25 June 2026, was written by CNAM, ATIH, DGOS, DSS, MSA and the hospital federations (FHF, FHP, FEHAP, Unicancer). It replaces the 2018 guide and adds dematerialised and remote ("délocalisé") controls.
  - — [CNAM/FHF Guide du contrôle externe, 25/06/2026](https://www.fhf.fr/sites/default/files/2026-07/2026%2025%20Juin%20%20Guide%20Ctl%20Ext.pdf)
- How the 2026 procedure works:
  - The ARS control commission decides on the regional programme and on sanctions.
  - The regional coordination unit (UCR, made up of State and Assurance Maladie staff) targets establishments and fields to control and computes sanctions on a fixed scale.
  - Assurance Maladie runs the controls with its control-management tool (OGC).
  - The UCR may consult ATIH only on coding disagreements.
  - Undue payments are recovered under art. L.133-4 CSS.
  - Documents are exchanged by secure messaging (Bluefiles); USB keys are banned.
  - — [CNAM/FHF Guide du contrôle externe 2026](https://www.fhf.fr/sites/default/files/2026-07/2026%2025%20Juin%20%20Guide%20Ctl%20Ext.pdf)
- The 2024 campaign instruction targeted the coding of comorbidities (associated diagnoses). — [Instruction contrôles externes T2A campagne 2024](https://emploi.fhf.fr/sites/default/files/2024-11/Instruction%20Contr%C3%B4les%20externes%20de%20la%20T2A%20campagne%202024.pdf)
- A Lille medical thesis (2020) found no measurable effect of T2A controls on severity coding in Nord-Pas-de-Calais. — [Univ. Lille thesis 2020](https://pepite-depot.univ-lille.fr/LIBRE/Th_Medecine/2020/2020LILUM540.pdf)
- ATIH's DATIM tool flags discharge summaries with suspected coding anomalies. Making it available to hospitals was intended to improve coding quality. — [ATIH guide de lecture DATIM](https://www.atih.sante.fr/sites/default/files/public/content/1670/GuideLectureDatim041.pdf)
- DGOS publishes a guide for statutory auditors (commissaires aux comptes) on auditing T2A revenue, covering DIM quality-assurance processes. — [DGOS guide auditabilité recettes T2A MCO](https://dicom-portail-sante2.cegedim.cloud/IMG/pdf/dgos_guide_auditabilte_recettes_t2a-mco_v2.2bis.pdf)
- CHU Toulouse (2026): a file review for the certification of the accounts found inconsistent choice of the main diagnosis for day-case stays. The causes were incomplete knowledge of the criteria that justify billing a GHS, poor traceability and difficult access to information. As a result, about 10% of files were switched to outpatient billing. — [EM-Consulte, "Optimisation du codage PMSI…"](https://www.em-consulte.com/article/1798294/optimisation-du-codage-pmsi-dans-le-cadre-de-la-gr)

### Inferences
- The legal and financial bottleneck is the DIM. Coding quality depends on how complete the patient record is, and every month's revenue depends on timely transmission. Tools that pull information out of the electronic record (DPI) work directly on that bottleneck.
- Controls are restarting and now run remotely, so hospitals have more reason to keep auditable coding justifications. AI tools that link each code to evidence in the record fit this need.
- Unverified background, not sourced in this session:
  - PMSI covers MCO, SMR (formerly SSR), HAD and psychiatry (RIM-P).
  - The unit summary (RUM) feeds the RSS, which is anonymised into the RSA.
  - Transmissions are cumulative month by month (M1-M12), with a later catch-up period (LAMDA, for corrections on the previous year).
  - The "valorisation" of transmitted activity by ARS triggers payment.

### Gaps
- No national published figure was found for:
  - the number of TIM coders or DIM physicians (SAE 2025 now collects it, but results were not found);
  - average coding lead time (days from discharge to coded stay);
  - national under-coding or error rates;
  - revenue lost to under-coding.
- Results of the 2024-2025 control campaigns (amounts of undue payments) were not found.
- The share of hospitals reporting AI coding tools in SAE 2025 was not found.

## 2. Financing reforms: T2A share, emergency-care reform, IFAQ, population-based funding, 2025-2026 status

### Takeaway
Activity-based tariffs still dominate, but their weight is falling. In 2019 tariffs came to €47.4bn (24% of ONDAM, the national health-insurance spending target). Tariff-based MCO funding fell from 77% (2019) to 71% (2021) after the 2021 emergency-care reform and the rise of quality funding (IFAQ). The 2026 social security financing act (LFSS 2026, law 2025-1403 of 30 Dec 2025) adds a bonus-malus mechanism. No full replacement of T2A was found in force in 2026.

### Cited Findings
**T2A weight**
- 2019 was the last fully effective T2A year: a financing guarantee applied in 2020-2022. In 2019:
  - tariffs came to €47.4bn, or 24% of ONDAM;
  - T2A income made up 81.4% of health-insurance revenue for private for-profit establishments, 69.2% for private non-profits and 59.2% for public hospitals.
  - — [Cour des comptes 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- Funding outside tariffs:
  - Emergency "population and quality" allocations created in 2021 came to €2.62bn.
  - Quality-incentive funding (IFAQ) rose from €40m (2017) to €378m (2021).
  - Together these cut the tariff share of the MCO spending objective to 71% in 2021 (77% in 2019), or €51.84bn.
  - Missions of general interest and contracting aid (MIGAC) account for 8-9%.
  - — [Cour des comptes 2023, p.27](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)
- The Cour recommends keeping T2A as a major funding channel. It warns that if coding stopped driving payment, PMSI data quality would decline. — [Cour des comptes 2023](https://splann.org/wp-content/uploads/2025/08/Rapp-CC-2022-SUR-t2a.pdf)

**Emergency-care funding reform (2021)**
- Decree no. 2021-216 of 25 Feb 2021 (applying art. 36 of LFSS 2021) reformed funding of emergency units and mobile emergency teams (SMUR). It created three components:
  - a regional population-based allocation;
  - activity revenue, including the per-patient emergency flat fee (FPU);
  - a quality allocation.
  - — [Décret 2021-216 (AP-HP affaires juridiques)](https://affairesjuridiques.aphp.fr/textes/decret-n-2021-216-du-25-fevrier-2021-relatif-la-reforme-du-financement-des-structures-des-urgences-et-des-structures-mobiles-durgence-et-de-reanimation-et-portant-diverses-dispositions-relati/); [FHF](https://www.fhf.fr/expertises/finances/reforme-du-mode-de-financement-de-lhospitalisation-tarification-lactivite/financement-des-urgences-la-dotation-populationnelle)
- Emergency passage summaries (RPU) are the activity database used to allocate funds. The 2023 indicators used 2021-2022 RPUs consolidated and sealed by ATIH. — [ATIH document technique DCQ urgences](https://atih.sante.fr/sites/default/files/public/content/2500/document_technique_atih_dcq_urgences1.pdf); [ARS documents](https://paca.ars.sante.fr/media/128217/download)
- A May 2026 order compares the 2025 population allocation with the modelled allocation, for multi-year catch-up. — [JORF 22 May 2026 (FHF)](https://www.fhf.fr/sites/default/files/2026-05/joe_20260522_0119_0046.pdf)

**2026 status**
- LFSS 2026: passed definitively on 16 Dec 2025 as law 2025-1403 of 30 Dec 2025.
  - Art. 79 creates a "bonus-malus" in hospital funding, with an extra allocation based on savings achieved, which the ARS may grant.
  - ONDAM for hospitals was topped up by €850m during the debates.
  - The FHF says the real increase is +1.6% against +2.1% announced.
  - — [Relyens note LFSS 2026](https://www.relyens.eu/wp-content/uploads/2026/03/8_LFSS-2026.pdf); [Banque des Territoires](https://www.banquedesterritoires.fr/financement-des-hopitaux-la-fhf-demande-au-gouvernement-de-revoir-ses-arbitrages-pour-2026); [FHF Lettre 2 LFSS 2026](https://www.fhf.fr/sites/default/files/2026-02/Lettre%202%20-%20LFSS%202026_0.pdf)
- Article 22 of the 2026 bill was titled "Simplifier et sécuriser le financement des établissements de santé". A financing decree was published on 30 Dec 2025. — [AN committee report](https://www.assemblee-nationale.fr/dyn/17/comptes-rendus/cion-soc/l17cion-soc2526013_compte-rendu.pdf); [JORF 30/12/2025 via FHF](https://www.fhf.fr/sites/default/files/2026-04/joe_20251230_0305_0036.pdf)
- PLFSS 2027 (Oct 2026): the hospital federations say establishments are €1.3bn short. They also object to €150m of regional intervention fund (FIR) allocation credits being held in reserve. — [FHF press release](https://www.fhf.fr/actualites/communiques-de-presse/plfss-2027-en-letat-il-manque-13-milliard-deuros-aux-etablissements-de-sante-pour-couvrir-les)

### Inferences
- Even as dotations grow, T2A still finances roughly 60-80% of MCO health-insurance revenue depending on the sector. Each missed or under-coded stay therefore stays a direct loss, so coding automation has a clear return on investment.
- Reform does not remove coding work. Dotations and quality funding add new data obligations (RPU, IQSS) on top of the PMSI.

### Gaps
- No up-to-date (2025-2026) figure was found for the T2A share.
- The detail of LFSS 2026 art. 22 was not verified.
- The status of the SMR and psychiatry funding reforms (in force since 2022-2023 per unverified background) was not researched.
- No 2026 IFAQ envelope amount was found.

## 3. Billing: FIDES, tiers payant, ROC, rejections, B2/NOEMIE, recovery

### Takeaway
Public hospitals are moving from billing through the monthly PMSI file to direct, individual billing of each invoice to health-insurance funds. This started with FIDES for external acts and consultations (ACE) and continues with FIDES for stays, inside the DGOS SIMPHONIE programme. Complementary insurers' share is handled by ROC (real-time tiers-payant web services). Rejection-rate targets are documented: below 8% to enter production, and a 0.1% target in a 2023 DGOS deck. No current national rejection or bad-debt statistics were found.

### Cited Findings
- FIDES:
  - comes from art. 54 of LFSS 2009 (individual direct billing to health-insurance funds);
  - its ACE pre-production guide requires a rejection rate below 8% before going live;
  - a 2011 pilot showed a 6% rejection rate;
  - an older report cites 5-6% rejection rates for clinics.
  - — [Amendment citing LFSS 2009 art. 54](https://www.assemblee-nationale.fr/dyn/15/amendements/4523/AN/691.pdf); [FIDES pre-production guide ACE](https://sante.gouv.fr/IMG/pdf/FIDES_-_Guide_de_preproduction_etablissements_et_editeurs_ACE_V0_9.pdf); [FHF 2012](https://emploi.fhf.fr/sites/default/files/documents/2012.pdf); [vie-publique report](https://www.vie-publique.fr/sites/default/files/rapport/pdf/094000354.pdf)
- A March 2023 DGOS presentation to software vendors on SIMPHONIE covers FIDES ACE, flat fees and stays, the rights-checking service CDRi and ROC. It shows a 0.1% invoice rejection target (exact scope unclear). — [DGOS SIMPHONIE réunion éditeurs 28/03/2023](https://sante.gouv.fr/IMG/pdf/simphonie_reunion_editeurs_280323.pdf)
- ROC:
  - It simplifies tiers payant on the complementary share between hospitals and complementary insurers (OCs).
  - It is governed by a 2021 framework agreement (amended Dec 2022) between DGOS, UNOCAM, FHF and FHP.
  - A DGOS note of Feb 2023 set its general rollout to public and private non-profit establishments for MCO.
  - Stated aims include fewer rejections and reasonable web-service response times.
  - ANS supports deployment through the PiANO portal, and published an implementation guide in March 2025.
  - — [ANS Dispositif ROC](https://esante.gouv.fr/projets-nationaux/dispositif-roc); [ANS guide ROC 2025](https://esante.gouv.fr/sites/default/files/media_entity/documents/202503_Guide%20pour%20la%20mise%20en%20oeuvre%20de%20ROC%20en%20%C3%A9tablissement.pdf); [Accord-cadre ROC avenant](https://sante.gouv.fr/IMG/pdf/roc_avenant-01_accord_cadre_pilotage_roc_121222.pdf)
- CHRU Strasbourg published a patient information leaflet on ROC in 2025, a sign of live deployment. — [CHRU Strasbourg](https://www.chru-strasbourg.fr/wp-content/uploads/2025/09/ni-patient-roc_v2.pdf)
- Unpaid patient bills are a growing problem in public hospitals. Example: AP-HM wrote off €10.5m as irrecoverable debts (excluding foreign patients; date of the parliamentary question is older, 12th legislature). — [AN written question QE 29057](https://www.assemblee-nationale.fr/dyn/12/questions/QANR5L12QE29057.pdf)

### Inferences
- Direct billing (FIDES), real-time rights checks (CDRi) and ROC move errors upstream to admission. Missing or wrong insurance data captured at the front desk now produces immediate rejections rather than delayed ones. This makes admissions data capture, rights checking and rejection handling good targets for rules-based or RPA automation.
- Unverified background: B2 is the standard Assurance Maladie invoice format; NOEMIE returns carry payment and rejection notices back to the hospital; public-hospital recovery is handled by the public accountant (DGFiP).

### Gaps
- Not found:
  - current national rejection rates (CPAM or complementary insurers);
  - total value of unpaid hospital receivables;
  - FIDES-séjours generalisation date;
  - share of establishments live on ROC in 2026;
  - quantified impact of missing insurance data captured at admission.

## 4. Emergency care: RPU and flat fees

### Takeaway
RPUs are the activity base for the 2021 emergency funding model, which combines a population allocation, the per-patient flat fee (FPU) and a quality allocation. Every emergency visit therefore generates a structured data record that has financial consequences.

### Cited Findings
- RPUs from the national databases are consolidated and sealed by ATIH and reprocessed for resource allocation. The FPU is part of activity revenue (FPU account code introduced in the M21 public-hospital chart of accounts from 2021). — [ATIH DCQ urgences](https://atih.sante.fr/sites/default/files/public/content/2500/document_technique_atih_dcq_urgences1.pdf); [M21 2021 changes](https://collectivites-locales.gouv.fr/files/Finances%20locales/1.%20pr%C3%A9parer%20et%20ex%C3%A9cuter%20un%20budget/3.%20instruction%20bdgr/4.%20M%2021/2021/M21_Evolutions_plan_comptes_2021.pdf)
- The regional resource-allocation committee (CCAR), through its emergency section, gives an opinion on the criteria for allocating the regional population allocation. — [FHF](https://www.fhf.fr/expertises/finances/reforme-du-mode-de-financement-de-lhospitalisation-tarification-lactivite/financement-des-urgences-la-dotation-populationnelle)

### Gaps
- Not found:
  - RPU completeness rates;
  - the daily transmission rule (believed to be daily to the regional emergency observatories, ORU; unverified);
  - FPU amounts for 2026.

## 5. Other mandatory or recurring reporting

### Takeaway
On top of the PMSI, hospitals feed several recurring reporting systems:
- the annual SAE survey (now including DIM organisation and AI tools);
- HAS quality indicators (IQSS) and the continuous e-Satis patient surveys;
- HAS certification (6th cycle since Sept 2025);
- declarations of serious adverse events (EIGS), which rose 20% in 2025 but remain under-declared.

### Cited Findings
- EIGS:
  - 5,576 serious adverse events were declared to HAS in 2025, up 20% on 2024;
  - 21,636 declarations in total from March 2017 to 31 Dec 2025;
  - HAS still considers them largely under-declared;
  - about 77% of declared cases involved informing the patient or relatives (fragmentary source, to verify).
  - — [HAS rapport annuel EIGS 2025](https://has-sante.fr/jcms/p_4391602/fr/evenements-indesirables-graves-associes-aux-soins-eigs-rapport-annuel-2025); [Santé mentale, Sept 2026](https://www.santementale.fr/2026/09/evenements-indesirables-graves-lies-aux-soins-progression-des-declarations-en-2025/)
- e-Satis: four national surveys run continuously:
  - MCO stays over 48 hours;
  - MCO day surgery;
  - SMR;
  - adult full-time psychiatry (since March 2025).
  - HAS published a 10-year review of the 48h+ MCO survey in 2026.
  - — [HAS bilan e-Satis 48h MCO 2026](https://www.has-sante.fr/upload/docs/application/pdf/2026-08/dir2/iqss_e-satis_rapport_bilan_esatis48hmco_2026.pdf)
- Certification:
  - 2,144 certification decisions were published in the 5th cycle (2021 to 31 Dec 2025) and are visible on Qualiscope;
  - the 6th cycle (2025 framework) started in Sept 2025 with reinforced assessment of psychiatry, critical care and emergency care.
  - — [ARS Hauts-de-France presentation](https://www.hauts-de-france.ars.sante.fr/media/156007/download); [HAS press kit Feb 2026](https://www.has-sante.fr/upload/docs/application/pdf/2026-02/dossier_de_presse_-_conference_de_presse_qualite_des_soins_2026.pdf)
- SAE: the annual DREES survey. The 2025 INFOMED form asks whether DIM teams also handle quality and IQSS, patient-identity monitoring, billing and patient-record (DPI) administration, which shows how much reporting is concentrated in the DIM. — [DREES SAE 2025 INFOMED](https://www.sae.drees-faq.sante.gouv.fr/sites/sae.drees-faq.sante.gouv.fr/files/2026-01/INFOMED_AR.pdf)
- DREES publishes an annex listing the main data sources on health establishments (edition "Les établissements de santé 2026"). — [DREES ES 2026 Annexe 3](https://drees.solidarites-sante.gouv.fr/sites/default/files/2026-07/ES%202026%20-%20Annexe%203%20-%20Les%20grandes%20sources%20de%20donn%C3%A9es%20sur%20les%20%C3%A9tablissements%20de%20sant%C3%A9.pdf)

### Inferences
- Many IQSS indicators are computed from PMSI data or from patient-record audits. Automating record extraction serves both coding and quality reporting.

### Gaps
- Not researched or not found:
  - notifiable diseases (MDO) volumes and channels;
  - pharmacovigilance, haemovigilance and materiovigilance reporting volumes;
  - CNIL record-keeping obligations;
  - ANAP dashboard;
  - staff time spent on certification.

## 6. Automation evidence: AI and NLP coding in France

### Takeaway
AI-assisted PMSI coding is commercially deployed in France:
- Sancare, integrated into Dedalus WebPIMS (about 400 or more establishments);
- Alicante, now part of Ospi;
- Collective Thinking, now Ospi, with Elsan as a client;
- AP-HP launched an innovation partnership on short stays.

Independent, published accuracy or ROI evaluations are scarce. Vendor claims of 50-60% coding-time savings are unverified. The State now tracks adoption through the SAE (2025).

### Cited Findings
- AP-HP:
  - innovation partnership (call for applications Sept 2019, R&D from 2020, three phases to end 2021, deployment target 2022-2023);
  - goal: automate diagnosis coding of short MCO stays (0-2 nights, excluding sessions) from medical documents;
  - scope: about 600,000 stays in 2018, or 43% of AP-HP stays;
  - aim: let coders focus on complex long stays.
  - No vendor, results or budget were published on the page (last updated 10/02/2025).
  - — [AP-HP](https://www.aphp.fr/actualites/lap-hp-sengage-dans-un-partenariat-dinnovation-et-va-utiliser-lintelligence-artificielle)
- Dedalus and Sancare:
  - partnership announced in Jan 2025 and presented at SantExpo in June 2025;
  - Dedalus PMSI equips over 400 public and private establishments;
  - Sancare offers three functions: re-valuing complex stays over 3 days (cutting revenue lost to missing codes), automated and assisted first-pass coding, and quality control of atypical cases;
  - its CEO claims 50-60% coding-time savings when fully integrated (vendor claim);
  - the model is trained on hospital historical text (reports, prescriptions, results) and runs on a Sancare-owned server inside the hospital's IT system;
  - an "all-in-one" integrated version was announced for Jan 2026.
  - — [DSIH, 10 June 2025](https://www.dedalus.com/fr/wp-content/uploads/sites/13/2025/06/DSIH-SantExpo-25-PMSI-Dedalus-et-IA-Sancare.pdf); [Dedalus press release, Jan 2025](https://dedalus.com/fr/wp-content/uploads/sites/13/2025/01/CP-Dedalus-et-Sancare-08012025.pdf)
- Ospi:
  - formed in 2023 by merging PSIH and Collective Thinking; serves over 1,000 establishments;
  - acquired Alicante (Lesquin, AI medical coding) on 9 July 2024;
  - Collective Thinking's "Intelligence for Health" was co-developed with DIM physicians and TIMs, and Elsan's medical-information directorate is a client.
  - — [ActuIA](https://www.actuia.com/actualite/ospi-elargit-son-expertise-en-ia-et-donnees-de-sante-avec-lacquisition-dalicante/); [Journal des entreprises](https://www.lejournaldesentreprises.com/breve/le-groupe-lyonnais-ospi-acquiert-le-nordiste-alicante-2101049); [Elsan](https://www.elsan.care/fr/nos-actualites/innovation-et-big-data-le-groupe-dhospitalisation-privee-elsan-sallie-avec-une-start)
- Medexprim: only seen as a winner of the CSF-ITS call for expressions of interest "Data, IA et parcours de santé". No evidence found of a PMSI coding product. — [search result, ActuIA](https://www.actuia.com/acteur/collective-thinking/)
- Academic work:
  - Chraibi et al. (Univ. Lille, 2021, Stud Health Technol Inform): a deep-learning pipeline for French ICD-10 coding on 35,308 discharge summaries covering 1,661 codes; codes were kept iteratively when they passed an F1 threshold.
  - A 2025 paper applies EffectiveCAN to French hospital-stay summaries and cites gains of over 50% in F1 over earlier French approaches.
  - — [HAL hal-04388521](https://hal.univ-lille.fr/hal-04388521); [ORBi Liège 2025](https://orbi.uliege.be/bitstream/2268/335911/1/FUllArticle_Automated%20ICD_PHML_14-07-2025%20formatv2.pdf); [IOS Press SHTI220447](https://ebooks.iospress.nl/pdf/doi/10.3233/SHTI220447)
- Neighbouring field: at CépiDc (Inserm), 36% of 2018-2019 death certificates could not be coded automatically by the expert system IRIS/MUSE. Seq-to-seq neural models took over part of these cases. — [CépiDc rapport de production 2023](https://www.cepidc.inserm.fr/sites/default/files/2026-01/DT_CEPIC_N6_Rapport%20de%20production%202023.pdf)
- Public position: the SAE 2025 explicitly records coding-aid tools "avec ou sans IA" (with or without AI), both at source and in quality control, and records external contracting of coding. This is an indirect sign of official interest. — [DREES SAE 2025 INFOMED](https://www.sae.drees-faq.sante.gouv.fr/sites/sae.drees-faq.sante.gouv.fr/files/2026-01/INFOMED_AR.pdf)
- ARS Île-de-France's autumn 2025 DIM webinar covered PMSI 2026 changes and a CIM-11 experiment. — [ARS IdF](https://www.iledefrance.ars.sante.fr/media/146909/download)

### Inferences
- Activities ranked by automation potential:
  1. First-pass diagnosis coding of short, simple MCO stays (vendors and AP-HP target this).
  2. Detecting missing comorbidities (CMA) on long stays, which is revenue recovery and also the area targeted by controls.
  3. Pre-transmission quality control (DATIM-like checks).
  4. Admission and rights checks and rejection handling (FIDES, CDRi, ROC).
  5. Derived reporting (SAE, IQSS extraction, RPU completeness).
- Higher-judgement tasks are less suited: EIGS analysis, and certification self-assessment, though document preparation could be assisted.
- Risk: AI that "optimises" coding toward higher severity runs into the restarted Assurance Maladie controls (sanctions under art. L.162-23-13 CSS). Evidence traceability is therefore essential.
- A future move to CIM-11 would require retraining existing models.

### Gaps
- Not found:
  - an independent, peer-reviewed French evaluation of a deployed commercial coding AI (accuracy, revenue effect);
  - AP-HP's selected vendor and results;
  - a formal ATIH position on AI coding;
  - exact F1 scores from the French academic papers (abstracts only).
- Not verified: the Sancare customer count, and whether LLM-based (generative) coding pilots ran in French hospitals in 2025-2026.
