# Administrative side of the patient journey in French hospitals (CHU/CH and private cliniques): steps, actors, documents, duplicate entry, and time spent

Research date: 10 December 2026. About 18 searches and fetches. Many search results came back summarised, and several primary PDFs (ATIH RPU variables, HAS national QLS results 2025) could not be opened, so some figures come from secondary sources. Statements without a citation sit under "Inferences" (domain knowledge or reasoning) and are labelled as such. They should be checked before being treated as facts.

---

## 1. Admission steps (pre-admission, bureau des entrées, Carte Vitale, mutuelle, ALD, CSS, AME) and the urgences flow (accueil, IOA/FRENCH, RPU, discharge)

### Takeaway
Admission is still a document-heavy, front-desk process: ID with photo, Carte Vitale or attestation de droits, and mutuelle card, checked online through CDR/CDRi. The urgences add a second, parallel capture of the same data: administrative registration, then the IOA nurse's triage (FRENCH scale), then the RPU sent to the ATIH/ORU, then the medical file. Each step is often done in a different software module or on paper.

### Cited Findings
- **Pieces requested at AP-HP:** an ID document with photo. If the administrative file has not been validated beforehand (pre-admission), also the Carte Vitale or attestation de droits and the mutuelle card. — [AP-HP, Vos démarches](https://www.aphp.fr/vos-demarches)
- **For minors:** the livret de famille and the ID of the parent holding parental authority. AP-HP publishes a separate page of special cases. — [AP-HP, Documents administratifs à fournir](https://www.aphp.fr/documents-administratifs-fournir-details-et-cas-particuliers)
- **Generic list (hopital.fr):** the admissions office asks for an up-to-date Carte Vitale, the attestation de droits and the complémentaire/mutuelle card. Without them, some hospitals accept other proof, such as a recent payslip. — [hopital.fr, Les démarches](https://www.hopital.fr/Droits-demarches/Vos-demarches/Les-tarifs-et-remboursements/Frais-d-hospitalisation/Les-demarches)
- **AP-HP online procedures:** AP-HP offers online steps ("Mes démarches en ligne"), including pre-admission. This shows that pre-admission can be done online at large CHUs. — [AP-HP, Mes démarches en ligne](https://www.aphp.fr/mes-demarches-en-ligne)
- **CDR and CDRi:** CDR (Consultation des Droits Réels) is the Assurance Maladie online service for checking a patient's rights when the Carte Vitale cannot be presented (forgotten, lost, stolen, or at the urgences). CDRi is the version integrated into the hospital's software. — [SESAM-Vitale, CDR support](https://www.sesam-vitale.fr/documents/20182/57112/CDR-support-information.pdf); [EHESP mémoire (2017)](https://documentation.ehesp.fr/memoires/2017/aah/bertille%20chon%C3%A9.pdf)
- **FIDES:** FIDES (facturation individuelle des établissements de santé, "au fil de l'eau") applies to consultations and external acts. It requires correct, verified rights data at registration, because each invoice goes directly to the Assurance Maladie. — [EHESP mémoire (2017)](https://documentation.ehesp.fr/memoires/2017/aah/bertille%20chon%C3%A9.pdf)
- **Admission process documentation (MCO and SSR):** an editor's admission documentation exists for MCO and SSR (Cegedim). It shows that a GAM (gestion administrative du malade) module, separate from the DPI, handles admission. — [Cegedim, admission en MCO et SSR](https://dicom-portail-sante2.cegedim.cloud/IMG/pdf/admission_en_mco_et_ssr-2.pdf)
- **IOA referential:** SFMU's 2020 referential defines the role of the infirmier organisateur de l'accueil (IOA). It includes the FRENCH triage grid (French Emergency Nurses Classification in Hospital triage, 2018). — [SFMU, Référentiel IOA 2020](https://www.sfmu.org/upload/referentielsSFMU/IOA_r%C3%A9f%C3%A9rentiel_SFMU2020.pdf)
- **Triage scales in use:** the DREES Urgences survey asks each structure which triage scale the IOA uses: none, FRENCH or CIMU. Both scales therefore coexist. — [DREES questionnaire structure, enquête Urgences](https://drees.solidarites-sante.gouv.fr/sites/default/files/2023-04/Questionnaire%20Structure.pdf)
- **RPU origin:** the RPU (Résumé de Passage aux Urgences) was tested in 2002 and generalised in 2003. Emergency acts are coded from a closed, RPU-specific list, and fields that do not apply are left blank. — [ATIH, consignes recueil RPU](https://www.atih.sante.fr/sites/default/files/public/content/1102/consignes_recueil_rpu.pdf)
- **RPU content and quality (DREES, July 2026):** RPUs combine administrative, demographic and medical information. Matching with the 2023 Urgences survey reached 94.5%. Agreement is good on arrival mode, but sanitary transport types are confused. — [DREES Méthodes n°27, July 2026](https://drees.solidarites-sante.gouv.fr/publications-communique-de-presse/drees-methodes/260717-comparaison-des-resumes-de-passages-aux-urgences-enquete-urgences-2023)
- **Urgences volume:** 21.3 million emergency visits in 2024. The Firminy CH alone handles 40,000–45,000 visits a year. — [Le Quotidien du Médecin, 09/12/2025](https://www.lequotidiendumedecin.fr/sante-societe/e-sante/aux-urgences-de-firminy-le-temps-medical-la-trace)
- **DLU (Dossier de Liaison d'Urgence) and transfer sheet:** HAS defines a DLU / fiche de liaison d'urgence for EHPAD residents sent to the urgences. The ANS CI-SIS published structured "DLU-FT-SU 2025.01" content (Nov. 2025). The fiche de transfert vers les urgences must be shared in the patient's DMP as structured CDA, which allows reuse without re-entry. — [HAS, fiche de liaison d'urgence (2021)](https://www.has-sante.fr/upload/docs/application/pdf/2021-03/fiche_de_liaison_durgence.pdf); [ANS, Volet DLU](https://esante.gouv.fr/volet-dlu-dossier-de-liaison-durgence); [ANS CI-SIS DLU-FT-SU 2025.01](https://prod-convergence.esante.gouv.fr/sites/default/files/media_entity/documents/CI-SIS_VOLET_CONTENUS_DLU-FT-SU_2025.01_SFD_20251118.pdf)

### Inferences
(Domain knowledge, not verified by a source in this session. Label it as such if reused.)
- **Typical chain in a CH/CHU:**
  1. **Pre-admission** (scheduled stays): online, by phone, or at the desk during the surgical/anaesthesia consultation. Data captured: identity, address, phone, Carte Vitale/NIR, mutuelle, médecin traitant, personne de confiance, and choice of single room (which drives the mutuelle prise en charge request).
  2. **Admission administrative** at the bureau des entrées: the agent checks ID and records the INS (see section 2). Rights are read from the Carte Vitale or via CDRi. Exonération status is recorded (ALD, CSS, AME, AT/MP, maternity). The agent sends a demande de prise en charge to the mutuelle, often by fax, portal or the "ROC" flow, and prints the bracelet, labels and bulletin de situation.
  3. **Clinical admission in the ward:** the nurse records the "recueil de données" and re-asks the patient's identity, contacts, personne de confiance and treatments.
- **Urgences chain:**
  1. Agent d'accueil: administrative registration and IPP, sometimes deferred when the patient is in a serious state (identité provisoire).
  2. IOA: reason for visit, vital signs, FRENCH level, orientation.
  3. Doctor: observation, prescriptions.
  4. Exit: RPU (mode de sortie, destination, diagnosis), plus a compte rendu de passage, ordonnance and certificats.
  This chain is where name, address and phone get re-asked several times, which is the use case described in the brief.
- **Coverage-specific checks:** for AME patients the agent must verify the AME card. For CSS (former CMU-C/ACS) the rights must be checked in CDRi. For ALD only the stay related to the ALD is exonerated. These checks are manual, and errors produce rejected invoices and "rejets" work for the facturation team.
- **Private cliniques:** same flow. In addition, dépassements d'honoraires must be disclosed in writing beforehand (devis), and the single room / extras are often a separate contract with the mutuelle.

### Gaps
- The ATIH document listing RPU variables (varia_rpu.pdf) returned 404. The exact field list (code postal, commune, date de naissance, sexe, mode d'entrée, provenance, transport, motif, CCMU/GEMSA, diagnostic principal and associated, actes, mode de sortie, destination, orientation, dates and times) is domain knowledge, not verified here.
- No source found giving the time taken by an admission at the bureau des entrées, or the share of admissions done by online pre-admission.
- No source found on the rate of urgences patients registered under a provisional identity and later merged.
- No primary source checked for AME/CSS/ALD-specific steps at admission.

---

## 2. Identity management: INS, INSi teleservice, RNIV, and duplicate identities (doublons)

### Takeaway
INS qualification (INSi call plus check of a strong ID document) is mandatory and is the key that links the local file to the DMP / Mon espace santé. Duplicate identities remain material: 1.5% in one acute hospital, and 3.59% of AP-HP's identity base in 2018. Every duplicate creates merge work and safety risk.

### Cited Findings
- **RNIV versions:** RNIV 1 (common principles) and RNIV 2 (hospital implementation) are both in version 2.0, dated December 2024. RNIV 2 is annexed to the INS referential. — [ANS, RNIV 2 Mise en œuvre en ES](https://esante.gouv.fr/espace_documentation/identite-nationale-de-sante/2-mise-en-oeuvre-de-lidentitovigilance-dans-les-etablissements-de-sante/actual); [ANS, RNIV 1](https://esante.gouv.fr/espace_documentation/identite-nationale-de-sante/1-principes-didentification-des-usagers-communs-tous-les-acteurs-de-sante/actual)
- **INS qualification:** an INS must be "qualifiée" (an INSi teleservice call plus validation of the identity against an ID document) before it can be associated with health data. — [ARS Grand Est](https://www.grand-est.ars.sante.fr/media/128422/download)
- **INS qualification rate target:** the qualification-rate indicator is the share of unique patients in the active file with a qualified INS, excluding doubtful or fictitious identities. The target cited is 80%. — [ARS Auvergne-Rhône-Alpes](https://www.auvergne-rhone-alpes.ars.sante.fr/media/135873/download)
- **Improving the qualification rate:** the ANS publishes guidance on raising qualification rates, including for imaging. — [ANS, améliorer le taux de qualification](https://esante.gouv.fr/sites/default/files/media_entity/documents/ans_ins_ameliorer-taux-qualif_radio_vf.pdf)
- **INS and the DMP:** qualifying the INS links the local patient record in the business software with the patient's DMP, so documents can be sent automatically to Mon espace santé. — [ANS Ségur FAQ (updated 16 Feb 2026)](https://esante.gouv.fr/faq/pour-les-couloirs-sages-femmes-chirurgiens-dentistes-paramedicaux-est-ce-au-professionnel-de-sante)
- **Definitions:** a doublon is one person registered under two or more identifiers in the same identification domain. A collision is one identifier (IPP) attributed to at least two different patients. RNIV requirement [EXI SI 32] forbids creating INS duplicates. — [ANS, RNIV 1 Principes communs](https://esante.gouv.fr/sites/default/files/media_entity/documents/RNIV%201%20Principes%20communs_1.pdf); [ELAN Annexe 13](https://www.elan-retrouve.org/wp-content/uploads/2021/01/ANNEXE-13-Mise-en-oeuvre-de-lidentitovigilance.pdf)
- **Duplicate rate in an acute hospital:** 1.5% (patient identical with two or more identifiers). — [ResearchGate, "Identitovigilance dans un hôpital aigu"](https://www.researchgate.net/publication/342977533_Identitovigilance_dans_un_hopital_aigu)
- **AP-HP duplicates (2018 data):** 280,164 duplicates out of 7,805,790 identities, i.e. 3.59%, as of 23 January 2018. — [AP-HP CME, 6 Feb 2018](https://cme.aphp.fr/sites/default/files/CMEDoc/cme6fevrier2018_identitovigilance.pdf)
- **Vendor claims (unverified):** a vendor (Vigident) claims anomalies and duplicates may affect up to 15% of identities. A popularisation site claims up to 8%, falling below 1% with a well-deployed unique identifier. Both are commercial or unsourced and should not be relied on. — [Vigident](https://www.vigident.fr/); [Formavenir](https://www.formavenir-performances.fr/lidentitovigilance-et-lidentifiant-national-de-sante-ins-vers-une-meilleure-securite-des-soins-en-france/)
- **Recommended indicators:** a flow duplicate rate (taux de doublons de flux) on the active file, the share of INS duplicates among duplicates, the share of duplicates treated within 72 h of detection, collisions detected, and merges performed. — [GRIVES PACA fiche pratique (2021)](https://grives.sante-paca.fr/wp-content/uploads/2021/11/Fiche-pratique-Suivre-des-indicateurs-didentitovigilance-V1.pdf); [ELAN Annexe 13](https://www.elan-retrouve.org/wp-content/uploads/2021/01/ANNEXE-13-Mise-en-oeuvre-de-lidentitovigilance.pdf)
- **Identitovigilance adverse events:** the Nouvelle-Aquitaine network RREVA (March 2025) analyses identitovigilance adverse events. No numbers were extracted. — [RREVA-NA 2025](https://www.rreva-na.fr/sites/default/files/public/2025-04/CSDUSS_identitovigilance_RLB%20-CRIV_V2.pdf)

### Inferences
- **Duplicate creation points:** the urgences (provisional identity, unconscious patient, patient without papers) and parallel registrations in different software (GAM vs radiology RIS vs lab) are the main sources of duplicates. A platform that captures identity once, qualifies it via INSi and propagates it would directly cut both duplicates and re-asking.
- **Statut "identité qualifiée":** identity status (provisoire / récupérée / validée / qualifiée) is a mandatory field under RNIV. Every downstream module must respect it, which argues for a single source of truth.

### Gaps
- No national 2025–2026 figure found for the INS qualification rate in hospitals, or for national duplicate rates. The ANS and ARS dashboards were not surfaced.
- No quantified link found between duplicates and adverse events or cost.

---

## 3. Documents produced during the stay and at discharge

### Takeaway
The lettre de liaison is legally due on the day of discharge (CSP R1112-1-2, decree 2016-995). HAS measures it through the QLS indicator, where both "found in the file" and "dated day of discharge" are eliminatory criteria. The national MCO score was still about 66/100 against an 80/100 target. Many other documents (CRH, CRO, ordonnances, certificats, bons de transport, bulletin de situation) are produced separately and often re-type identity and stay data.

### Cited Findings
- **Legal basis:** article R1112-1-2 of the CSP (created by decree n°2016-995) says the lettre de liaison is written by the establishment's doctor who treated the patient and is handed to the patient at discharge. Article L1112-1 also requires handover at discharge. — [HAS, fiche descriptive QLS MCO 2025](https://www.has-sante.fr/upload/docs/application/pdf/2025-01/iqss_2025_fiche_descriptive_qls_mco.pdf)
- **QLS indicator criteria:** 12 criteria, of which 2 are indispensable: the letter is found in the file, and it is dated the day of discharge. If either fails, the score is 0. For electronic documents, the date retained is the date validated for printing on the discharge day. A separate criterion checks that handover to the patient is recorded (refusal or a justified non-handover is accepted). — [HAS, fiche descriptive QLS MCO 2025](https://www.has-sante.fr/upload/docs/application/pdf/2025-01/iqss_2025_fiche_descriptive_qls_mco.pdf); [HAS, consignes DPA MCO 2025](https://has-sante.fr/upload/docs/application/pdf/2025-03/iqss_2025_consignes_dpa_mco_2025.pdf)
- **Exclusion (2022 fiche):** stays of patients not discharged home were excluded from QLS. — [HAS, fiche QLS MCO 2022](https://has-sante.fr/upload/docs/application/pdf/2022-03/fiche_descriptive_qls_mco_2022.pdf)
- **Older send-delay rule (2018 fiche, flagged as old):** the rule implies a send delay of zero days, computed as the gap between the document date and the discharge date. — [HAS, DPA SSR fiche 2018](https://www.has-sante.fr/portail/upload/docs/application/pdf/2017-12/dpa_ssr_fiche_descriptive_doc_2018.pdf)
- **Other QLS variants:** separate fiches exist for SMR (2025), psychiatry, and chirurgie ambulatoire (2024; new CA fiche January 2026). — [HAS QLS SMR 2025](https://has-sante.fr/upload/docs/application/pdf/2025-03/iqss_2025_dpa_smr_fiche_descriptive_qls.pdf); [HAS QLS CA 2026](https://www.has-sante.fr/jcms/p_3843271/en/iqss-2026-ca-fiche-descriptive-de-l-indicateur-qualite-de-la-lettre-de-liaison-a-la-sortie-janvier-2026)
- **National MCO score:** lettre de liaison scores in MCO rose by 10 points, from 56/100 to 66/100, over the recent collection cycle (secondary report). The performance target is 80/100. In psychiatry, the handover and identification criteria rose by 24 and 27 points over three collection years. — [ScienceDirect 2026, QLS psychiatrie](https://www.sciencedirect.com/science/article/pii/S295043332600176X); [HAS poster EMOIS 2026](https://www.has-sante.fr/upload/docs/application/pdf/2026-03/evaluation_de_la_qualite_de_la_lettre_de_liaison_a_la_sortie_d_hospitalisation_en_psychiatrie__poster_emois_26.pdf)
- **Results pages:** HAS publishes national results for DPA MCO (coordination à la sortie). — [HAS, Résultats IQSS DPA MCO](https://www.has-sante.fr/jcms/c_2676370/fr/resultats-des-iqss-coordination-a-la-sortie-et-prise-en-charge-de-la-douleur-en-mco)
- **PMSI coding (Sénat, 2022):** coding is often done by doctors. The Senate recommended moving it to techniciens d'information médicale (TIM) and simplifying the T2A nomenclature. — [Sénat, rapport r21-587 (2022)](https://www.senat.fr/rap/r21-587-1/r21-587-124.html)

### Inferences
(Domain knowledge; the list is standard but was not individually sourced in this session.)
- **Documents per stay:**
  - Bulletin de situation / d'hospitalisation, for the employer or CPAM (admin, printed at the bureau des entrées).
  - Consentements: surgery, anaesthesia, transfusion, image rights, research.
  - Désignation de la personne de confiance and directives anticipées form.
  - Fiche de recueil infirmier and dossier de soins (transmissions ciblées).
  - Prescriptions in the DPI; CRO (compte rendu opératoire, surgeon); anaesthesia record.
  - CRH (compte rendu d'hospitalisation, often within 8 days, typed by secrétaires médicales from dictation).
  - Lettre de liaison (day of discharge).
  - Ordonnances de sortie (drugs, nursing care, kiné, matériel; bizone ALD forms).
  - Arrêt de travail (avis d'arrêt de travail, now increasingly dematerialised).
  - Certificat médical initial AT/MP (CERFA), certificat de coups et blessures (urgences).
  - Bons de transport (prescription médicale de transport, CERFA).
  - Courrier au médecin traitant; RUM/RSS for PMSI; facture/avis des sommes à payer.
- **Repeated header data:** almost every one of these carries the same header (identity, NIR, address, médecin traitant, stay dates, unit). That header is the core duplicate-entry surface when documents are produced from different tools or from paper CERFAs.

### Gaps
- The 2025 national QLS MCO annex (exact score and share of letters dated the day of discharge) could not be opened.
- No source found on average CRH delay nationally, or on the number of documents per stay.
- No source on the share of arrêts de travail / CMI / bons de transport still produced on paper CERFA in hospitals.

---

## 4. Measured time spent on administrative work by nurses and doctors (France, with international comparison)

### Takeaway
Rigorous French time-motion data is thin. The best recent signal is the Firminy urgences connected experiment (2025): emergency physicians spend under 40% of their time on purely clinical activity. Opinion polls (Odoxa 2018) show about 2/3 of hospital staff feel admin wastes their time. International time-motion data (labelled as such) puts nurse documentation at about 14–35% of shift time, and physician EHR/desk work at 49% of office time (US).

### Cited Findings
**France**
- **Firminy urgences experiment (2025):** a connected experiment at CH Firminy (Loire) found emergency physicians spend under 40% of their time on purely clinical activities (full article paywalled). — [Le Quotidien du Médecin, 09/12/2025](https://www.lequotidiendumedecin.fr/sante-societe/e-sante/aux-urgences-de-firminy-le-temps-medical-la-trace)
  - A secondary summary of the same study says physicians spend 26–39% of time on direct care and nurses about 50%, and attributes the rest mainly to admin tasks and moving around. I could not verify this from the primary text because of the paywall.
- **Cour des comptes claim (secondary only):** a consumer site (2026) attributes to the Cour des comptes the claim that more than half of nurse and care-assistant time goes to administrative or logistics tasks, partly for lack of unified information systems. I could not find the original report. Treat as unverified.  — [jechange.fr (2026)](https://www.jechange.fr/assurance/mutuelle-sante/news/hopital-milliards-ou-part-votre-cotisation)
- **Unverified attributions:** figures of "35% of practitioners' time" (attributed to the FHF) and "20% doctors / 30% nurses" (attributed to the Ordre/CNG) circulate on secondary sites without primary documents. Not verified, do not use.
- **Odoxa poll for MNH / Le Figaro / France Info (2018):** 62% of hospital staff and 64% of hospital doctors say admin tasks make them lose too much time. Hospital doctors report about 47 h/week in their service. The doctor sample is small (n≈176). — [Pourquoi Docteur](https://www.pourquoidocteur.fr/Articles/Question-d-actu/26029-Hopital-soignants-manquent-temps-faire-travail); [Acteurs publics, sondage](https://acteurspublics.fr/articles/sondage-exclusif-pour-les-francais-les-hopitaux-souffrent-du-poids-des-taches-administratives/)
- **Hospital doctors' hours (Jeunes Médecins, 2022):** among 295 respondents, 22% work 50–55 h/week, 20.5% 45–50 h, and 16.3% 55–60 h. No admin breakdown. — [Santé Mentale, 2022](https://www.santementale.fr/2022/07/22-medecins-hospitaliers-declarent-travailler-entre-50-et-55-heures-semaine/)
- **SNPHARE (cited in a June 2025 Senate question):** 75% of practitioners work more than 48 h/week. — [Sénat question 26/06/2025](https://www.senat.fr/questions/base/2025/qSEQ250605298.html)
- **Médecins libéraux (Ifop, 2022; comparison only, not hospital):** self-estimated about 5 h/week of administration. — [Le Quotidien du Médecin](https://www.lequotidiendumedecin.fr/liberal/exercice/des-liberaux-plombes-par-ladministratif-fatigues-mais-fiers-dexercer)
- **Senate inquiry report (2022):**
  - Lack of time for care because of time-consuming non-care tasks was among the most consistent findings.
  - Doctors and interns type medical reports themselves. Speech-recognition dictation is insufficiently developed, and proofreading dictations is seen as wasted time.
  - One establishment employs 500 secrétaires médicales.
  - AP-HP spends 2–2.5% of its budget on IT, against about 6% in North America and northern Europe.
  - Recommendations: tools that reduce data entry, centralised typing services, moving PMSI coding to TIMs, a common patient file per GHT, and 5% of GHT budget on IT.
  — [Sénat, rapport r21-587 (2022)](https://www.senat.fr/rap/r21-587-1/r21-587-124.html)
- **Old/vendor estimate:** a Nuance infographic (vendor, 2016) claims health professionals spend 40% of their time on medical documentation. Commercial and old, treat with caution. — [Nuance infographic](https://www.nuance.com/content/dam/nuance/fr_fr/collateral/healthcare/infographic/ig-defis-documentation-medicale-fr-fr.pdf)
- **DREES nurse time-use (2014):** a study of hospital nurses' work schedules exists, but its documentation share could not be extracted. — [DREES dter132](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2020-10/dter132.pdf)

**International comparison (not France)**
- **US physicians (Sinsky et al., Ann Intern Med 2016; 57 physicians in 4 states):** physicians spent 27.0% of office time on direct face time and 49.2% on EHR and desk work (37.0% even in the exam room), plus 1–2 h of after-hours work each night, mostly EHR. — [PubMed 27595430](https://pubmed.ncbi.nlm.nih.gov/27595430/)
- **Nurse documentation range:** a review of time-motion studies puts nurse documentation at about 19–35% of practice time. — [PMC review](https://pmc.ncbi.nlm.nih.gov/articles/PMC6371290)
- **US health system (EHR timestamps):** about 157 min of documentation per 12-h shift (≈22%). In a survey, nurses estimated 43% of their shift goes to documentation, about 45% of it duplicative. — [PMC9300261](https://pmc.ncbi.nlm.nih.gov/articles/PMC9300261)
- **General-ward time-motion study:** documentation took 14% of an 8-h morning shift, against 69% for direct care. — [PMC10418769](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10418769/)
- **Canada (2025, EHR audit logs):** active nurse EHR time per patient per shift was 19.3 min inpatient, 14.8 min emergency, and 6.3 min ambulatory. — [PMC11216543 / related](https://pmc.ncbi.nlm.nih.gov/articles/PMC11216543/)
- **Multitasking:** a nurse time-allocation study documents heavy multitasking. — [PubMed 30815156](https://pubmed.ncbi.nlm.nih.gov/30815156/)

### Inferences
- **What the figures support:** a defensible headline for France is "emergency physicians: under 40% direct care (Firminy, 2025)". Internationally, nurses spend roughly 1/5 to 1/3 of the shift documenting, and a large share of that (≈45% in one US survey) is perceived as duplicative. Any "50%" figure for French nurses should be flagged as unverified.

### Gaps
- No French national time-motion study of hospital nurses' documentation found. The Cour des comptes "plus de la moitié" claim could not be traced to a report.
- No DREES/IGAS/ANAP quantification of time spent by secrétaires médicales or bureau des entrées agents per stay found.
- No time measure found for INS qualification per admission.

---

## 5. Pain points reported by staff and patients (re-asking, printing, fax, paper, signatures, scanning)

### Takeaway
Documented pain points are fax still in use, reports typed by doctors, poor speech recognition, urgences software not communicating with other units, and PDF-only exchanges. Recent (2025–2026) field testimony specific to re-asking identity was not found.

### Cited Findings
- **Fax and typing (Sénat 2022):**
  - Faxing documents between departments is still a common task for medical students (Dr Mathilde Renker, hearing of 13 Jan 2022).
  - Doctors and interns type reports themselves; proofreading voice-dictated reports is "du temps gâché".
  - Digital tools have increased clinicians' secretarial work.
  — [Sénat, rapport r21-587 (2022)](https://www.senat.fr/rap/r21-587-1/r21-587-124.html)
- **Obsolete IT:** obsolete equipment, weak interoperability and underuse of innovations cause productivity loss and less care time. A "retard colossal" in health digitalisation was reported. — [Sénat, rapport r21-587 (2022)](https://www.senat.fr/rap/r21-587-1/r21-587-124.html)
- **CH Chalon (2021, vendor publication, flagged as old):** the urgences software did not communicate with ICU or the operating theatre. In 75% of cases only a PDF archive document was sent into the hospital's DPI, i.e. no structured data and therefore re-entry. — [Dedalus, Décision Stratégie Santé n°326 (2021)](https://www.dedalus.com/fr/wp-content/uploads/sites/13/2021/10/Actualite-Interoperabilite-Decision-Strategie-sante-n326.pdf)
- **Multiple channels (vendor material, not an independent study):** the ViaTrajectoire HNP module (experimental) is pitched as avoiding phone, fax and email multiplication for downstream placement. — [e-santé Occitanie, cartes objections HNP (Dec 2025)](https://www.esante-occitanie.fr/app/uploads/2025/12/Cartes-objections-HNP_20251215.pdf)
- **Avoiding double entry (Ségur):** the ANS states that software for pharmacists, paramedics and others must evolve under Ségur specifically to avoid any double entry. — [ANS Ségur FAQ](https://esante.gouv.fr/faq/pour-les-couloirs-sages-femmes-chirurgiens-dentistes-paramedicaux-est-ce-au-professionnel-de-sante)
- **Public perception:** an Acteurs publics poll shows the French public believes hospitals suffer from the weight of administrative tasks. — [Acteurs publics](https://acteurspublics.fr/articles/sondage-exclusif-pour-les-francais-les-hopitaux-souffrent-du-poids-des-taches-administratives/)

### Inferences
- **Where duplicates occur:** the duplicate-entry pattern in the brief (identity given several times at the urgences, re-written days later on a printed form) is consistent with these documented causes: separate GAM, urgences software, DPI and paper CERFAs, plus PDF-only exchanges.
- **No public counts:** no study quantifying the number of times a patient is re-asked was found. A field measurement (shadowing) would be an original contribution.

### Gaps
- No 2025–2026 patient survey (e.g., e-Satis) item found on re-asked information.
- No data found on paper or scanning volumes in French hospitals.

---

## 6. Transitions: between services, between hospitals, to EHPAD/SSR/HAD, to the médecin traitant; DMP and MSSanté

### Takeaway
The legal and technical rails exist: INS qualification enables automatic DMP feeding, MSSanté carries secure messages, the CI-SIS DLU/FT standards (2025) structure EHPAD↔urgences transfer, and ViaTrajectoire handles SSR/EHPAD placement. However, the 2021 evidence shows exchanges often remain PDFs, and no national adoption figures were retrieved.

### Cited Findings
- **INS and the DMP:** INS qualification links the local file with the DMP, which allows automatic sending to Mon espace santé. — [ANS Ségur FAQ](https://esante.gouv.fr/faq/pour-les-couloirs-sages-femmes-chirurgiens-dentistes-paramedicaux-est-ce-au-professionnel-de-sante)
- **ANS direction:** the ANS 2025 activity report says the agency moved from massive deployment to consolidation and "proof through use". The COP 2026–2028 puts user experience and adoption at the centre (Engagement 3). — [ANS rapport d'activité 2025](https://esante.gouv.fr/rapport-d-activite-2025); [ANS COP 2026–2028](https://esante.gouv.fr/sites/default/files/media/document/COP_2026_2028_ANS_VF.pdf)
- **Ségur paramedical device:** the Ségur device for paramedics and midwives was published in the Journal officiel (ANS news, 21 July 2026). — [ANS actualités](https://esante.gouv.fr/index%2Ephp/etablissement-sante/actualites?page=0)
- **EHPAD → urgences:** the DLU and fiche de transfert are standardised (HAS; ANS CI-SIS 2025.01) and must be shared in the DMP. — [ANS, Volet DLU](https://esante.gouv.fr/volet-dlu-dossier-de-liaison-durgence); [HAS fiche de liaison d'urgence](https://www.has-sante.fr/upload/docs/application/pdf/2021-03/fiche_de_liaison_durgence.pdf)
- **Inter-unit exchange (2021):** urgences software not talking to ICU or the operating theatre, and 75% PDF-only transfers. — [Dedalus 2021](https://www.dedalus.com/fr/wp-content/uploads/sites/13/2021/10/Actualite-Interoperabilite-Decision-Strategie-sante-n326.pdf)
- **IT convergence cost:** the Cour des comptes estimated €1.15 bn is needed for convergent IT across GHTs, about €250 M more than the HOP'EN funding. Common IT master plans exist for 85% of GHTs, but a common patient file is complex. — cited in [Sénat, rapport r21-587 (2022)](https://www.senat.fr/rap/r21-587-1/r21-587-124.html)

### Inferences
- **Typical downstream transitions:**
  - SSR/SMR and EHPAD via ViaTrajectoire: the dossier is re-entered with medical, nursing, social and administrative tabs.
  - HAD: prescription and a separate admission at the HAD provider.
  - Inter-hospital transfer: transfer letter plus a new admission with a new IPP, unless a GHT-wide identity server is used.
  - Médecin traitant: lettre de liaison and CRH via MSSanté plus DMP deposit.
  Each receiving structure typically re-registers the patient.

### Gaps
- No national 2025–2026 figures retrieved on documents fed to the DMP by hospitals, MSSanté message volumes, or the share of lettres de liaison sent by MSSanté.
- No ViaTrajectoire data on time to fill an SSR or EHPAD request.
