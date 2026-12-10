# AI, automation and agents in French hospitals: competitive landscape, evidence and gaps (as of December 2026)

Scope note: France focus. Non-French comparators are labelled [US/UK/EU]. Dates are given where sources provide them. Many quantitative claims come from vendors or vendor-relayed testimonials and are flagged "vendor claim". Research was done 2026-12-10. The search budget limited depth on some sub-questions; see Gaps.

---

## 1. Ambient clinical documentation and AI scribes in France

### Takeaway
Ambient scribes are available in France (Nabla, Microsoft Dragon Copilot since October 2025, Doctolib's "Assistant de consultation" for private practice), but hospital adoption is still at the pilot stage. As of late 2026 no French hospital has published a measured time saving or accuracy figure. Regulators (HAS, CNIL) give general guidance on generative AI but have not issued scribe-specific rules.

### Cited Findings
- **Nabla at CHU de Poitiers.** Presented as the first French CHU to deploy Nabla, an ambient AI that listens to the consultation and drafts the report. Pilot in 4 departments (cardiology, internal medicine, haematology, endocrinology) for about 18 months. Practitioner feedback is described as "unanimous". The article gives no measured time saved, no accuracy metric, no cost and no user count. The doctor reviews and corrects every draft. The tool is HDS-hosted, GDPR-compliant and does not train on patient data. A review is planned for end of 2026 and wider deployment is considered for early 2027. The article is dated 04/12/2026 — [CHU de Poitiers](https://www.chu-poitiers.fr/en/le-chu-de-poitiers-pionnier-de-lia-ambiante/)
- The CHU de Poitiers article itself says Nabla is "encore peu déployé en France" — [CHU de Poitiers](https://www.chu-poitiers.fr/en/le-chu-de-poitiers-pionnier-de-lia-ambiante/)
- **Nabla's product line** now has three products: ambient AI, medical dictation and medical coding. "Nabla Copilot" was the former name. Its traction is reported mainly in the US — [lonasante.com](https://www.lonasante.com/nabla/); [L'Essentiel de l'Éco](https://lessentieldeleco.fr/3030-nabla-lia-francaise-que-les-medecins-americains-sarrachent/)
- **Microsoft Dragon Copilot.** Available in France since October 2025 after trials at CHRU de Nancy, Hôpital Foch and the Hôpital Américain de Paris. It combines DAX ambient scribing with Dragon Medical One dictation — [Microsoft News FR, Oct 2025](https://news.microsoft.com/source/emea/2025/10/microsoft-dragon-copilot-disponible-en-france/?lang=fr)
  - Search summaries report two French distribution routes: Softway Medical (integration into Hopital Manager) and Dedalus. I could not verify these on primary pages — [Microsoft News FR](https://news.microsoft.com/source/emea/2025/10/microsoft-dragon-copilot-disponible-en-france/?lang=fr)
  - I found no source confirming a large-scale Dragon Copilot rollout in a named French CHU in 2026.
- **Doctolib "Assistant de consultation"** (aimed at private practice). The spring 2026 update generates a structured consultation summary in under 15 seconds, offers AI-customisable templates and drafts letters inside Doctolib's medical software — [Doctolib Innovations Printemps 2026](https://info.doctolib.fr/doctolib-innovations-medecin-printemps-2026/); [Doctolib product page](https://info.doctolib.fr/solution/assistant-de-consultation/)
  - Price: 79 € TTC/month, or 64 € TTC/month for Doctolib clients (per Doctolib's page). A third-party blog gives a different breakdown, so treat pricing as unverified — [Doctolib](https://info.doctolib.fr/solution/assistant-de-consultation/)
  - Doctolib's AI phone assistant launched first for GPs and dentists. Extension to other specialties and to healthcare establishments is planned through 2026, and Doctolib mentions 11 pilot hospital establishments — [Doctolib press](https://about.doctolib.fr/news/doctolib-lance-un-assistant-telephonique/)
- **Adoption in private practice.** A secondary article claims 4,000 health professionals have adopted a single (unnamed in the snippet) AI scribe. Unverified — [tous-les-jeudis.fr](https://tous-les-jeudis.fr/4-000-professionnels-de-sante-adoptent-un-scribe-ia-medical/)
- **HAS, "Premières clefs d'usage de l'IA générative en santé".** Adopted 23 October 2025, updated April 2026 per secondary sources. Its four principles are summarised as "A.V.E.C.": Apprendre, Vérifier, Estimer, Communiquer. Every use must be conscious, supervised and reasoned, generated content must be verified, and professionals should not share confidential information with non-secured tools — [HAS](https://www.has-sante.fr/jcms/p_3703115/fr/premieres-clefs-d-usage-de-l-ia-generative-en-sante); [HAS guide PDF](https://www.has-sante.fr/upload/docs/application/pdf/2025-10/dir2/premieres_clefs_dusage_de_lia_generative_en_sante_-_guide.pdf); [egora](https://www.egora.fr/actus-pro/sante-numerique/la-has-devoile-ses-recommandations-sur-lutilisation-de-lia-generative-par)
- **HAS–CNIL joint guide**, "Accompagner le bon usage des systèmes d'intelligence artificielle en contexte de soins". Public consultation ran March to 16 April 2026. It separates standard recommendations from advanced ones and has a dedicated sheet on generative AI. It notes that generative AI in care is mainly used for drafting and summarisation. It is linked to hospital certification criterion 3.4-05. The final version was not confirmed in my searches — [CNIL-hosted draft PDF](https://www.cnil.fr/sites/default/files/2026-03/guide_has_cnil_recommandations_ia.pdf); [Décideur Public, Nov 2026](https://www.decideur-public.info/2026/11/ia-a-l-hopital-proteger-le-patient-sans-priver-le-soignant.html)
- **Data-protection framing.** Consultation audio, transcripts, generated reports and search indexes over patient records are all health data. Article L.1111-8 of the Code de la santé publique therefore requires an HDS-certified host — [guardis.fr (vendor guide)](https://www.guardis.fr/ia-securisee/ia-donnees-sante-securite/)

### Inferences
- The French hospital scribe market is still open. The available products are a French start-up whose growth is mostly in the US (Nabla), a US hyperscaler going through DPI vendors (Microsoft via Softway/Dedalus), and a private-practice platform moving into hospitals (Doctolib). None has published hospital-scale French outcome data, so a new entrant can compete on measured evaluation.
- Scribes cover the consultation note. They do not cover nursing documentation, multi-source discharge letters or administrative re-entry (see section 6).

### Gaps
- I found no French measured time-saved or accuracy figures for any ambient scribe in hospitals. Poitiers has a review due end of 2026 that is not yet published.
- I found no Lifen ambient-scribe product and no confirmed native generative features from Dedalus or Maincare beyond the coding partnerships below.
- I found no scribe-specific HAS or CNIL position. The final HAS–CNIL guide text was not retrieved.

---

## 2. Document processing: inbound mail, OCR, discharge letters, summarisation

### Takeaway
Lifen is the incumbent for document integration into the DPI and sending via MSSanté. Its reported metrics are the strongest found (85% of documents integrated without human action, about 1 hour per day saved per secretary), but they are vendor figures. LLM-drafted lettres de liaison and record summaries exist only as CHU pilots (Montpellier) and research consortia (AP-HP/PARTAGES).

### Cited Findings
- **Lifen footprint (vendor claims).** About 800 client establishments including 14 CHU. More than 5 million documents integrated automatically or semi-automatically into DPIs in 2024. 85% of documents integrated without human intervention. AI validates patient identity, extracts document type, act date and stay, and classifies documents — [Lifen Integration](https://www.lifen.fr/en/care/lifen-integration); [Lifen public establishments](https://www.lifen.fr/en/vous-etes/organisation/etablissement-de-sante-public)
- **CHRU de Nancy.** More than 45,000 documents per month integrated via Lifen Intégration ("zéro papier") — [Lifen replay](https://www.lifen.fr/en/replays/zero-papier-au-chru-de-nancy-lia-cle-de-lintegration-des-documents-medicaux)
- **CH de Haguenau.** Integrating 50 documents went from 1h30 to 18 minutes. Soissons secretaries report about 1 hour per day saved per secretary (vendor-relayed testimonials) — [Lifen Integration](https://www.lifen.fr/en/care/lifen-integration)
- **MACSF** (an investor in Lifen) relays that about 90% of integrations are automated without identification error. This is not independent — [MACSF](https://www.macsf.fr/groupe/notre-demarche-responsable/innovation-soutien-start-up/lifen-des-solutions-d-ia-qui-facilitent-l-acces-la-structuration-et-le-partage-des-donnees-de-sante)
- **Lifen Documents** sends reports automatically to correspondents and patients via MSSanté. It is DPI-integrated and HDS-certified, and sends only after the practitioner has validated the content — [Lifen Documents](https://www.lifen.fr/en/care/lifen-documents)
- **CHU d'Orléans** deployment of Lifen announced on 11 May 2026 to free caregiver time — [ActuIA](https://www.actuia.com/acteur/lifen/)
- **CHU de Montpellier, "Alliance Santé IA".** In-house tools draft reports, prescriptions and medical summaries "in seconds". For emergency admissions, an assistant summarises the day's exams, past analyses and current treatments. A ChatGPT-like assistant is connected to validated references. In paediatric emergencies, reports are rewritten in plain language for families and children aged 7 and over, trialled on 120 families split into two arms. About 200 pilot users. Wider rollout from September 2026. No measured time savings are reported — [France 24 / AFP, 15 June 2026](https://www.france24.com/fr/info-en-continu/20260615-un-grand-h%C3%B4pital-de-montpellier-teste-l-ia-%C3%A0-tous-les-%C3%A9tages)
- A Montpellier (ERIOS) LLM assistant generates a lettre de liaison from the DPI's observation notes, subject to medical validation — [Inria HAL, journée d'étude LLM à l'hôpital](https://inria.hal.science/hal-05556971/document#page=82)
- Microsoft customer story: CHU de Montpellier uses Azure OpenAI for document generation and data structuring. This is separate from Dragon Copilot — [Microsoft customer story](https://www.microsoft.com/en/customers/story/23906-chu-de-montpellier-azure)
- **AP-HP / PARTAGES consortium.** 32 partners working to make LLMs usable in health. AP-HP carries three strategic use cases structuring 2026 work (details not given in the excerpt). The consortium published the PARHAF corpus: more than 6,000 fictitious French medical reports — [EDS AP-HP](https://eds.aphp.fr/actualites/partages-lia-generative-au-service-dune-sante-plus-efficace-et-collaborative/)

### Inferences
- Inbound document triage and identity matching is a mature, crowded segment led by Lifen, which also sits inside DPIs. A unified platform should integrate with Lifen or MSSanté flows rather than compete head-on.
- Outbound generation (discharge letters, synthesis of the stay) is where most CHU in-house projects are concentrated. These are not yet productised for mid-sized CH.

### Gaps
- I found no independent evaluation of Lifen's accuracy or identity-matching error rate.
- I found no published French accuracy or hallucination rate for LLM-generated lettres de liaison.
- The content of AP-HP's three PARTAGES use cases was not retrieved.

---

## 3. AI medical coding (PMSI), ED triage, flow and bed prediction, scheduling

### Takeaway
PMSI coding assistance is the most commercially mature administrative AI segment in France. The main players are Ospi/Softway, Sancare/Dedalus, Parallel and Nabla coding, but their accuracy claims are vendor-only. ED triage AI is being evaluated (TIAEU-2 via Health Data Hub; claims from CHU de Toulouse) without published peer-reviewed results. I found no reliable source on bed/flow prediction or scheduling optimisation.

### Cited Findings
- **Ospi Cod+ with Softway Medical.** Integrated into Hopital Manager, covering MCO and SMR. The CEO claims up to 40% of TIM coding time saved, with no stated methodology. Ramsay Santé has deployed it in more than 40 centres, with 3,500 stays coded automatically per day. The vendor claims 100% precision on simple stays, which are coded without described human review. Complex stays stay with the TIM. Page dated 1 October 2026 — [Softway Medical](https://www.groupesoftwaymedical.com/mediaroom/40-du-temps-de-codage-pmsi-rendu-aux-tim-avec-softway-medical-et-ospi/); [Ospi](https://ospi.fr/)
- **Dedalus with SANCARE.** AI integrated into Dedalus's PMSI tool (SantExpo 2025) — [DSIH/Dedalus PDF](https://www.dedalus.com/fr/wp-content/uploads/sites/13/2025/06/DSIH-SantExpo-25-PMSI-Dedalus-et-IA-Sancare.pdf)
- **Hospi Grand Ouest** is extending the coding tool Parallel after pilots in Nantes and Rennes clinics, as a "filet de sécurité" on PMSI coding — [TICsanté](https://www.ticsante.com/story?ID=8374)
- **IA4PMSI**, led by CHU de Brest (Innoveo fund), aims to make data more reliable, improve stay valuation and support research — [Fonds Innoveo](https://www.fonds-innoveo.bzh/projets/aa4pmsi/)
- **TIAEU-2** (CHU de Lille lead, Health Data Hub project). Multicentre evaluation across 6 EDs comparing nurse triage, automated expert rules and NLP/LLM/JEPA models for predicting true severity. Planned January–February 2026. I found no results — [Health Data Hub](https://health-data-hub.fr/projets/tiaeu-2-triage-intelligent-lentree-des-urgences-2)
- **CHU de Toulouse "IAO-AI"** for adult ED triage (CIMU 1–5). Reported 91% concordance with the triage nurse and 4 minutes saved per patient over 8,000 visits. The source is a secondary site citing the CHU, so this is unverified — [medecine.ai](https://medecine.ai/article/chu-toulouse-triage-urgences-2026)
- Figures that circulate on blogs, such as "12% reduction in avoidable mortality" and "4–6 h anticipation" for deterioration prediction, have no primary source. They should not be used — [lagazetteia.fr](https://lagazetteia.fr/ia-generale/ia-medecine-5-percees-diagnostic-2026/)
- **DGOS note n° DGOS/NUM/2026/75 (8 June 2026).** Launches an AMI to experiment with deploying AI tools, including stock management. AMI closed 17 July 2026; launch envisaged for Q4 2026 — [Bulletin officiel](https://bulletins-officiels.social.gouv.fr/sites/textes-officiels/files/2026-06/SFHH2613130N_0.pdf)

### Inferences
- Coding is crowded, with every major DPI vendor now having an AI coding partner. A unified platform should not lead with PMSI coding.
- Flow, bed and scheduling AI appears under-documented in France. This could be an opportunity or simply a research gap.

### Gaps
- I found no independent accuracy study of French AI PMSI coding.
- I found no reliable 2026 data on bed/flow prediction (e.g. AP-HP, HCL) or on staff scheduling AI in French hospitals.
- I found no TIAEU-2 results.

---

## 4. Large programmes, national strategy, financing, Mistral and public procurement

### Takeaway
The national frame is the "Intelligence artificielle et données de santé" strategy (2025–2028), France 2030 calls and the ANS 2026–2028 roadmap. The flagship hospital project is CHU de Montpellier's €14.9M France 2030 "Alliance Santé IA". Procurement is starting to structure: UniHA/CAIH run the InitIAtive programme, RESAH has an imaging-AI DAS and a reported generative AI framework. Hospitals cite funding (83%) and skills (66%) as the main barriers. I found no Mistral–hospital partnership.

### Cited Findings
- **National strategy "IA et données de santé"** (2025–2028). It includes institutionalising AI governance inside health establishments and a training plan for professionals — [Health Data Hub strategy PDF](https://health-data-hub.fr/sites/default/files/2025-12/strategie_donnees_de_sante_ia-2_0.pdf); [ANS strategy PDF](https://esante.gouv.fr/sites/default/files/media_entity/documents/968_dicom_strategie-donnees-et-intelligence-artificielle_v5-(maquette-p35-a-72).pdf)
- **ANS 2026–2028 roadmap** makes AI a transformation lever alongside Ségur numérique and cybersecurity — [Plenita summary](https://www.plenita.fr/actualites/articles/numerique-en-sante-la-feuille-de-route-2026-2028-de-l-ans-ce-qui-change-pour-le-secteur-social-et-medico-social)
- **CHU de Montpellier "Alliance Santé IA".** About €14.9M from France 2030 (a prefecture announcement says €14.8M). Aims to be "le premier hôpital pilote augmenté par l'IA". Public-private, "institutionnelle, souveraine et interopérable", with stated intent to measure freed caregiver time. Health Minister Stéphanie Rist called it "une étape décisive" at the June 2026 launch. Patient data "ne franchissent pas les murs de l'institution". Unions voiced job fears — [France 24](https://www.france24.com/fr/info-en-continu/20260615-un-grand-h%C3%B4pital-de-montpellier-teste-l-ia-%C3%A0-tous-les-%C3%A9tages); [Caducée](https://www.caducee.net/actualite-medicale/16785/au-chu-de-montpellier-14-9-m-pour-industrialiser-l-ia-hospitaliere-le-temps-soignant-en-ligne-de-mire-la-preuve-attendue.html); [Le Journal des Entreprises](https://www.lejournaldesentreprises.com/breve/le-chu-de-montpellier-industrialise-lia-avec-alliance-sante-ia-2144875)
  - Funding and launch dates vary across sources (January 2026 funding, April or June 2026 launch).
- **GCS HUGO** (9 CHU in the Grand Ouest) is preparing a shared AI roadmap — [application-sante-numerique.fr](https://application-sante-numerique.fr/blog/gcs-hugo-feuille-de-route-intelligence-artificielle-grand-ouest/)
- **France 2030** call for projects on adopting mature innovations, open until 30 June 2026 — [application-sante-numerique.fr](https://application-sante-numerique.fr/blog/alliance-sante-ia-premier-hopital-augmente-france-2030/)
- **FHF/UniHA/CAIH barometers** (press release, 7 July 2026):
  - UniHA–CAIH 2025 wave (Ifop / Acteurs publics, June–September 2025, n = 1,051 hospital staff, 56% doctors and caregivers): 66% positive about AI, 92% of users see time savings, 54% think AI improves administrative process efficiency. 45% say their establishment has no AI solution yet. 32% use AI at work with personal tools for lack of institutional ones. 52% cite ethics or security concerns, 42% doubt reliability. 62% report limited knowledge and only 6% have been trained.
  - FHF survey (110 establishments, 73 GHT support establishments): 65% already use AI in production and 90% plan AI within 3 years. 83% lack funding or find the ROI unconvincing, 66% lack data-science skills, 34% find the AI Act and GDPR hard to handle.
  - A joint 2026 edition (responses until 16 October 2026) was to be presented in autumn 2026. I did not find its results.
  - Source: [FHF–UniHA–CAIH press release](https://www.uniha.org/sites/default/files/2026-07/CP-FHF-UniHA_Barometre2ndeedition.pdf)
- **UniHA/CAIH "InitIAtive"** programme (launched early 2025) supports AI deployment, with €45,000 trophies — [UniHA InitIAtive](https://www.uniha.org/programmes-action/initiative-vous-accompagner-dans-le-deploiement-de-lintelligence-artificielle)
- **RESAH SAD "ALIAS"** (Achats de Logiciels d'Intelligence Artificielle en Santé) covers imaging diagnostic-aid AI — [RESAH](https://espace-acheteur.resah.fr/solutions-d-aide-au-diagnostic-en-imagerie-par-intelligence-artificielle)
  - A secondary source reports a RESAH generative AI assistant framework awarded in September 2026 to Orange Business and COM NETWORK. Not verified on a RESAH primary page — [ethanolle.com](https://ethanolle.com/ia-hopital/)
- **Mistral AI public-sector deals found:** a Ministère des Armées framework agreement, a Mistral–SAP sovereign public-administration partnership (France–Germany), and an extended Microsoft partnership (July 2026). I found no Mistral partnership with AP-HP or any French hospital — [Acteurs Publics (Armées)](https://acteurspublics.fr/articles/le-ministere-des-armees-signe-un-accord-cadre-avec-le-champion-francais-de-lia-mistral/); [Acteurs Publics (SAP)](https://acteurspublics.fr/articles/mistral-sap-la-france-et-lallemagne-concluent-un-partenariat-pour-renforcer-lia-dans-ladministration/); [Microsoft, July 2026](https://news.microsoft.com/source/emea/2026/07/microsoft-et-mistral-renforcent-leur-partenariat-strategique-pour-offrir-aux-organisations-davantage-de-choix-de-controle-et-de-flexibilite-dans-le-deploiement-dune-ia-de-pointe/?lang=fr); [medecine.ai](https://medecine.ai/article/mistral-medi-2026)
- **Synapse Medicine** works with AP-HP Sorbonne Université on medication reconciliation. A MedGPT deployment to SAMU/SMUR teams at CHU de Bordeaux was reported in April 2026 by a low-reliability source — [medecine.ai](https://medecine.ai/article/mistral-medi-2026)

### Inferences
- A sovereignty preference (98% of caregivers want national or European tools, see section 5) combined with HDS and in-walls hosting (Montpellier) means a new platform should offer sovereign hosting and model choice, such as Mistral or open models on HDS.
- Being listed in a central purchasing catalogue (UniHA/CAIH, RESAH) is the realistic route to reach the many CH with no AI and no data scientists.

### Gaps
- I found no current figures on the AP-HP EDS, HCL or CHU de Rennes (eHOP) generative AI projects.
- The 2026 Health Data Hub status (hosting migration, sovereignty dispute) was not researched within budget.
- I found no PariSanté Campus hospital-automation programmes.
- I found no explicit 2026 government "plan IA à l'hôpital" document beyond the strategy, the DGOS AMI and France 2030.
- I found no UniHA or RESAH tender specifically for ambient scribes.

---

## 5. Evidence and risks: accuracy, hallucination, French benchmarks, liability, sentiment

### Takeaway
French-language evaluation exists mainly for medical question answering and NLU (DrBenchmark, FrenchMedMCQA), not for clinical summary faithfulness. The best 2026 error data for scribes is foreign: about one note in three had a verified failure [UK/US]. Caregiver usage is high but largely through non-sanctioned tools (ChatGPT), and trust in accuracy is declining.

### Cited Findings
- **DrBenchmark.** The first public French biomedical NLU benchmark, with 20 tasks — [arXiv 2402.13432](https://arxiv.org/abs/2402.13432); [DrBenchmark site](https://drbenchmark.univ-avignon.fr/)
- **FrenchMedMCQA.** 3,105 questions from French pharmacy specialisation exams (test set 622) — [DrBenchmark GitHub](https://github.com/DrBenchmark/DrBenchmark)
- On FrenchMedMCQA, GPT-4.1 scores 0.79 EMR — [CareMedEval, arXiv 2511.03441](https://arxiv.org/html/2511.03441)
- Open-source models lack systematic evaluation in medical French. Mixtral-8×22B scored about 66% and showed insufficient internal consistency for safe clinical use — [ResearchGate, Benchmarking open-source LLMs in medical French](https://www.researchgate.net/publication/405126130_Benchmarking_Open-Source_Large_Language_Models_in_Medical_French)
- **[UK/US] "One note in three" (arXiv 2608.31017, 31 August 2026).** Three unnamed deployed commercial scribes, 142 consultations, 565 notes. 31.3% of notes (95% CI 27.0–35.6) contained a verified failure, or 24.8% excluding invented identity and dates. Failures cluster in allergies and medications, invented patient identity, and history recorded as examination. Omissions made up 23.1% of errors, against 54–86% in prior audits. Depending on review standard, 28%–97% of notes are flagged, so the measuring instrument drives the rate — [arXiv](https://arxiv.org/abs/2608.31017)
- **Acsel / Toluna barometer 2026** (n = 273 professionals, July–August, small sample): 91% use AI and 43% daily. 88% of users use ChatGPT, while only 24% have a secure tool from their organisation. 47% never tell patients. Only 28% rate AI's contribution to diagnostic accuracy positively, down 12 points year on year. 98% consider national or European tools important — [jechange.fr](https://www.jechange.fr/assurance/mutuelle-sante/news/soignants-91-pourcent-utilisent-ia-43-pourcent-chaque-jour-moitie-n-informent-jamais-patients); [Toluna](https://tolunacorporate.com/fr/barometre-data-ia-en-sante-2026/)
- **PulseLife e-santé barometer 2026** (n = 840, December 2025–January 2026, self-selected sample): 54% of caregivers and 60% of doctors view generative AI positively — [PulseLife](https://pulselife.com/fr-fr/blog/post/barometre-e-sante-2026)
- **CNEH qualitative study** on nurses ("Vers l'Infirmier Augmenté", May 2026) — [AFDS PDF](https://afds-directeurs-soins.fr/wp-content/uploads/2026/06/ETUDE-IA-IDE-CNEH-PROSPECTIVE-2026.pdf)
- **Montpellier clinicians** warned of oversimplification and loss of nuance. They stressed the need for human review and for keeping their own knowledge current to correct AI, which is a deskilling concern. Unions expressed job fears — [France 24](https://www.france24.com/fr/info-en-continu/20260615-un-grand-h%C3%B4pital-de-montpellier-teste-l-ia-%C3%A0-tous-les-%C3%A9tages)
- In the UniHA–CAIH 2025 survey, 42% of hospital staff doubt reliability and only 6% have been trained — [FHF–UniHA–CAIH](https://www.uniha.org/sites/default/files/2026-07/CP-FHF-UniHA_Barometre2ndeedition.pdf)
- Human validation is built into every French deployment found: Poitiers (the doctor corrects), Lifen (sends after validation), Montpellier (medical validation of lettres de liaison), coding (DIM/TIM validate complex stays) — sources above.

### Inferences
- "Shadow AI" (ChatGPT with personal tools: 32% of hospital staff, 88% of AI-using caregivers in the Acsel sample) is the main de facto competitor and a compliance risk. A sanctioned, HDS-hosted tool fills a recognised gap.
- Allergies, medications and patient identity are the riskiest fields for generated notes. A platform should source these deterministically from structured data, not from free generation.

### Gaps
- I found no French-language benchmark of hallucination or faithfulness in clinical summaries or discharge letters.
- Liability doctrine for AI-drafted documents in France (beyond the AI Act and the "human guarantee" principle) was not researched within budget.
- I found no French data on deskilling.

---

## 6. Gap analysis: high-volume repetitive tasks not addressed by current products

### Takeaway
Current products each cover one slice: the consultation note (scribes), inbound and outbound documents (Lifen), PMSI coding (Ospi, Sancare, Parallel), triage (pilots). I found no product addressing cross-application data consolidation, re-entry of patient demographics across non-integrated software, or pre-filling of administrative forms. That is the plausible white space, though it is an inference from absence of evidence.

### Cited Findings
- Lifen addresses part of the double entry for inbound documents ("free hospital workers from double-entry"), but it is scoped to document integration and identity matching — [Lifen Integration](https://www.lifen.fr/en/care/lifen-integration)
- In the FHF survey, 54% of hospital staff think AI improves administrative process efficiency and 83% of establishments cite operational efficiency as the top benefit. Yet 45% report no AI solution at their establishment — [FHF–UniHA–CAIH](https://www.uniha.org/sites/default/files/2026-07/CP-FHF-UniHA_Barometre2ndeedition.pdf)
- The DGOS 2026 AMI targets logistics and stock management, not clinical-administrative data re-entry — [DGOS note 2026/75](https://bulletins-officiels.social.gouv.fr/sites/textes-officiels/files/2026-06/SFHH2613130N_0.pdf)
- Montpellier's in-house programme is the closest to a "unified" approach (summarising exams, analyses and treatments across sources at admission). It is a single-CHU, €14.9M, in-house build — [France 24](https://www.france24.com/fr/info-en-continu/20260615-un-grand-h%C3%B4pital-de-montpellier-teste-l-ia-%C3%A0-tous-les-%C3%A9tages)

### Inferences
- Unaddressed or weakly addressed areas, based on absence in all sources reviewed:
  1. Cross-application consolidation: DPI, lab, imaging, pharmacy, admission (GAM) and specialty software into one patient view or synthesis for the stay.
  2. Re-entry of identity and demographics across non-interfaced applications (INS, admissions, specialty modules).
  3. Pre-filling of recurring forms (transfer requests via ViaTrajectoire-type tools, MDPH and social forms, transport, certificates, SSR/SMR admission files).
  4. Nursing documentation and handover (transmissions ciblées). Scribes target physicians.
  5. Discharge letter assembly for mid-size CH without CHU-scale data teams.
- Positioning implication: integrate with incumbents (Lifen for document flows, DPI vendor coding modules, possibly scribes) rather than replace them. Compete on orchestration across applications, sovereign HDS hosting, field-level provenance for allergies, medications and identity, and published measured outcomes, which no French competitor currently provides.

### Gaps
- I found no French time-and-motion data quantifying time spent on demographic re-entry or form filling in 2026. This should be sourced from DREES, ANAP or nursing time studies by another researcher.
- I did not research agentic or RPA vendors in French hospitals (UiPath, Blue Prism, French RPA integrators). Their presence in admission and billing back-offices is unknown here.
