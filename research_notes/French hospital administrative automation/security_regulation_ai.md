# Security, legal and regulatory requirements for a GenAI (self-hosted Mistral) platform processing patient data in French hospitals (state as of Dec 2026)

Method note: 15 web searches and fetches, run on 2026-12-10. Most findings come from search-result summaries of primary pages (esante.gouv.fr, cyber.gouv.fr, has-sante.fr, cnil.fr, docs.mistral.ai). Only docs.mistral.ai/models was fetched in full. Items marked **[UNVERIFIED]** come from background knowledge or a single secondary source and must be checked before they go into a final report.

---

## 1. Hosting and sovereignty: HDS, SecNumCloud, SREN, Health Data Hub

### Takeaway
Any third party that hosts personal health data for a hospital needs HDS certification under the 2024 referential (v2). v2 is the only valid version since 16 May 2026, requires ISO 27001:2022 as its base, and requires the data to be stored in the EU/EEA. Since the SREN decree of 14 April 2026, SecNumCloud is legally required only for the State, its operators and 6 GIPs, among them the ANS and the Health Data Hub (Plateforme des données de santé). It is not required for hospitals or private hosts in general, but it is the "best of the best" option.

### Cited Findings
- HDS referential v2 (2024): it removes the distinction between "hébergeur d'infrastructure physique" and "hébergeur infogéreur", requires the data to be stored in the EU, and builds in the SREN law of May 2024 — [CMS Law](https://cms.law/fr/fra/news-information/nouveau-referentiel-de-certification-des-hebergeurs-de-donnees-de-sante-hds); [ANS press release, JO publication](https://esante.gouv.fr/index%2ephp/espace-presse/publication-au-journal-officiel-du-referentiel-de-certification-hds-souverainete-des-donnees-et-ameliorations-du-referentiel)
- Transition: certification bodies had 6 months, to 16/11/2024. Already-certified hosts had 24 months, to **16/05/2026**. After that date only v2 certificates are valid and v1.1 certificates are no longer valid — [ANS FAQ transition](https://esante.gouv.fr/faq/comment-sorganise-la-transition-avec-la-nouvelle-version-du-referentiel); [ANS webinar March 2026](https://esante.gouv.fr/sites/default/files/media/document/20260318%20Webinaire%20HDS%20-%20v1.0_0.pdf); [ANS "six mois pour être prêt"](https://esante.gouv.fr/actualites/certification-hds-six-mois-pour-etre-pret)
- HDS 2024 can only be obtained on top of an ISO/IEC 27001:2022 certification — [ANS FAQ](https://esante.gouv.fr/faq/comment-sorganise-la-transition-avec-la-nouvelle-version-du-referentiel); [BSI referential](https://bsigroup.com/globalassets/localfiles/fr-fr/hds/ressources/referentiel-certification-hds-fr.pdf)
- An HDS evolution from v2.0 to v2.1, tied to the SREN law (extraterritorial-access protections, transparency), is being prepared with CNIL consultation. It appears in a TRIS notification to the European Commission. **No confirmed entry-into-force date found.** One secondary source cites a March 2026 decree whose sovereignty obligations would take effect in Sept 2026; **[UNVERIFIED]** — [ANS session collective Oct 2026](https://esante.gouv.fr/sites/default/files/media/document/20261007_ANS_SessionCollective_HDS%20v1.0.pdf); [TRIS notification](https://technical-regulation-information-system.ec.europa.eu/it/notification/25159/text/D/FR); [Squire Patton Boggs](https://larevue.squirepattonboggs.com/certification-des-hebergeurs-de-donnees-de-sante-hds-date-limite-pour-la-mise-en-conformite-selon-le-nouveau-referentiel.html)
- Legal basis of HDS: Code de la santé publique art. L1111-8 and R1111-8-8 onwards — [Légifrance CSP L1111-8](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006685776) **[article ID not verified this session]**
- SREN law art. 31: **décret n° 2026-272 of 14 April 2026**, in force 17 April 2026. It makes SecNumCloud-qualified cloud mandatory for "sensitive data" held by State administrations, their operators and 6 GIPs, including the **ANS and the Health Data Hub**. Private actors are not directly covered, and HDS remains the base regulatory requirement for health hosts. The definition of sensitive data covers secrets under CRPA L311-5 and data "relating to the protection of the health and life of persons". The DINUM published a vade-mecum in Feb 2026. An arrêté of 14 April 2026 frames temporary derogations for projects already under way — [Banque des Territoires](https://www.banquedesterritoires.fr/secnumcloud-6-gip-assujettis-les-donnees-sensibles-enfin-definies); [DAJ Bercy fiche technique, 6 May 2026](https://www.economie.gouv.fr/daj/nouvelle-fiche-technique-sur-la-mise-en-oeuvre-de-larticle-31-de-la-loi-du-21-mai-2024-visant-securiser-et-reguler-lespace-numerique-associee-des); [Lextenso](https://www.labase-lextenso.fr/l-essentiel-droit-du-numerique/2026-n6/cloud-souverain-et-donnees-sensibles-de-l-etat-le-decret-du-14-avril-2026-etape-attendue-d-une-souverainete-en-chantier-DNU100g1); [Acteurs publics](https://acteurspublics.fr/articles/letat-clarifie-enfin-la-liste-des-entites-concernees-par-la-loi-sren/)
- A text under discussion would extend art. 31 to local authorities with more than 30,000 inhabitants. Status not verified — [Banque des Territoires](https://www.banquedesterritoires.fr/secnumcloud-6-gip-assujettis-les-donnees-sensibles-enfin-definies)
- Health Data Hub controversy, background: in 2021 the Conseil d'État validated hosting on Azure while noting the risk of US access — [Le Monde Informatique](https://www.lemondeinformatique.fr/actualites/lireamp-le-conseil-d-etat-valide-l-hebergement-du-health-data-hub-dans-azure-99707.html)
- Health Data Hub: France picked **Scaleway** to replace Microsoft Azure, with go-live expected late 2026 to early 2027. The government promised the SecNumCloud cutover by end-2026. Sources disagree on the exact date — [Euronews, 24 Apr 2026](https://www.euronews.com/health/2026/04/24/france-moves-public-health-data-from-microsoft-to-french-cloud-provider); [Next.ink](https://next.ink/223140/health-data-hub-le-gouvernement-promet-une-bascule-sur-secnumcloud-dici-fin-2026/)

### Inferences
- A vendor platform hosted outside the hospital's own data centre must run on an HDS-v2-certified host, or the vendor must hold HDS itself if it operates the hosting. If the platform is deployed on-premises inside the hospital, the hospital is not "hosting for a third party" and HDS is not triggered. On-prem is therefore the lightest regulatory path and also the most sovereign.
- "Best of the best": choose a host that is both SecNumCloud 3.2-qualified and HDS-certified, with no non-EU parent company (immune to the CLOUD Act). This is required if the customer is ANS, the HDH or a State operator, and it future-proofs the platform against an extension of art. 31 or HDS v2.1.
- "Doctrine cloud au centre" (circular of 2021, updated 2023) applies to State administrations rather than to hospitals (EPS). **[UNVERIFIED this session]**

### Gaps
- Exact content and date of HDS v2.1 and of any 2026 sovereignty decree for HDS hosts.
- Whether public hospitals (EPS) count as "opérateurs de l'État" under art. 31. Most likely not, since EPS are not State operators, but this was not confirmed.
- SecNumCloud version 3.2 and the list of qualified offers were not checked this session.

---

## 2. PGSSI-S, electronic identification (e-CPS, Pro Santé Connect), secret médical, traceability

### Takeaway
The PGSSI-S référentiels are made legally opposable by arrêté under CSP L1110-4-1. The identification référentiel requires strong authentication of professionals: CPS card, e-CPS app or Pro Santé Connect. Other electronic identification means need a conformity attestation by **31/12/2026**, and the target is convergence on a "substantial" eIDAS-level guarantee through Pro Santé Connect by 2029. Every access must be attributable to a person (imputabilité) and traced.

### Cited Findings
- Non-Pro Santé Connect electronic identification means must obtain a conformity attestation to the référentiel **before 31/12/2026** (from an ANS page; the date was not checked against the arrêté) — [ANS doctrine sécurité](https://esante.gouv.fr/doctrine/securite); [ANS Pro Santé Connect / IGC Santé](https://esante.gouv.fr/doctrine/pro-sante-connect-igc-sante)
- CPE/CPA cards are no longer allowed. CPS and e-CPS remain valid. Other means, such as FIDO2 keys, can be activated through e-CPS — [ANS JNMS 2026 workshop, identité électronique](https://esante.gouv.fr/sites/default/files/media/document/Atelier%2001_Identit%C3%A9%20%C3%A9lectronique_JNMS%202026.pdf)
- Roadmap: update of the **arrêté of 4 April 2022** (PGSSI-S identification référentiel) planned for Q1 2026. e-CPS assurance is being raised through derivation from France Identité Numérique. In Q2 2026, windows open for hospitals to become identity providers and for FIDO2 key makers to list their products — [ANS Pro Santé Connect / IGC Santé](https://esante.gouv.fr/doctrine/pro-sante-connect-igc-sante)
- Target: converge on the "substantiel" guarantee level through Pro Santé Connect by **2029** — [ANS SantExpo 2026, PSC niveau 2](https://esante.gouv.fr/sites/default/files/media/document/Santexpo%202026%20-%20Pro%20Sant%C3%A9%20Connect%20niveau%202%20-%20CAP%20sur%20la%20trajectoire%20europ%C3%A9enne.pdf)
- New versions of the PGSSI-S référentiels were announced for early 2026 — [ANS PGSSI-S](https://esante.gouv.fr/produits-services/pgssi-s); [ANS Doctrine 2026 changes](https://esante.gouv.fr/sites/default/files/media_entity/documents/doctrine-2026_modifications_20251125.pdf)
- Secret médical and information sharing: CSP **L1110-4** covers the right to privacy and medical secrecy. Sharing is allowed between professionals in the same "équipe de soins" when strictly necessary for care, and outside it the patient must be informed and can object. L1110-4-1 makes the PGSSI-S security référentiels opposable — [Légifrance CSP L1110-4](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000033862549) **[content from background knowledge; article ID not verified]**

### Inferences
Mandatory controls for the platform:
- Clinicians authenticate through Pro Santé Connect (OIDC) or CPS/e-CPS. Any other means, such as a hospital AD with MFA, needs a PGSSI-S conformity attestation by end-2026.
- Admin staff without an RPPS number are covered by the hospital's own IdP, which must meet the PGSSI-S référentiel for "personnes physiques" (the hospital may become an IdP in the PSC federation).
- No shared accounts.
- Access control must enforce the "équipe de soins" scope, i.e. ABAC on the patient-care relationship.
- Break-the-glass must be logged with a justification and reviewed afterwards.
- Logs must cover who accessed which patient record, when, and from where.
- AI service accounts need distinct identities so that both the AI action and the human who triggered it are attributable.

### Gaps
- Exact text of the 2026 version of the identification référentiel and whether the 31/12/2026 deadline was postponed.
- Specific PGSSI-S traceability référentiel (minimum log retention). Not fetched.

---

## 3. GDPR and CNIL rules for health data and AI

### Takeaway
Health data is a special category under GDPR art. 9. Processing it with innovative technology (AI) at scale makes a DPIA (AIPD) mandatory under art. 35 and the CNIL list. The CNIL finalised its AI-development recommendations in July 2025 and published a checklist. The HAS guide on generative AI was written with the CNIL.

### Cited Findings
- The CNIL finalised its recommendations on developing AI systems in July 2025. They come with a summary sheet and a **verification checklist** ("liste de vérification"), plus sheets on legitimate interest (June 2025, including web-scraping conditions) and on data annotation and security (22 July 2025) — [CNIL finalisation](https://cnil.fr/fr/ia-finalisation-recommandations-developpement-des-systemes-ia); [CNIL checklist PDF](https://www.cnil.fr/sites/default/files/2025-07/ia_liste_de_verification.pdf); [CNIL intérêt légitime](https://cnil.fr/fr/recommandations-developpement-ia-interet-legitime)
- The CNIL says it favours "inter-régulation" with health authorities in the health sector. Its 2025-2028 strategic plan foresees sector-specific recommendations — [CNIL recommandations RGPD-IA](https://cnil.fr/fr/developpement-systemes-dia-les-recommandations-de-la-cnil-pour-respecter-le-rgpd)
- The HAS generative AI guide was produced "in collaboration with the CNIL" — [HAS](https://has-sante.fr/jcms/p_3703115/fr/premieres-clefs-d-usage-de-l-ia-generative-en-sante)

### Inferences
Checklist, from GDPR and established CNIL doctrine. These points were **not re-verified this session**, so check them against cnil.fr:
- DPIA before go-live.
- Records of processing (art. 30).
- DPA contract (art. 28) with the vendor and the host.
- Legal basis: public-interest mission (art. 6.1.e) and care management (9.2.h) for operational use. Any reuse for research or model fine-tuning needs a separate basis: CNIL référentiels/MR-00x or an authorisation, possibly an EDS (entrepôt de données de santé) référentiel.
- Minimise and pseudonymise prompts.
- No reuse of prompts or outputs for training without a legal basis.
- Information to patients.
- Logging retention is proportionate.
- Self-hosting Mistral avoids international transfers (no Chapter V issue).

### Gaps
- No CNIL health-specific AI recommendation or updated EDS référentiel (2026) was found in this session.
- No 2026 CNIL sanctions on hospitals were researched.

---

## 4. EU AI Act (as amended by the Digital Omnibus), MDR interplay, HAS and CNIL guidance

### Takeaway
The Digital Omnibus on AI, agreed on 7 May 2026 and adopted as Regulation (EU) 2026/1744 per the EP legislative train, **postponed** the high-risk obligations:
- Annex III stand-alone systems: from 2 Aug 2026 to **2 Dec 2027**.
- Annex I systems embedded in products such as medical devices: from 2 Aug 2027 to **2 Aug 2028**.

An administrative-automation tool that does not influence diagnosis or treatment is generally **not high-risk**. It is subject to transparency (art. 50), AI literacy (art. 4, since Feb 2025) and GPAI rules on the model provider side. It becomes a medical device, and then high-risk AI if MDR class IIa or above, once its intended purpose is medical: diagnosis, prognosis, treatment or monitoring.

### Cited Findings
- Omnibus provisional deal on 7 May 2026. Annex III high-risk moves to 2 Dec 2027 and Annex I to 2 Aug 2028, previously 2 Aug 2026 and 2 Aug 2027. Providers must register in the EU database even when they consider their system exempt from high-risk classification — [Hogan Lovells](https://www.hoganlovells.com/en/publications/eu-legislators-agree-to-delay-for-highrisk-ai-rules); [Gibson Dunn](https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/); [White & Case](https://www.whitecase.com/insight-alert/eu-agrees-digital-omnibus-deal-simplify-ai-rules)
- Formal adoption: the EP legislative train lists **Regulation (EU) 2026/1744 of 8 July 2026**, and IAPP reports entry into force on 27 July 2026. This rests on a single source each; **verify in the OJ** — [EP legislative train](https://www.europarl.europa.eu/legislative-train/package-digital-package/file-digital-omnibus-on-ai); [IAPP](https://www.iapp.org/news/a/rewriting-the-rules-of-ai-targeted-eu-ai-act-amendments-in-the-digital-omnibus-on-ai)
- MDCG 2025-6 (19 June 2025, adopted jointly by the MDCG and the AI Board):
  - An AI medical device is high-risk under AI Act art. 6(1) if it needs a notified body under MDR/IVDR, i.e. class IIa, IIb, III, or class I sterile/measuring/reusable.
  - In-house devices are not high-risk unless assessed by a notified body.
  - The guidance recommends a single technical file.
  - Annex I prevails where Annex I and Annex III overlap, and the assessment then runs under MDR (art. 43(3)).
  - Pre-determined changes are not "substantial modifications".
  
  — [EC MDCG 2025-6](https://health.ec.europa.eu/latest-updates/mdcg-2025-6-faq-interplay-between-medical-devices-regulation-vitro-diagnostic-medical-devices-2025-06-19_en); [Hogan Lovells](https://www.hoganlovells.com/en/publications/mdcg-published-new-guidance-on-the-interplay-between-the-mdr-ivdr-and-the-ai-act); [NSF](https://www.nsf.org/za/en/life-science-regulatory-news/mdcg-2025-6-eu-commission-publishes-faq-on-interplay-between-mdr-ivdr-and-ai-act)
- Criticism: German stakeholders say MDCG 2025-6 leaves the "safety component" concept ambiguous — [Bundestag lobby register submission](https://www.lobbyregister.bundestag.de/media/19/e2/625036/Stellungnahme-Gutachten-SG2510010039.pdf)
- **HAS, "Premières clefs d'usage de l'IA générative en santé" (30 Oct 2025)**:
  - Every use must be "conscient, supervisé et raisonné".
  - The **A.V.E.C.** method: Apprendre, Vérifier, Estimer, Communiquer.
  - Every output is a proposal to be verified, with dosages and drug names cited as examples of errors.
  - The guide warns about hallucinations and about sharing confidential data.
  - A patient-facing document and good-practice recommendations for institutions are planned.
  
  — [HAS guide page](https://has-sante.fr/jcms/p_3703115/fr/premieres-clefs-d-usage-de-l-ia-generative-en-sante); [HAS press release](https://has-sante.fr/jcms/p_3703069/fr/l-ia-generative-en-sante-oui-avec-un-usage-responsable); [rapport d'élaboration](https://www.has-sante.fr/upload/docs/application/pdf/2025-10/dir2/premieres_clefs_dusage_de_ia_generative_en_sante_rapport_delaboration.pdf)
- AP-HP has an internal AI charter (CME, Nov 2025) governing staff use of external AI services. It says an internal Mistral-based assistant is possible but does not exist yet — [AP-HP CME charte IA](https://cme.aphp.fr/sites/default/files/CMEDoc/cme18novembre2025_charteia.pdf)

### Inferences
- **Design the intended purpose deliberately.** Keep administrative automation (coding support, mail and courrier drafting, scheduling, billing/PMSI pre-fill, document triage) explicitly "non-medical". Use human validation, the HAS A.V.E.C. method and an IFU-style labelling of limits. Any clinical-decision feature (triage priority, dosing, diagnosis suggestions) would trigger MDR qualification. Under MDR Rule 11 that is likely class IIa or above, which means a notified body and therefore AI Act high-risk from 2 Aug 2028.
- PMSI/CCAM coding assistance is likely not a medical device because its purpose is administrative and financial, but it affects funding. Document the reasoning in the qualification file. **[inference]**
- The hospital as deployer must provide AI literacy training (art. 4), human oversight, logging and transparency to patients and staff where they interact with AI (art. 50, applicable from 2 Aug 2026 unless shifted by the omnibus; check transparency dates).
- Mistral, as a GPAI provider, carries GPAI obligations (in application since 2 Aug 2025). The platform integrator is a downstream provider or deployer.

### Gaps
- Whether the omnibus changed the timing of art. 50 transparency obligations (watermarking grace period). Not confirmed this session.
- Annex III point 5 (access to essential public services) may arguably cover some hospital eligibility or admission automation. This was not analysed in sources.

---

## 5. NIS2 in France, the CaRE programme and the threat context

### Takeaway
France has **not yet completed** NIS2 transposition. The "projet de loi Résilience", which also transposes the CER directive and adapts DORA, passed the Senate on 12 March 2026 and the Assemblée on 17 Nov 2026, so the parliamentary process is still running. The EU Commission reportedly referred France to the CJEU in July 2026. Hospitals are expected to be essential entities in the health sector. CaRE (2023-2027, about €750M announced **[UNVERIFIED]**) funds the hospitals' cyber maturity. Ransomware reports fell 30% in 2025, while account compromise and data leaks rose.

### Cited Findings
- Loi Résilience: Senate first reading on 12 March 2026, Assemblée first reading on **17 Nov 2026**, not yet promulgated per the sources found. Scope grows from 6 to 18 sectors and to about 15,000 entities. Fines for essential entities can reach €10M or 2% of turnover **[the search summary said 10%; NIS2 art. 34 sets €10M/2%; verify]**, and for important entities €7M or 1.4% — [Forvis Mazars](https://www.forvismazars.com/fr/fr/insights/publications-et-evenements/avis-d-experts/avis-d-expert-nis2-en-france); [CNB, Aug 2026](https://cnb.avocat.fr/actualite/cybersecurite-et-resilience-etat-des-lieux-de-la-transposition-des-directives-europeennes-nis2-et-rec-et-de-l-adaptation-du-droit-francais-au-reglement-dora); [Le Monde Informatique](https://www.lemondeinformatique.fr/cybersecurite-conformite/nis-2-la-loi-resilience-arrive-enfin-a-l-assemblee); [ANSSI NIS2 page](https://cyber.gouv.fr/reglementation/cybersecurite-systemes-dinformation/directives-nis-nis2-et-dispositif-saiv/directive-nis-2/)
- EU Commission referral of France to the CJEU on 8 July 2026 for non-transposition (single source) — [CNB](https://cnb.avocat.fr/actualite/cybersecurite-et-resilience-etat-des-lieux-de-la-transposition-des-directives-europeennes-nis2-et-rec-et-de-l-adaptation-du-droit-francais-au-reglement-dora)
- CaRE axes:
  1. Gouvernance et résilience
  2. Ressources et mutualisation (CRRC, regional response centres)
  3. Sensibilisation
  4. Sécurité opérationnelle, with funding "domaines":
     - D1: directory/AD and exposure, launched March 2024; the D1 payment window closed 30 June 2026.
     - D1bis: technical audits (directories, internet exposure); filing window opened 1 Oct 2026.
     - D2: business continuity and recovery (PCA/PRA); the objective window closes 29 Oct 2026.
  
  — [ANS CaRE](https://esante.gouv.fr/strategie-nationale/cybersecurite); [Axe 4](https://esante.gouv.fr/produits-services/programme-care-axe-4-securite-operationnelle); [D1bis webinar](https://esante.gouv.fr/sites/default/files/media_entity/documents/20260202_webinaire-domaine-1-bis_vf.pdf); [ANS press, 2nd CaRE volet on continuity](https://esante.gouv.fr/index%2ephp/espace-presse/appui-inedit-la-cyber-securite-des-etablissements-de-sante-lancement-du-deuxieme-volet-du-programme-de-financement-care-dedie-la-strategie-de-continuite-et-de-reprise-dactivite); [ANS press, 1,167 candidates](https://esante.gouv.fr/espace-presse/cybersecurite-en-sante-1-167-candidats-au-deuxieme-appel-financement-du-programme-care)
- The Conseil d'État rejected the FHP appeal against the CaRE D1 funding rules on 17 July 2026 — [FHF](https://www.fhf.fr/actualites/articles/cybersecurite-le-conseil-detat-conforte-des-financements-adaptes-aux-specificites-des-hopitaux)
- CERT Santé observatory 2025 (published 5 May 2026): ransomware reports **down 30%**. Account compromise, data leaks and banking fraud attempts are up. 52% of incidents are malicious. 28 ransomware attacks in 2025: 12 hit several servers, 12 a single server, 4 only a workstation — [ANS](https://esante.gouv.fr/actualites/cybersecurite-un-niveau-de-menace-qui-s-installe-une-resilience-qui-s-organise); [Caducée](https://www.caducee.net/actualite-medicale/16900/cybersecurite-en-sante-2025-les-rancongiciels-reculent-les-comptes-compromis-progressent.html); [CERT Santé observatoire](https://esante.gouv.fr/produits-services/cybersecurite/cert-sante/l-observatoire-des-incidents)
- ANSSI 2025: 128 ransomware attacks and 196 data exfiltrations handled, with health among the most targeted sectors. The Cour des comptes reports that hospitals were 10% of ransomware victims in France in 2023 and judged the response "tardive et incomplète" — [info.fr on ANSSI panorama](https://info.fr/anssi-cybermenaces-2025-sante-troisieme-cible/); [Banque des Territoires, Cour des comptes](https://www.banquedesterritoires.fr/cybersecurite-des-etablissements-de-sante-une-reponse-tardive-et-incomplete-juge-la-cour-des)
- **CH Sud Francilien, Corbeil-Essonnes (Aug 2022)**: ransomware paralysed the hospital for weeks and patients were diverted — [Vie publique](https://www.vie-publique.fr/en-bref/296776-securite-informatique-des-hopitaux-une-strategie-renforcer) (context); LockBit 3.0 attribution, a $10M ransom demand and publication of patient data **[UNVERIFIED this session]**
- **CH Simone-Veil, Cannes (15-16 April 2024)**: LockBit. The hospital ran in degraded mode and refused to pay. About 61 GB was published, including patient files, ID cards, bank details and payslips, which the hospital confirmed on 2 May 2024. An ANS RETEX exists — [The Record](https://therecord.media/lockbit-ransomware-hopital-de-cannes-data-published); [Le Monde Informatique](https://www.lemondeinformatique.fr/actualites/lire-lockbit-publie-des-donnees-sensibles-du-ch-simone-veil-de-cannes-93655.html); [ANS RETEX Cannes](https://cyberveille.esante.gouv.fr/sites/default/files/media/document/2024-10/RETEX_CH%20%2310_CannesVF.pdf)
- **CH Armentières (Feb 2024)**: a data attack mentioned in a parliamentary question. The figure of 950,000 patient records on the dark web in the same question may not refer to Armentières — [AN question QE17445](https://questions.assemblee-nationale.fr/dyn/16/questions/QANR5L16QE17445.pdf)
- **CH Dax (Feb 2021) and Villefranche-sur-Saône (Feb 2021, Ryuk-family ransomware)**: **[UNVERIFIED this session]**. Both are widely reported, and both led to paper-mode operation and patient transfers.

### Inferences
Lessons to design for:
- Assume compromise. Make backups immutable and offline (3-2-1-1-0) and test restores.
- Segment the network so the AI platform cannot become a pivot to the clinical IS.
- Harden the AD, which is CaRE D1.
- Keep internet exposure minimal, which is CaRE D1bis.
- Provide degraded-mode and PCA/PRA runbooks, which is CaRE D2. The platform must fail safe: if AI is unavailable, administrative workflows continue manually.
- Threats are shifting to **account compromise and data leaks**, so MFA, PSC and anomaly detection on bulk exports are priorities.
- A vendor supplying a hospital that is an NIS2 essential entity faces supply-chain security clauses (NIS2 art. 21(2)(d)) once the law is promulgated.

### Gaps
- Final status and promulgation of the loi Résilience after the 17 Nov 2026 Assemblée vote (CMP or second reading).
- Exact CaRE budget and maturity metrics for 2026.
- Verified details on the Dax, Villefranche and Corbeil incidents (ransom amounts, leak sizes).

---

## 6. Technical state of the art: cryptography and secure architecture

### Takeaway
ANSSI requires **hybrid** post-quantum key exchange (classical plus ML-KEM) wherever quantum protection is needed. On 4 Dec 2026 it confirmed the goal of migrating sensitive systems by **end-2030**, with PQC built into qualification requirements from 2027 for the most critical products and from 2028 for the others. No product without PQC should be deployed after 2030. These are recommendations, not legal obligations. The rest of the stack is classic best practice.

### Cited Findings
- ANSSI opinion of **4 Dec 2026** on AI advances and cryptography: AI is not an immediate operational threat to PQC, and the 2030 migration target is maintained. ANSSI stresses hybridation and continued academic research — [ANSSI](https://cyber.gouv.fr/actualites/avis-de-lanssi-sur-avancees-permises-par-lia-et-leur-impact-sur-la-cryptographie/); [Le Monde Informatique](https://www.lemondeinformatique.fr/cybersecurite-conformite/ia-et-cryptographie-l-anssi-maintient-le-cap-sur-2030)
- PQC timeline: quantum threat built into qualification from **2027** for the most critical products and **2028** for the others. No products or systems without PQC mechanisms deployed after 2030. ANSSI insists on **hybridation** in the short and medium term and recommends the **CatKDF/CasKDF** combiners. ML-KEM (ex-Kyber) is expected to be the main PQ KEM. The recommendations are not legally binding — [ANSSI PQC FAQ](https://cyber.gouv.fr/enjeux-technologiques/cryptographie-post-quantique/faq-pqc/); [ANSSI follow-up position paper](https://cyber.gouv.fr/sites/default/files/document/follow_up_position_paper_on_post_quantum_cryptography.pdf); [ANSSI PQC page](https://cyber.gouv.fr/en/technological-and-cybersecurity-challenges/post-quantum-cryptography/)
- Secondary claims (tech-insider.org) of "PQC certification required from 2027" are not confirmed by ANSSI pages; **disregard** — [tech-insider](https://tech-insider.org/fr/cryptographie-post-quantique-anssi-2027/)

### Inferences
Best-practice technical checklist. It comes from ANSSI guides and industry consensus and is **not individually sourced this session**. Reference documents: ANSSI "Guide des mécanismes cryptographiques" (RGS annex B1), ANSSI TLS guide, ANSSI "Recommandations de sécurité pour un système d'IA générative" (April 2024), ANSSI logging guide.

| Area | Recommendation |
|---|---|
| Transit | TLS 1.3 only, with TLS 1.2 tolerated with AEAD suites. **Hybrid X25519MLKEM768** key exchange, supported in OpenSSL 3.5+, BoringSSL and nginx/Envoy builds. Use mTLS between microservices and certificate pinning for agents. |
| At rest | AES-256-GCM (or XTS for disks). Use **envelope encryption**: a DEK per tenant, patient or file, wrapped by a KEK held in an **HSM** (certified/qualified, e.g. FIPS 140-3 L3 or Common Criteria/ANSSI-qualified) or a sovereign KMS. Keys must be held by the customer (hospital-held keys, "HYOK"). Rotate keys and log every key use. |
| Field-level | Encrypt direct identifiers (NIR, name, birth date, address) at application level. Use deterministic encryption or keyed HMAC pseudonyms for joins. |
| Pseudonymisation for the LLM | Detect and replace PHI with tokens before the prompt (NER-based de-identification) and re-identify on output in a trusted zone. Do not keep prompts in logs, or keep them encrypted with short retention. |
| Signatures | ECDSA P-256/Ed25519 now, with a plan for ML-DSA hybrid. Sign audit-log checkpoints and software artifacts (Sigstore/cosign, SBOM). |
| Zero trust | Authenticate every request (PSC/e-CPS OIDC with acr claims), check device posture, use micro-segmentation, keep no implicit trust inside the hospital LAN, and apply least privilege for service identities (SPIFFE). |
| Access | RBAC plus **ABAC** (care-team relationship, unit, purpose). **Break-the-glass** needs a justification, a time limit, an alert to the DPO/RSSI and a review afterwards. |
| Audit logs | Append-only and **tamper-evident**: hash chain or Merkle tree with periodic signed anchoring, write-once storage (WORM/object lock). Ship them to the hospital SIEM/SOC. Record user, patient ID (pseudonymised), action, model version and prompt hash. |
| Backups | Immutable (object lock/WORM), offline or air-gapped copy, encrypted, with regular restore tests and RTO/RPO aligned with CaRE D2. |
| LLM-specific | Threats from OWASP LLM Top 10 and ANSSI GenAI recommendations: prompt-injection isolation, no direct tool access to the DPI/EHR writes without human validation, output filtering, model weight integrity (hash and signature), training/fine-tuning data segregation, red-teaming. |

### Gaps
- The ANSSI GenAI security recommendations (2024) and the ANSSI TLS and logging guides were not fetched this session. Cite them from cyber.gouv.fr directly.
- Whether ANSSI has published a specific hybrid TLS profile (X25519MLKEM768 vs. P-256-based) was not confirmed.

---

## 7. Mistral AI: self-hosted models, licensing and healthcare footprint in France

### Takeaway
Mistral provides genuinely self-hostable models:
- **Apache 2.0**: Mistral 3 family (Dec 2025). Large 3 is a 675B MoE with 41B active parameters, plus the Ministral 3 sizes 3B/8B/14B.
- **Mistral Large 4**: open weights released **29 Oct 2026** under a modified-MIT "Mistral Ecosystem Open-Weight License" that forbids reselling as Model-as-a-Service without a commercial licence. It is about 1T parameters with about 52B active, per secondary sources.
- **Commercial licence for on-prem**: Medium models.

Mistral's French healthcare presence is mostly indirect (Synapse Medicine, Dalvia Santé, Santé publique France, the PARTAGES consortium). No confirmed AP-HP production deployment was found.

### Cited Findings
- Mistral 3 (2 Dec 2025): Large 3 is a 675B-total/41B-active MoE under **Apache 2.0**, released with Ministral 3 (14B/8B/3B), base/instruct/reasoning, text+vision — [Mistral news](https://mistral.ai/news/mistral-3); [TechCrunch](https://techcrunch.com/2025/12/02/mistral-closes-in-on-big-ai-rivals-with-mistral-3-open-weight-frontier-and-small-models); [The Register](https://www.theregister.com/2025/12/02/mistral_3/)
- A secondary guide estimates Large 3 needs 8-16 H100s to self-host — [DEV Community](https://dev.to/jangwook_kim_e31e7291ad98/mistral-large-3-the-675b-open-weight-moe-model-developer-guide-250a)
- Medium models are not open-weight. Self-deployment needs custom terms and a commercial licence, with hybrid, on-prem or in-VPC deployment and custom post-training for enterprises. Medium 3.5 reportedly runs self-hosted on 4 GPUs — [Mistral models page](https://mistral.ai/de/models); [heise](https://heise.de/-11278054)
- Current catalogue (docs.mistral.ai, fetched Dec 2026): Mistral Large 4 (v26.10), Small 4 (v26.03, hybrid instruct/reasoning/coding), Ministral 3 (14B/8B/3B), Magistral Small/Medium, Voxtral Transcribe/Realtime/TTS 3 (speech), OCR 4.1 (documents), Mistral Moderation 2. **Medium 3.5 is deprecated on 31 Oct 2026 and retires on 30 Apr 2027**, replaced by Large 4. OCR 4.0 retired Sept 2026 — [Mistral docs models](https://docs.mistral.ai/models)
- Large 4 open weights released on 29 Oct 2026, after a preview on 6 Oct. Licence: Mistral Ecosystem Open-Weight License (modified MIT); commercial use, fine-tuning and derivatives are allowed, but a MaaS business needs a commercial licence, so it is not OSI open source. HF repository `mistralai/Mistral-Large-4-1T-A52B` with an NVFP4 checkpoint, reportedly a 1M-token context. All figures come from secondary sources — [Datastudios](https://www.datastudios.org/post/mistral-large-4-open-weights-1m-context-modified-mit-license); [letsdatascience](https://letsdatascience.com/blog/mistral-large-4-weights-out-resellers-need-license); [Techstrong](https://techstrong.ai/articles/mistral-ai-releases-flagship-large-4-open-weights-to-bolster-enterprise-cybersecurity-model-sovereignty/); [Mistral docs weights](https://docs.mistral.ai/getting-started/models/weights)
- Healthcare in France:
  - **PARTAGES** (Nov 2024) is a consortium building a health-adapted LLM, with AP-HP and Mistral among the contributors (CNRS press release); its current status is unknown.
  - **Santé publique France** has been experimenting with Mistral's GenAI model since 2025.
  - **Dalvia Santé** (La Poste group) was built with Mistral and tested at Hôpital Foch.
  - **Synapse Medicine** is a Mistral customer case.
  - The **AP-HP AI charter** foresees a possible internal Mistral assistant that does not yet exist.
  
  — [CNRS PARTAGES](https://cnrs.fr/sites/default/files/press_info/2024-11/202411%20CP%20annonce%20projet%20PARTAGES.pdf); [Santé publique France](https://www.santepubliquefrance.fr/presse/sante-publique-france-mise-sur-lintelligence-artificielle-generative-au-service-de-la-sante); [Quotidien du Médecin, Dalvia](https://www.lequotidiendumedecin.fr/sante-societe/e-sante/la-poste-veut-revolutionner-la-gestion-du-temps-medical); [Mistral, Synapse Medicine](https://mistral.ai/fr/customers/synapse-medicine/); [AP-HP charter](https://cme.aphp.fr/sites/default/files/CMEDoc/cme18novembre2025_charteia.pdf)
- AP-HP partners with the Plateforme des données de santé (June 2026 roadmap). This does not involve Mistral — [HDH press release](https://health-data-hub.fr/sites/default/files/2026-06/CP_Feuille%20de%20route%20PDS%20x%20AHPH_%2002062026%20%281%29.pdf)

### Inferences
- Deployment tiers for hospital admin automation:
  - Small 4 or Ministral 3 14B/8B on 1-2 data-centre GPUs, for classification, extraction, drafting and PMSI pre-coding.
  - Large 3 (Apache 2.0) or Large 4 (modified MIT) on a GPU node of roughly 8 GPUs, for complex reasoning.
  - Voxtral for dictation and transcription, OCR 4.1 for scanned documents.
- Apache 2.0 is the cleanest licence for an editor redistributing the model in a hospital-installed product. Large 4's MaaS clause may require a commercial licence if the vendor hosts the model as a service for several hospitals, which is a central HDS-hosted SaaS scenario. **Legal review needed.**
- Data residency is guaranteed by architecture: self-hosted weights, with no telemetry egress and network egress blocked. It does not depend on a contract with Mistral. Verify the integrity of weight files and pin model versions, because Mistral's deprecation cadence is fast (Medium 3.5 lasted under a year).

### Gaps
- No published French clinical or administrative benchmark of Mistral models (e.g. French medical QA, PMSI coding accuracy) was found this session.
- Status of PARTAGES outputs (any released French health LLM) and other sovereign French health-LLM initiatives (e.g. AP-HP EDS models, the "Alliance IA santé") was not found.
- Official Mistral confirmation of Large 4 parameters and context. Hardware sizing for Large 4 not found.
- Mistral's on-prem enterprise offer terms (support, SLAs, indemnities) not found.
