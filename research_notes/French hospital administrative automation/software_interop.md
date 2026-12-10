# Software landscape and interoperability standards in French hospitals (state as of late 2026)

Research date: 2026-12-10. 17 tool calls were used. Several primary sources could not be read: the Atlas des SIH PDF on sante.gouv.fr is behind a captcha, and no full-text Cour des comptes PDF was fetched. Statements below that come from secondary blogs (bob-le-developpeur.com, application-sante-numerique.fr, hopitalweb2.com) are labelled as such. Blog figures should be checked against official ANS or DNS sources before anyone relies on them.

## 1. Hospital IS categories, vendors, market shares and how many applications a hospital runs

### Takeaway
A French hospital IS (SIH) is a set of dozens to hundreds of separate applications. The Cour des comptes (2016) counted 80–300 per establishment and 518 at HCL, and figures of up to about 1,000 are cited for the largest CHUs. The DPI market is concentrated among a few European vendors: Dedalus (DxCare/Orbis), Softway Medical (Hopital Manager), Docaposte Santé (ex-Maincare, M-CrossWay) and SIB (Sillage), with Evolucare and Cegedim also present. I found no public, reliable DPI market-share percentages for 2025–2026.

### Cited Findings
**Number of applications**
- Cour des comptes (2016): "Dans de nombreux établissements, les SIH comptent entre 80 et 300 applications informatiques propres à des processus", with 518 at the Hospices Civils de Lyon. — [Cour des comptes, RALFSS 2016, ch. VIII](https://www.ccomptes.fr/sites/default/files/EzPublish/20160920-rapport-securite-sociale-2016-modernisation-systemes-information-hospitaliers.pdf)
- CHU de Rouen: a DSI of about 100 people manages 250–300 applications and more than 150 databases (date not stated on the page). — [Solutions Numériques](https://www.solutions-numeriques.com/dossiers/securite-et-dossier-patient-les-cles-de-la-transformation-du-chu-de-rouen/)
- CHU de Brest: about 180 applications, some general and some specific to a single service. — [CHU Brest](https://www.chu-brest.fr/nous-connaitre/en-ce-moment/lhopital-compte-180-applications-informatiques)
- Up to about 1,000 applications in the largest CHUs, per DSIH's summary of Cour des comptes recommendations on hospital cybersecurity (2025 report). — [DSIH](https://dsih.fr/articles/5732/recommandations-de-la-cour-des-comptes-sur-la-securite-informatique-des-etablissements) (search snippet only; the article was not fetched)
- Atlas des SIH 2020 (DGOS/ATIH, published Nov 2021): 2,653 establishments answered the oSIS survey (84% of French establishments). 97% had started computerising the patient record and 76% had finished. — [Atlas SIH 2020](https://sante.gouv.fr/IMG/pdf/atlas_2020_-_vf.pdf), via search snippet (the PDF is blocked by a captcha; an alternative copy is at [ATIH](https://www.atih.sante.fr/sites/default/files/content/documents/atlas_sih_2020_vf.pdf))
- The Atlas reports on the supply side, but the edition is unclear: 358 registered companies (+5% vs 2019) and 1,035 software products (+9.4%). — search snippet relaying the Atlas ([Hospitalia](https://www.hospitalia.fr/m/La-DGOS-publie-le-nouvel-Atlas-des-systemes-d-information-hospitaliers_a1167.html)); needs verification.
- The Atlas collects, for each function, the software and vendor each establishment declares, checked against the RELIMS referential. — [Atlas SIH 2020](https://sante.gouv.fr/IMG/pdf/atlas_2020_-_vf.pdf)

**Vendors**
- DPI vendors named in the Black Book "France: State of Acute Care EHR and Digital Health 2026" (released 26 Feb 2026; survey of 267 French hospital CIOs, IT leaders and clinician managers in Q1 2026):
  - Profiled: Dedalus France (DxCare/ORBIS), Maincare, SIB (Sillage), Softway Medical and Cegedim Santé.
  - Also discussed: InterSystems, Epic, Oracle Health, Altera, Philips and MEDITECH.
  - Doctolib is cited for access, scheduling and patient communications.
  - The release gives no market shares. — [Black Book press release](https://www.newswire.com/news/black-book-research-releases-france-state-of-acute-care-ehr-and-22733061)
- Black Book survey results (Q1 2026):
  - 79% of respondents require doctrine-aligned document exchange in procurement.
  - 95% have formalised cyber-resilience requirements in EHR contracts.
  - 80% expect new projects to be cloud or hosted (HDS).
  - 60% have GHT-led platform consolidation or major harmonisation under way.
  - 29% have adopted clinical documentation automation beyond pilots. — [Black Book](https://www.newswire.com/news/black-book-research-releases-france-state-of-acute-care-ehr-and-22733061)
- Dedalus Orbis is said to equip AP-HP, and Dedalus DxCare was referenced Ségur Vague 2 in Feb 2026. Maincare now operates as Docaposte Santé (ex-Maincare), with M-CrossWay in 130 establishments including 7 CHU/CHR. Softway Medical's Hopital Manager was "Best in KLAS" 2025. — search-engine synthesis of several pages; the primary pages were not individually verified ([search context incl. Black Book](https://www.newswire.com/news/black-book-research-releases-france-state-of-acute-care-ehr-and-22733061))
- A blog (June 2026) names Dedalus, Softway Medical and Hexagone Santé as France's dominant DPI vendors. It also says Epic called France a "strategic market" in 2025. — [hopitalweb2.com](https://hopitalweb2.com/dpi-dependance-structurelle-editeurs-hopital/) (blog; secondary)
- Evolucare's HopitalWeb 5.1.0 was referenced on the DSR DPI Vague 2 (profil Général), effective 24 June 2026. — [DSIH](https://dsih.fr/articles/6346/segur-vague-2-le-dpi-hopitalweb-510-devolucare-reference-sur-le-couloir-hopital); [Evolucare](https://www.evolucare.com/fr/hopitalweb-5-1-0-est-reference-segur-du-numerique-en-sante-dsr-dpi-vague-2/)
- Laboratory (SIL): the Atlas lists MIPS France, Technidata, Agfa HealthCare, Inlog and Medasys as the main hospital lab-software vendors. 79% of CHU/CHR have a lab management solution. — [Biologiste365 on Atlas SIH](https://www.biologiste365.fr/4130-atlas-des-sih-79-des-chu-et-chr-disposent-d-une-solution-de-gestion-de-laboratoire/)
- A SESAM-Vitale market study (2023) reportedly credits Dedalus France with more than 80% of the laboratory software segment. This is a search-engine summary and the scope (ville vs hospital) is unclear. — [SESAM-Vitale étude de marché 2023](https://www.sesam-vitale.fr/documents/d/sesam-vitale/etude_de_marche_2023_des_entreprises_du_numerique_en_sante)
- Emergency department (urgences): the CHU de Grenoble bought licences for "Medunion Urgences" in 2021 without competitive tendering. — [TED notice](https://ted.europa.eu/en/notice/198050-2021/pdf)
- EAI: Enovacom (Orange Business group) says its tools manage health data in "plus d'un hôpital sur deux" in France. This is a vendor claim. — search synthesis (vendor page not fetched)

### Inferences
- A unified-platform proof of concept should expect a mid-sized CH to run about 80–300 applications and a CHU 250–1,000. Even a "single DPI" GHT still runs separate applications for:
  - lab (SIL)
  - RIS/PACS
  - pharmacy
  - operating theatre (bloc)
  - HR and staff scheduling
  - finance (GEF)
  - PMSI
  - document management (GED)
  - messaging
  - EAI
- These come from many different vendors. A credible proof of concept therefore has to coexist with these systems through interfaces rather than replace them all.
- The figures span 2016–2025 and use different scopes. Treat them as order-of-magnitude only.

### Gaps
- **No verified DPI market-share percentages for France in 2025–2026.** Xerfi, the SESAM-Vitale studies and Black Book are paywalled or do not publish shares.
- **No sourced vendor lists for most categories:** urgences, bloc, pharmacy, RH/planning, bed management, PMSI, GED, GAM. Vendors commonly named in the trade, but not verified in this session:
  - Urgences: Terminal Urgences, ResUrgences (Berger-Levrault) and DPI modules.
  - Pharmacy: Pharma (Computer Engineering).
  - GEF/finance: Magh2 / Qualiac.
  - RH and planning: Agiletime, Octime, Gestor.
  - PMSI: Web100T, Medsoc.
  - RIS/PACS: Xplore (EDL), Agfa, Philips, GE, Carestream.
  - The Atlas SIH vendor tables (blocked) are the primary source for these.
- **No 2023–2025 edition of the Atlas des SIH was retrieved.**
- **No count of "platforms a clinician logs into per shift" was found.**

## 2. GHT convergence, HOP'EN, Ségur du numérique (Vagues 1 & 2, SONS, DSR)

### Takeaway
GHT IS convergence was legally due in 2021, but the Cour des comptes judged it "inaboutie" in 2020 and again in 2025. Funding now comes in two streams:
- **Ségur (vendor-side).** SONS funding is paid to vendors (éditeurs) that meet a DSR. Vague 2 hospital DPI and PFI referencing closed in 2026 with 28 DPI and 21 PFI referenced.
- **HOP'EN 2 (hospital-side, usage-based).** Phase 2 runs 2026–2028. It includes HospiConnect (€61.3M) for professional identification (Pro Santé Connect) and DMP access from the DPI, plus €41.4M for regional projects.

### Cited Findings
- Cour des comptes, GHT report (2020, covering 2014–2019): convergence was "inaboutie" and often reduced to plain application interoperability. Only 45% of GHTs planned a single DPI. The Cour recommended making single, convergent applications mandatory in each GHT. — [Cour des comptes 2020](https://www.ccomptes.fr/system/files/2020-10/20201008-rapport-Groupements-hospitaliers-de-territoire.pdf); [APM](https://www.apmintelligence.com/deps_libre?id=152)
- Cour des comptes (Jan 2025, hospital cybersecurity): most GHTs now have a single SI master plan (schéma directeur), but convergence across the 136 GHTs remains "très inégale". The Cour suggests giving GHTs legal personality. — [Le Monde Informatique](https://www.lemondeinformatique.fr/actualites/lire-la-cour-des-comptes-au-chevet-de-la-securite-des-etablissements-de-sante-95661.html)
- An IGF 2026 annex says the DNS wants to relaunch monitoring of GHT convergence, and recalls that the legal target date was 2021. — [IGF 2026 annexe 9](https://www.igf.finances.gouv.fr/files/live/sites/igf/files/contributed/Rapports%20de%20mission/2026/2025-E-023%20Annexe%209.pdf)
- HOP'EN 2 phase 2 was launched by instruction DNS/2025/180 of 29 Dec 2025. — [BO instruction](https://bulletins-officiels.social.gouv.fr/sites/textes-officiels/files/2026-01/SFHL2536562J.pdf); [ANS webinar 18/12/2025](https://esante.gouv.fr/sites/default/files/media_entity/documents/hopen2--phase-2_webinaire-presentation-programme_20251218.pdf)
- HOP'EN 2 funding in the circulaire of 4 Dec 2026 is about €103M, split as follows:
  - **HospiConnect, €61.3M.** Covers secure professional identification and DMP access from the DPI. Open to establishments that met the June 2026 milestone. Runs 2026–2028 with annual payments.
  - **Regional projects, €41.4M.** Four priorities: digital-maturity catch-up, ED congestion and pathway management, health-product logistics, and HR working time and staff scheduling.
  - **Other allocations:** €3.6M for hospital health data warehouses (EDSH); €0.5M for Sémaphore purchasing; €0.2M for SIMPHONIE; >€0.1M for ROC. — [DSIH](https://dsih.fr/articles/6494/hopen-2-103-millions-deuros-pour-quelles-priorites-numeriques-a-lhopital)
- In a GHT, the support establishment applies and files evidence for all legal entities. HOP'EN 2 will not fund usage targets met with a new solution that sits outside the GHT convergence plan. Solutions already in production are accepted. — [Tools4ever on HospiConnect](https://www.tools4ever.fr/blog/2026/hospiconnect-programme-2026-2028/); [Caducée](https://www.caducee.net/actualite-medicale/16887/hop-en-2-calendrier-2026-depots-et-preuves-a-securiser.html); [HOP'EN 2 page](https://sante.gouv.fr/systeme-de-sante/numerique-en-sante/sih/programme-hop-en/article/hopen-2)
- Ségur du numérique: about €2B in total. Vague 1 (2021–2023) covered:
  - INS management
  - standardised discharge documents
  - sending documents via MSSanté and to DMP / Mon espace santé — [bob-le-developpeur guide, Oct/Nov 2026](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet) (blog)
- Vague 2 hospital (DPI) DSR and funding call dated 12 Dec 2025. The evidence-file deadlines were 31 Mar 2026 and 30 Jun 2026. — [ANS dispositif DPI Vague 2](https://industriels.esante.gouv.fr/segur-numerique-sante/vague-2/dispositif-dpi-couloir-hopital); [DSR-HOP-DPI-Va2](https://esante.gouv.fr/sites/default/files/media/document/DSR-HOP-DPI-Va2.pdf); [DSR-HOP-PFI-Va2](https://esante.gouv.fr/sites/default/files/media/document/DSR-HOP-PFI-Va2.pdf)
- Vague 2 status, per a blog that is not an official source:
  - 57 solutions referenced: 28 DPI, 21 PFI, 6 DRIMbox and 2 RIS.
  - The advance-payment window for hospitals closed on 23 Sep 2026.
  - Services must be delivered by 22 Jun 2027 and balances claimed by 28 Sep 2027. — [bob-le-developpeur](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet)
- What Vague 2 adds to the DSR (same blog):
  - DMP consultation from inside the DPI, with "AIR simplifié" 2-factor authentication.
  - Automatic background DMP feeding and historical back-loading.
  - Automatic integration of documents received by MSSanté when the qualified INS matches.
  - Pro Santé Connect becomes the mandatory electronic ID for professionals.
  - A PASSI-certified penetration test (OWASP Top 10 based).
  - The DPI DSR has 114 requirements, 80 of them new. The PFI DSR has 48, and the PFI may be the DPI, an EAI or a separate product.
  - DPI–PFI flows are HL7 v2.
  - FHIR is not required in the Vague 2 DPI DSR, which is CDA/IHE-based. — [bob-le-developpeur](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet)
- SONS financing is paid by the ASP to the vendor, not to the hospital. It does not fund a change of software. Hospital caps (TTC), in four activity bands:
  - DPI: €6,875 to €106,250.
  - PFI: €6,187.50 to €42,750. — [bob-le-developpeur](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet)
- The Vague 2 deadlines were postponed in March 2025 and again in December 2025. — [hopitalweb2.com](https://hopitalweb2.com/dpi-dependance-structurelle-editeurs-hopital/)
- DMP feeding obligation (art. L.1111-15 CSP):
  - Sanctions voted in LFSS 2026 were struck down by the Conseil constitutionnel on 30 Dec 2025 on procedural grounds.
  - The draft LFSS 2027 includes a vendor penalty of up to 1% of French revenue, capped at €1M. It was not adopted at the time of writing. — [bob-le-developpeur](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet)

### Inferences
- A new unified platform that wants to be bought with public money in 2026–2028 must:
  - be referenced against the current DSR (DPI and/or PFI profile), or be deployed inside a GHT convergence plan;
  - support INS, MSSanté send and receive, DMP feed and consult, and Pro Santé Connect.
- The Vague 2 funding window for hospital DPIs has effectively closed. A newcomer would not get SONS money and would be competing against "free" Ségur upgrades of the incumbent vendors. This is a significant market barrier.
- Successive Cour des comptes reports describe GHT convergence as the national direction of travel. A product positioned as a GHT-wide shared layer fits that policy.

### Gaps
- No official ANS list of the 28 referenced Vague 2 DPIs by name was retrieved. It is available in the ANS directory of referenced solutions.
- No official Vague 1 results figures. No data on the current percentage of GHTs with a single DPI, GAM or other shared applications (the 2020 figure of 45% planned is old).
- The HOP'EN 2 phase 2 indicator targets were not retrieved.

## 3. National services a platform must integrate with

### Takeaway
The minimum national service set for a hospital platform in 2026 is:
- **INSi** (INS qualification teleservice)
- **DMP / Mon espace santé** (feed and consult)
- **MSSanté** (send, plus automatic receive and integration)
- **Pro Santé Connect** with e-CPS and CPS cards
- **ROR**
- **Annuaire Santé / RPPS**
- **Ordonnance numérique**, rolling out to hospitals in 2026–2027 for prescriptions dispensed in community pharmacies
- **ApCV and ADRi/CDRi** for billing and eligibility, plus SAS links for emergency and access flows

Mon espace santé is now heavily fed by hospitals.

### Cited Findings
- Mon espace santé, official review of 29 Jan 2026:
  - about 97% of the population has a profile, and 24 million are activated;
  - more than 420 million documents were deposited in 2025 (+40% vs 2024);
  - about 150,000 private-practice professionals and 3,800 establishments feed it. — [Assurance Maladie CP 29/01/2026](https://www.assurance-maladie.ameli.fr/sites/default/files/2026-01-29-cp-mon-espace-sante-quatre-ans.pdf)
- About 2.5 million monthly users (January 2026). — [Acteurs Publics](https://acteurspublics.fr/articles/25-millions-dutilisateurs-mensuels-pour-mon-espace-sante/)
- Conflicting figure: a blog reporting on the 14th Ségur committee (April 2026) claims 25M "active users" and 450M documents over 12 months. Its definitions differ from the official ones, so prefer the official figures. — [application-sante-numerique.fr](https://application-sante-numerique.fr/blog/mon-espace-sante-25-millions-utilisateurs-segur-numerique-2026/)
- Ordonnance numérique:
  - It is mandatory for community prescriptions and for hospital prescriptions dispensed in the community. Prescriptions written and dispensed inside a hospital are excluded. — [Ordre des pharmaciens, Nov 2024](https://www.ordre.pharmacien.fr/les-communications/focus-sur/la-revue/tous-pharmaciens-la-revue-n-26-novembre-2024/quand-et-comment-s-impose-l-ordonnance-numerique)
  - Hospital deployment is planned for 2026–2027. — [Vidal](https://www.vidal.fr/infos-pratiques/telesante-prescription-electronique-id16556.html)
  - Work is under way to open the workflow to hospital discharge prescriptions. — [ANS doctrine, ordonnance numérique](https://esante.gouv.fr/doctrine/ordonnance-numerique)
  - About 59,000 doctors used it in 2025. — [Vidal / GIE SESAM-Vitale](https://www.vidal.fr/actualites/37521-pres-de-59-000-medecins-ont-utilise-l-ordonnance-numerique-en-2025-gie-sesam-vitale.html)
  - The ANS Comité ENS of 30 Sep 2026 mentions "Référentiel Ordonnance Numérique v3", with controls from early Q1 2027 and an item titled "Obligation d'utilisation". — [Comité ENS 30/09/2026](https://esante.gouv.fr/sites/default/files/media/document/ComiteENS_30092026.pdf)
- HAS published a structured posology referential (Nov 2025), a prerequisite for structured e-prescription. — [HAS](https://www.has-sante.fr/upload/docs/application/pdf/2025-11/dir7/referentiel_structuration_posologie_des_medicaments.pdf)
- Pro Santé Connect (with CPS and e-CPS) is the mandatory professional e-ID in Vague 2. HospiConnect funds its hospital rollout over 2026–2028. — [bob-le-developpeur](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet); [DSIH](https://dsih.fr/articles/6494/hopen-2-103-millions-deuros-pour-quelles-priorites-numeriques-a-lhopital)
- Black Book's 2026 survey lists INS, Pro Santé Connect (CPS/e-CPS), MSSanté, Mon espace santé/DMP, Ségur and HDS hosting as the regulatory baseline that French hospital buyers name. — [Black Book](https://www.newswire.com/news/black-book-research-releases-france-state-of-acute-care-ehr-and-22733061)
- ROC (remboursement des organismes complémentaires / tiers payant) received more than €0.1M in the Dec 2026 circular. — [DSIH](https://dsih.fr/articles/6494/hopen-2-103-millions-deuros-pour-quelles-priorites-numeriques-a-lhopital)

### Inferences
- INSi plus PSC, DMP, MSSanté and ordonnance numérique are, in practice, required connectors. ROC, ADRi/CDRi and ApCV belong to the billing (facturation) chain that GAM handles. An MVP platform should design its identity layer around the qualified INS from day one.

### Gaps
- No 2026 figures were found for these services:
  - INSi qualification rates
  - MSSanté message volumes
  - ApCV adoption in hospitals
  - ROR or SAS integration obligations for hospitals
  - ADRi/CDRi usage
  - RPPS / Annuaire Santé FHIR API status
- The official ANS pages (esante.gouv.fr/segur/hopital, the services pages) were not fetched.

## 4. Standards: CI-SIS, HL7 v2, FHIR, CDA, IHE, terminologies

### Takeaway
In 2026, French hospital interoperability is still mostly HL7 v2 for internal flows (IHE PAM / HL7 France for identity and movements; DPI–PFI flows) and CDA R2 / IHE XDS for document sharing with the DMP. The ANS doctrine states that all CI-SIS volets will eventually move to FHIR R4, aligned with the EHDS. There is no firm cut-off date, and Ségur Vague 2 itself does not require FHIR. Terminologies are distributed via the ANS SMT, which offers FHIR terminology APIs and SNOMED CT under a national licence.

### Cited Findings
- **CI-SIS legal basis and content.** The CI-SIS is made binding ("opposable") by art. L.1470-5 CSP. It is structured in three layers:
  - Métier (content), e.g. CR de biologie, lettres de liaison;
  - Service (document sharing, care circle);
  - Transport (heavy-client synchronous transport and REST).
  - Its standards include DICOM, HL7 CDA, HL7 FHIR and IHE profiles. — [application-sante-numerique.fr, Sept 2026](https://application-sante-numerique.fr/developpement-application-sante/ci-sis-interoperabilite-fhir/)
- **ANS doctrine on FHIR.**
  - "A terme, l'ensemble des volets du CI-SIS seront basés sur le standard FHIR", with a transitional support phase for vendors.
  - New specifications should prefer a stable IHE profile or FHIR IG, then reuse what already exists in the framework.
  - The FHIR version is R4. — [ANS doctrine interopérabilité](https://esante.gouv.fr/doctrine/interoperabilite); [CI-SIS doctrine IG](https://interop.esante.gouv.fr/ig/doctrine/doctrine.html)
- **Interop'Santé** (the IHE France / HL7 France affiliate) maintains the French HL7 v2 extensions, HPRIM XML and PN13-IS. It published the Guide d'Interopérabilité Hospitalier in 2020. — [application-sante-numerique.fr](https://application-sante-numerique.fr/developpement-application-sante/ci-sis-interoperabilite-fhir/)
- **ANS test space** (interop.esante.gouv.fr) validates CI-SIS FHIR, HL7 France FHIR profiles and PAM (HL7 France) messages. — [ANS test space](https://interop.esante.gouv.fr/)
- **Projectathon 2026** (remote, 10–12 Mar 2026) tested:
  - mobile document sharing (PDSm / IHE MHD);
  - connection to the SMT FHIR terminology service. — [ANS Projectathon 2026](https://esante.gouv.fr/ens/evenements/projectathon-2026)
- **Ségur Vague 2** DPI requirements rely on CDA/IHE (XDS for the DMP) and HL7 v2 for DPI–PFI flows, without requiring FHIR. — [bob-le-developpeur](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet); [ducal.tech](https://www.ducal.tech/blog/fhir-r4-france-guide)
- **EHDS** (Regulation EU 2025/327, in force 26 Mar 2025):
  - EHR systems must support the European exchange format (EHRxF).
  - FHIR is the baseline for patient summary, e-prescription and dispensation, lab results, imaging reports and discharge reports. DICOM remains the standard for images.
  - Major obligations start in March 2029. — [application-sante-numerique.fr](https://application-sante-numerique.fr/developpement-application-sante/ci-sis-interoperabilite-fhir/); [hopitalweb2.com](https://hopitalweb2.com/dpi-dependance-structurelle-editeurs-hopital/)
- **Terminologies.**
  - The ANS Centre de Gestion des Terminologies publishes via the SMT (Serveur Multi-Terminologies), which offers FHIR CodeSystem, ValueSet and ConceptMap APIs and SPARQL.
  - Update cadence: LOINC every six months; SNOMED CT international monthly; the French SNOMED CT extension yearly in June; RUIM (drug reference) monthly.
  - The ANS is the SNOMED International national release centre and a LOINC translation centre. SNOMED CT use requires a licence, distributed via the SMT. — [application-sante-numerique.fr](https://application-sante-numerique.fr/developpement-application-sante/ci-sis-interoperabilite-fhir/)

### Inferences
- A 2026–2028 unified platform must be bilingual in its interfaces:
  - HL7 v2 (IHE PAM ADT A01–A08/A31 identity and movements, ORM/ORU orders and results, HPRIM residue in labs) to talk to the incumbent SIL, RIS, pharmacy and EAI;
  - CDA R2 / XDS for the DMP;
  - an internal FHIR R4 model (FR Core and ANS IGs) as the forward-looking core, to anticipate the CI-SIS migration and EHDS in 2029.
- Building FHIR-native internally, with HL7 v2 and CDA adapters, is consistent with the doctrine.
- PMSI coding (CIM-10, CCAM, GHM grouping via ATIH tools) and drug codes (UCD/CIP/ATC) remain separate national nomenclatures to support.

### Gaps
- The current FR Core version and the list of ANS FHIR IGs (ROR, Annuaire Santé, MSSanté, PDSm, eP) were not retrieved.
- No quantitative data on the share of HL7 v2 vs FHIR in hospital flows.
- The official status of SNOMED CT adoption in French hospitals beyond licence distribution was not found.
- The ATIH 2026 nomenclature calendar (CIM-10 FR, CCAM, NABM) was not checked.

## 5. Known problems: silos, re-typing, EAI, cost, vendor lock-in

### Takeaway
The structural problems have been documented for a decade:
- application sprawl;
- convergence reduced to point-to-point interoperability;
- interfaces billed separately, with an EAI layer (often Enovacom) in between;
- strong vendor dependence.

The Ségur programme improved document exchange but funds upgrades of incumbent software, not replacement. This reinforces lock-in.

### Cited Findings
- Fragmentation: 80–300 applications per establishment and 518 at HCL. — [Cour des comptes 2016](https://www.ccomptes.fr/sites/default/files/EzPublish/20160920-rapport-securite-sociale-2016-modernisation-systemes-information-hospitaliers.pdf)
- GHT "convergence" was often reduced to interoperability between applications instead of shared applications. — [APM on Cour des comptes 2020](https://www.apmintelligence.com/deps_libre?id=152)
- Lock-in mechanisms, per a June 2026 blog:
  - Inter-system interfaces are usually billed separately in contracts.
  - A phased DPI migration means running two DPIs for at least two years.
  - DSI and DG leaders carry personal career risk if a project fails.
  - Data flows more easily between sites that use the same vendor.
  - Quote from Lionel Reichardt: "Ces logiciels ne s'adaptent pas à l'organisation de l'hôpital." — [hopitalweb2.com](https://hopitalweb2.com/dpi-dependance-structurelle-editeurs-hopital/) (blog)
- SONS does not fund a change of software, only upgrades of referenced solutions. — [bob-le-developpeur](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet)
- In March 2026 the Conseil d'État judged Microsoft Ireland hosting of health data acceptable "under strict conditions" despite Cloud Act risk. This matters for sovereignty and hosting choices. — [hopitalweb2.com](https://hopitalweb2.com/dpi-dependance-structurelle-editeurs-hopital/) (secondary)
- The Vague 2 PFI function can be carried by the DPI, by an EAI or by a separate product. This confirms that the EAI layer is part of the referenced architecture. — [bob-le-developpeur](https://www.bob-le-developpeur.com/blog/segur-numerique-vague-2-guide-complet)
- 60% of surveyed French hospital IT leaders report GHT-led consolidation or harmonisation under way, and 80% expect cloud or hosted delivery for new projects. — [Black Book 2026](https://www.newswire.com/news/black-book-research-releases-france-state-of-acute-care-ehr-and-22733061)

### Inferences
- The most realistic place for a unified platform is a unifying layer that sits on top of or beside the incumbent DPI, GAM and departmental systems, rather than a rip-and-replace DPI. This would cover:
  - single sign-on through PSC/HospiConnect;
  - a single INS-qualified patient identity;
  - a unified worklist and portal;
  - automation of re-typing between GAM and DPI and between departmental systems.
- Such a layer would plug into the existing EAI using HL7 v2 and FHIR. Rip-and-replace is unfundable under Ségur and politically risky under GHT convergence plans.

### Gaps
- No quantitative source was found for:
  - time lost to re-typing between GAM and DPI;
  - typical EAI or interface costs per flow;
  - total SIH spend as a share of hospital budget in 2025–2026 (historically about 1.7–2% is cited, but no 2026 source was found).
- Enovacom's market claim was not verified on a primary page.
