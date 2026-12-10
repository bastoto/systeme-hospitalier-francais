# Hospital operations in France: beds, patient flow, staffing, logistics and how they are tracked (as of Dec 2026)

Scope note: France focus; non-French examples are labelled. About 20 tool calls were used. Several primary PDFs (DREES fiche 21 "La médecine d'urgence", ES 2026; ARS Bretagne note of 19 April 2023 on cellules de gestion des lits) were downloaded and read in full text. Other items come from search snippets, which are flagged where relevant.

## 1. Urgences overcrowding in France: scale, "No Bed", tension, bed closures

### Takeaway
French urgences handled 21.3 M passages in 2024 (682 structures in 612 establishments). The median stay rose to about 3h55 in 2023. The main structural bottleneck reported by hospitals is access to downstream (aval) MCO beds, together with a shortage of staff. A lack of physical stretchers or beds is not reported as a cause. Patients "boarding" overnight on brancards is the visible symptom, which Samu-Urgences de France (SUdF) counts through the "No Bed Challenge".

### Cited Findings
- In 2024, 682 structures des urgences in 612 établissements handled **21.3 million passages**. That is 2.5% more than in 2023, 2.5% below the 2019 peak and 13.7% above 2013. There are also 100 Samu/SAS (22 M dossiers de régulation in 2024) and 407 SMUR. 77% of urgences structures are public. — [DREES, Les établissements de santé édition 2026, fiche 21 (PDF)](https://drees.solidarites-sante.gouv.fr/sites/default/files/2026-07/ES%202026%20-%20Fiche%2021%20-%20La%20m%C3%A9decine%20d%27urgence.pdf)
- DREES says the 2024 rise happened despite the SAS rollout and despite closures "faute de personnels": full temporary closure of some urgences on certain time slots, and access conditioned on a prior call to Samu/SAS. Since the reform of 29 Dec 2023, one third of general urgences said in 2024 that they used regulated access (régulation préalable). — [DREES fiche 21, ES 2026](https://drees.solidarites-sante.gouv.fr/sites/default/files/2026-07/ES%202026%20-%20Fiche%2021%20-%20La%20m%C3%A9decine%20d%27urgence.pdf)
- **Median time from registration to exit was 3h55 in 2023**, 1h15 longer than in 2013. Patients who went through UHCD had a median of 14h50. (Search-snippet summary of the DREES ER of March 2025 and June 2026.) — [DREES ER 2025](https://drees.solidarites-sante.gouv.fr/publications-communique-de-presse/etudes-et-resultats/250319_ER_urgences-la-moitie-des-patients-y-restent-plus-de-trois-heures-en-2023); [DREES ER1372, June 2026](https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2026-06/ER1372_Urgences_Dur%C3%A9e_passage.pdf)
- The **No Bed Challenge** is a SUdF tally, launched in 2018 by François Braun. Each morning, participating urgences report how many patients needing admission spent the night on a brancard for lack of a bed. Since early 2018, at least 100,000 patients are reported to have spent the night on a brancard. One reported single-night count was 292 patients, with about 100 of roughly 645 urgences participating; the date is not visible in the snippet. The tally is declarative and not exhaustive. — [Le Quotidien du Médecin](https://www.lequotidiendumedecin.fr/hopital/urgences/le-no-bed-challenge-quand-les-medecins-decomptent-les-patients-brancards-pour-alerter-sur-la); [Le Quotidien du Médecin, 100 000 patients](https://diabetologie-endocrinologie.lequotidiendumedecin.fr/liberal-soins-de-ville/au-moins-100-000-patients-auraient-passe-la-nuit-sur-un-brancard-depuis-janvier)
- **No Bed Night study** (AP-HP with SUdF; patients aged 75 and over, 97 centres): in-hospital mortality was 15.7% for patients who spent the night in urgences, against 11.1% for those admitted to a ward before midnight. Results were published in 2023. — [AP-HP press, 06/11/2023](https://www.aphp.fr/espace-medias/liste-ressources-presse/etude-no-bed-night-une-nuit-passee-sur-un-brancard-aux); [AP-HP fiche projet 2025](https://aphp.aphp.fr/wp-content/blogs.dir/294/files/2025/04/Fiche-projet-NoBedNight.pdf)
- A SUdF survey after summer 2026, covering 143 professionals in 80 départements, reported waits of 3 days or more on brancards and deaths in 26 structures. The survey is declarative. — [Le Spécialiste (BE)](https://www.lespecialiste.be/fr/actualites/urgences-jusqu-rsquo-a-trois-jours-sur-un-brancard.html)
- FHF summer 2025 flash survey (277 sites): 12% of establishments had to close their urgences at least once, against 18% in 2024, and 26% closed or reduced SMUR lines. The top causes were **difficult access to downstream MCO beds (61%)** and lack of medical staff (60%). — [Le Quotidien du Médecin](https://www.lequotidiendumedecin.fr/hopital/urgences/un-ete-2025-stable-aux-urgences-evalue-la-fhf-mais-un-manque-de-mobilisation-des-cliniques-privees); [FHF Grand Est](https://www.fhf.fr/en-regions/grand-est/nos-actualites/urgences-estivales-2025-le-grand-est-sous-tension-malgre-une-cooperation-publique-solide)
- About 2,300 full-hospitalisation beds were closed in 2024 (-0.6%). The press attributes this to staff shortages. — [Vidal](https://www.vidal.fr/actualites/38068-hopitaux-2-300-lits-d-hospitalisation-completes-fermes-en-2024.html)
- **Hôpital en tension (HET)** is distinct from the plan blanc and can precede it. In Nouvelle-Aquitaine, establishments report tension through the regional ROR portal, and the alert is passed automatically to the ARS. The **plan blanc** is each establishment's crisis plan, built into the regional ORSAN scheme. It includes victim tracking through **SI-VIC**, and the ARS can trigger it at territorial level. Example: on 16 Jan 2026 the ARS Bretagne triggered ORSAN EPICLIM in Haute-Bretagne and asked establishments to trigger their plans blancs. — [ARS Nouvelle-Aquitaine](https://www.nouvelle-aquitaine.ars.sante.fr/signaler-une-tension-hospitaliere); [Guide Mission SSE-ESR, Feb 2024](https://chu-rouen.fr/wp-content/uploads/sites/66/2024/07/04-Guide-methodo-elaboration-plan-gestion_fevrier2024_Mission-SSE-ESR.pdf)

### Inferences
- In French policy discourse, a "lit" means staffed capacity, i.e. a bed with nurses and doctors. Closures are "faute de personnel", not because furniture is missing. Patients wait on brancards because there is no staffed aval bed. Whether the bed is visible to the system plays a small part. A device that only shows where physical beds are would not address the primary cause.
- There is still an information problem. Hidden availability includes beds freed but not yet declared, beds awaiting cleaning, and planned discharges not yet executed. This is the part that bed-management cells target (see section 2).

### Gaps
- I found no national No Bed Challenge totals for 2025 or winter 2025-26. The SUdF dashboard (nbc.samu-urgences-de-france.fr) was not fetched.
- I found no published national median durée de passage for 2024.
- I found no source on whether SI-VIC feeds ARS bed dashboards.

## 2. Bed management organisation: cellules, bed managers, ROR, tools

### Takeaway
Bed management in France is an organisational function (cellule de gestion des lits, bed manager, ordonnancement), pushed nationally since the ANAP programme of 2015-2016. It was made mandatory for urgences-hosting sites after the Braun report (2022). Its stated goals include recording patient movements in real time, sharing bed status in real time and coordinating with support functions such as bionettoyage and transport. Bed availability is declared to the regional/national ROR. Software exists both in DPI modules and from startups, but the status update itself is typically entered by staff in software.

### Cited Findings
- ANAP's "Gestion des lits : vers une nouvelle organisation" was published in two parts: Tome 1 in 2015 (diagnosis and action plan, based on 160 establishments in the national bed-management programme) and Tome 2 in 2016 (implementation and results). — [ANAP Tome 1 (AP-HP juridique)](https://affairesjuridiques.aphp.fr/textes/gestion-des-lits-vers-une-nouvelle-organisation-tome-1-cadrage-diagnostic-et-plan-dactions/); [Tome 2](https://affairesjuridiques.aphp.fr/textes/gestion-des-lits-vers-une-nouvelle-organisation-tome-2-mise-en-oeuvre-et-bilan/telecharger/615961)
- **ARS Bretagne note of 19 April 2023** defining a cellule de gestion des lits:
  - Bed management is measure 12 of the Pacte de refondation des urgences (2020).
  - "A capacity of **200 beds** seems a minimum for an efficient cell"; below that, the note recommends cooperation between establishments.
  - The cell's tasks are to centralise bed status, use a shared definition of bed status, coordinate with support functions ("**bio nettoyage, transport**"), and determine the daily bed need (BJML).
  - Its required IT is "interconnexion et automatisation avec le ROR" and interconnection with downstream bed tools.
  - Its indicators, reported as yes/no every 6 months, include "Les mouvements de patient sont enregistrés en temps réel et fiabilisés" and "La disponibilité des lits est partagée en temps réel".
  - The note says the establishment-level tool is "probablement à moderniser / en réflexion à l'ANAP".
  - It also describes a territorial coordination cell with a shared territorial bed-availability dashboard.
  — [ARS Bretagne note (PDF)](https://bretagne.ars.sante.fr/media/111322/download)
- The **bed manager** function is mandatory in establishments with urgences, following the Braun report of June 2022. There is no standard profile, and bed managers often come from nursing. — [infirmiers.com](https://www.infirmiers.com/profession-ide/competence-et-role-propre/linfirmier-bed-manager-au-coeur-de-la-gestion-des-lits); [ARS Bretagne note](https://bretagne.ars.sante.fr/media/111322/download)
- **ROR** (Répertoire national de l'Offre et des Ressources) is the national reference that collects data describing care provision and **bed availability**. Establishments declare their activity, temporary closures and bed availability. Applications built on consolidated ROR data display ICU, intensive care and continuous-monitoring beds available in real time. The legal basis is CSP art. D.6124-25. It is run regionally (ROR-IESS or ROR-IR software) with the ANS as programme owner. A 2025 form for vendors lists the ROR capacity concepts: capacitaire opérationnel, disponibilité opérationnelle, affectation temporaire de lits, capacitaire exceptionnel, and capacité/disponibilité prévisionnelles. Occitanie publishes a guide for manual entry of bed availability ("saisie disponibilité en lits ROR", Feb 2025). — [ANS ROR établissement](https://esante.gouv.fr/produits-services/ror-national/etablissement); [ANS infographie](https://industriels.esante.gouv.fr/sites/default/files/media/document/ROR_Infographie_Tout-comprendre-sur-le-ROR-Editeurs.pdf); [ANS form, July 2025](https://gnius.esante.gouv.fr/sites/default/files/2025-07/ROR_Demande%20d'int%C3%A9gration%20au%20cercle%20de%20confiance_%C3%A9diteurs%20fournisseurs_Juillet2025.pdf); [e-santé Occitanie](https://www.esante-occitanie.fr/app/uploads/2025/02/saisie-disponibilite-en-lits-ROR.pdf)
- **Software, as named in vendor and press material:**
  - Dedalus WebPCP: bed management and programming at CHRU Nancy (SantExpo 2023), deployed across all services with real-time flow updates. — [Dedalus/DSIH PDF](https://www.dedalus.com/fr/wp-content/uploads/sites/13/2023/06/SantExpo-2023-DSIH-Le-CHRU-de-Nancy-optimise-le-parcours-du-patient-grace-a-la-programmation-et-a-la-gestion-des-lits.pdf)
  - Synovo Rubis Santé (patient flows, external transports and brancardage). — [search summary of hospitalia.fr tags](https://www.hospitalia.fr/tags/logiciel/)
  - MAXIMS Bed. — [appvizer](https://www.appvizer.fr/sante/gestion-patients/maxims-bed)
  - CH Sud Francilien uses a Salesforce CRM for bed management. — [Salesforce case](https://www.salesforce.com/fr/customer-stories/centre-hospitalier-sud-francilien/)
- **Startups** (AFP/WEKA, 15 Nov 2022): MedBed360, a real-time vacant-bed platform shared between hospitals, Samu and ARS, born during Covid and used by 4 Grand Est hospitals; My Hospitel (hospital-hotel rooms to free beds, Hôpital Foch); Happytal (more than 400 sites, pre-admission and concierge); Nouveal (about 350 sites); Noé Santé (length-of-stay optimisation at AP-HP). No outcome figures are given. FHF's Hospi'up guide (2021) found that 72% of establishments had never worked with a startup. — [WEKA](https://www.weka.fr/actualite/sante/article/hopital-les-start-up-lancent-l-offensive-sur-la-gestion-des-lits-158917/)

### Inferences
- The status that matters to bed managers is more detailed than free/occupied. ROR concepts include operational capacity, temporary allocation, forecast availability and closures. Bed managers also need planned discharges, cleaning status and the sex/isolation constraints of rooms. A binary button covers only part of this. Its real value would be capturing the moments "patient left" and "cleaning done" at the bedside, which today depend on someone entering them in the DPI.
- The demand for "real-time, reliable patient movements" and "ROR automation" is an explicit policy target (ARS Bretagne). Integration with the DPI, the ROR and the bed-management module is the key requirement for any new device. Map display is secondary.

### Gaps
- I found no national census of how many establishments have a functioning cellule de gestion des lits or a dedicated tool.
- I found no figure on ROR data freshness or completeness.
- I found no figure on bed turnaround time due to bionettoyage in France; the search returned only frameworks without minutes.

## 3. Stretcher and equipment tracking: brancardage, RTLS evidence, hardware, why not GPS

### Takeaway
French deployments of indoor positioning are mostly wayfinding (Sweepin at CHU Amiens and HCL; Ubudu at Paris Saint-Joseph) and medical-equipment asset tracking. I found no documented French deployment tracking stretchers or beds by RTLS. The evidence that RTLS saves search time is consistent in direction, but most of the numbers come from vendors. Technology choice is a precision/cost trade-off: BLE is room-level, Wi-Fi is zone-level, UWB is sub-metre, and passive RFID is checkpoint-level.

### Cited Findings
- **France:**
  - A Hospitalia article (2019, PRISME group) lists hospital geolocation needs: people, assets, wayfinding and geo-intelligence. Examples include knowing "la position approximative des brancards" across services and reducing loss and theft. No deployment is described. — [Hospitalia](https://www.hospitalia.fr/attachment/1819529)
  - Sweepin provides 3D maps and smartphone guidance at CHU Amiens-Picardie. HCL is said to be the first CHU to offer it on all sites. Sweepin also advertises real-time equipment geolocation. — [Sweepin Amiens](https://sweepin.fr/?p=10885); [Sweepin equipment](https://sweepin.fr/en/geolocation-of-equipment-in-a-healthcare-facility)
  - Ubudu indoor location powers the Paris Saint-Joseph visitor apps. Ubudu claims, without independent verification, a 60-80% cut in equipment search time. — [Ubudu PSJ](https://ubudu.com/post/ubudu-rtls-is-being-used-by-paris-saint-joseph-hospital-mobile-apps); [Ubudu](https://www.ubudu.com/what-benefits-does-rtls-bring-to-the-management-of-medical-equipment/)
  - Ericsson case (2026): 5G-enabled smart hospital services in France (Bordeaux), including equipment tracking. — [Ericsson](https://www.ericsson.com/fr/cases/2026/5g-enables-smart-hospital-services-in-france)
  - Alcatel-Lucent Enterprise and Siemens market BLE-based asset tracking to French hospitals. — [ALE brochure FR](https://web-assets.al-enterprise.com/-/media/assets/internet/documents/asset-tracking-for-healthcare-brochure-fr.pdf); [Siemens FR](https://press.siemens.com/fr/fr/node/180)
- **International (non-France):**
  - Utrecht (NL) uses Fujitsu IoT to geolocate medical equipment. — [Hospitalia summary](https://www.hospitalia.fr/attachment/1819529)
  - Systematic review: Overmann et al., JAMIA 2021, "RTLS for process improvement in healthcare", covers 1979-2019. I could not access the abstract. — [PMC/PubMed 33682009](https://pmc.ncbi.nlm.nih.gov/articles/pmid/33682009)
  - HIMSS cites studies showing nurses lose 21-60 min per shift looking for equipment. — [HIMSS](https://www.himss.org/resources/applying-rtls-technology-improve-nurse-efficiency-and-patient-care/)
  - Vendor (Midmark) claims: about 30 min per 10-h shift searching; an IV-pump utilisation increase from about 30% to 70% at a US system; a cut in pump purchases from 1,000 to 600, saving more than $1 M. These are single-site vendor cases. — [Midmark](https://www.midmark.com/medical/rtls/resource-library/blog/visibility-that-drives-value--how-rtls-optimizes-asset-management-for-improved-patient-care--staff-satisfaction-and-financial-outcomes)
  - Purple (vendor) claims 40 h per month per nurse searching. This is unverified. — [Purple](https://www.purple.ai/fr-fr/blogs/rtls-na-saude-101)
  - Condensed academic primer on RTLS in healthcare: the ISO/IEC 24730 standards do not cover all technologies, and the choice should start from the problem to be solved. — [Fisher & Monahan, PMC3408320](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3408320/)
- **Hardware accuracy and cost** (mostly vendor sources):
  - BLE: about 2-5 m, room or near-room level. Tags are cheap with multi-year batteries, and BLE can reuse Wi-Fi APs or dedicated gateways.
  - Wi-Fi RTLS: zone level, roughly 5-15 m. It reuses the network but consumes bandwidth.
  - UWB: highest precision, around 10-30 cm in a peer-reviewed robot study that was not hospital-specific. Wi-Fi in the same study had errors of 2.6-6 m. UWB tags and infrastructure are more expensive.
  - Passive RFID: tags cost a few cents but give checkpoint/portal detection only, with close-range readers.
  - Active RFID: battery tags, more costly.
  - Vendors recommend a BLE backbone, with UWB or IR only where bed or bay level is required (OR, ICU).
  — [Midmark tech mix](https://midmark.com/medical/rtls/choosing-the-right-rtls-tech-mix--where-the-latest-technology-fits---why-multi-tech-matters); [Inpixon](https://www.inpixon.com/blog/types-of-rtls-how-they-work-together-to-create-synergies); [PMC11991048 (UWB vs Wi-Fi)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11991048); [Kontakt.io](https://kontakt.io/blog/rtls-real-time-location-system-in-healthcare); [Mappedin](https://www.mappedin.com/resources/blog/how-rtls-works-in-hospitals/)
- **Brancardage software:** iTransport "IT Interne" module for internal transport and brancardage; Synovo Rubis Santé brancardage module (Hôpitaux du Léman); Dedalus WebPCP covers brancardage linked to bed regulation. — [appvizer iTransport](https://www.appvizer.fr/sante/gestion-hopitaux/itransport); [Dedalus WebPCP brochure](https://www.dedalus.com/fr/wp-content/uploads/sites/13/2024/01/Brochure-Dedalus-WebPCP-DV-M.pdf)

### Inferences
- **Why GPS does not work indoors** (general physics; no hospital-specific source was fetched):
  - GPS L1 signals arrive at about -130 dBm and are strongly attenuated by concrete, metal and multi-storey structures. Hospitals add lead-shielded radiology rooms.
  - Indoors, receivers lose lock or suffer multipath errors of tens of metres.
  - GPS has no reliable floor (z-axis) resolution, and a phone or tag would need a sky view.
  - This is why every hospital RTLS uses local infrastructure: BLE beacons or gateways, Wi-Fi APs, UWB anchors, IR or RFID readers.
- **Implications for the user's connected-bed idea:**
  - (a) For "which room is bed X in", BLE room-level is generally enough and is the cheapest option. Room-level certainty often needs IR or ultrasound, or dense BLE, because BLE bleeds through walls. UWB is overkill except for corridor or bay precision.
  - (b) A "free/occupied" button duplicates what the DPI admission/discharge (mouvement) already records. The value lies in capturing the gaps: patient physically left but not discharged in the DPI, and cleaning done (bionettoyage) and ready.
  - (c) Big RTLS vendors (Centrak, Sonitor, Kontakt.io, Midmark, Zebra, HPE Aruba) and French players (Ubudu, Sweepin, ALE, Siemens) already sell bed and asset tracking. Differentiation would have to come from integration with the French DPI and ROR and from low cost.
  - (d) A physical bed does not equal a "lit" (a staffed place). Showing an idle bed frame in a corridor does not create capacity. Most stretchers in urgences corridors are occupied by boarding patients.
- Equipment loss rates: I found no French figures, only vendor claims. US industry literature commonly cites 10-20% of mobile assets lost or stolen annually, but I did not verify this in this session, so treat it as a gap.

### Gaps
- I found no documented French CHU RTLS deployment specifically for stretchers or beds, and no French ROI study.
- I found no reliable per-tag or per-m² price list; vendor quotes are needed. Commonly quoted market ranges were not verified here.
- I could not access the Overmann 2021 JAMIA review contents.
- I found no named Centrak, Sonitor or Quuppa French hospital references in this session.

## 4. Staff scheduling: tools, rules, intérim, replacement

### Takeaway
Shortages of medical and paramedical staff are the driver behind bed closures and urgences closures. Replacement of absences is increasingly handled by platforms such as Hublo (direct vacation contracts, not agencies). Medical intérim is capped by the loi Rist, enforced since 3 April 2023, and the Cour des comptes judged the regulation of intérim largely ineffective. I found no hard figure on the time cadres spend on planning.

### Cited Findings
- Hublo (medGo and Whoog, merged in May 2020) is a replacement platform for hospitals, clinics and EHPAD. The vacation contract, usually a CDD, is signed directly between establishment and caregiver, with no agency. Cadres receive real-time notifications and run missions from a dashboard. When Hublo is interfaced with the gestion des temps software, replacements' schedules appear automatically. ARS Hauts-de-France recommends centralising all replacements on it. — [santementale.fr](https://www.santementale.fr/2019/05/medgo-la-solution-leader-de-gestion-des-remplacements-pour-les-professionnels-de-sante/); [Elsan Jeanne d'Arc](https://www.elsan.care/clinique-jeanne-arc/nos-actualites/hublo-la-maitrise-de-vos-remplacements-en-quelques-clics?amp=1); [ARS HdF guide](https://www.hauts-de-france.ars.sante.fr/media/91087/download)
- Some hospitals create dedicated posts such as "Cadre de santé – cellule de remplacement" (Montreuil job ad). Cadre job descriptions include planning absences (CA, RTT, formations) for validation by the direction des soins and requesting intérim from agencies. — [France Travail ad](https://candidat.francetravail.fr/offres/recherche/detail/5930188); [caducee.net](https://www.caducee.net/annonces-medicales/emploi-cadre-de-sante/offre/p15.html)
- The **loi Rist** cap on medical intérim pay (art. 33 of the law of 26 April 2021; caps based on a 2017 order) has been enforced since **3 April 2023**. The Cour des comptes criticised regulation since 2017 as "stériles" and judged the bilan "mitigé"; contracts above the caps had multiplied. A separate Cour report put locum doctor cost to hospitals in 2022 at **€147 M, +25% vs 2017**. These are press summaries, so verify the exact report dates. Hospitals report recruitment difficulties after the cap. — [Le Quotidien du Médecin](https://medecine-generale.lequotidiendumedecin.fr/sante-societe/politique-de-sante/interim-medical-entre-effets-daubaine-deleteres-et-mesures-de-regulation-steriles-la-cour-des); [caducee.net](https://www.caducee.net/actualite-medicale/16386/interim-medical-la-cour-des-comptes-denonce-les-echecs-des-politiques-de-regulation.html); [AN QE 2084](https://questions.assemblee-nationale.fr/dyn/17/questions/QANR5L17QE2084.pdf)
- FHF summer 2025: 60% of respondents cite lack of medical staff as a main cause of urgences difficulties. In Grand Est, 45.8% cite lack of paramedical staff. — [FHF Grand Est](https://www.fhf.fr/en-regions/grand-est/nos-actualites/urgences-estivales-2025-le-grand-est-sous-tension-malgre-une-cooperation-publique-solide)
- Note on terminology: the AP-HP "intérim de cadre" (an acting manager covering another unit, paid a monthly forfait of €25-44 gross depending on step, from April 2023) is an internal role, not agency staffing. — [AP-HP CME, May 2023](https://cme.aphp.fr/sites/default/files/CMEDoc/cme9mai2023_plancadres.pdf)

### Inferences
- Automation opportunities lie in rule-checking of plannings and in replacement matching. Such tools are already commercialised (Hublo plus GTT software). The rules to check include working-time regulation (repos de 12h, 48h max, cycles) and the fit between planned staff and open beds. Linking staffed capacity to bed status would let a bed tool report "beds open versus staffable". This closer match to the real bottleneck makes it more valuable than "beds physically free".

### Gaps
- I found no measured figure on the share of cadres' time spent on planning; EHESP mémoires may contain local surveys. I did not search for nurse/doctor GTT tool names (e.g. Agileo, Octime, Chronos, GTMed) in this session, so these are unverified names.
- I did not verify the detailed working-time rules (décret 2002-9, repos quotidien de 12h) in this session.

## 5. Other repetitive logistics: sanitary transport, meals, linen, pharmacy, sterilisation

### Takeaway
Since 1 Oct 2018, the "article 80" reform (LFSS 2017) has made establishments pay for inter-establishment transports and pushed them to structure transport ordering from medical prescription. Command platforms and a national specification exist. Some of the tooling is still rudimentary (ARS-provided Excel tracking). I found little in this session on meals, linen, pharmacy or sterilisation.

### Cited Findings
- Note DSS/1A/DGOS/R2/2018/80 (19 March 2018) aims to make establishments structure transport ordering based on prescription and match the transport mode to the patient's condition. Inter-establishment transports are paid by the prescribing establishment from its tariffs and dotations and are not billable to Assurance maladie. — [FHF note art. 80](https://emploi.fhf.fr/sites/default/files/documents/Note%20d%27information%20transports%20art%2080.pdf); [BO santé 2018](https://solidarites-sante.gouv.fr/fichiers/bo/2018/18-05/ste_20180005_0000_0052.pdf)
- ARS PACA (2024) refers to a **national specification (cahier des charges) for transport ordering platforms in establishments** and to a move toward dematerialised prescription. ARS tools include an Excel file to trace transport requests and determine whether each is in the reform's scope. — [ARS PACA (PDF, 2024)](https://paca.ars.sante.fr/system/files/2024-07/TransportssanitairesVF.pdf)
- CNAM circular CIR-16-2020 updated the transport prescription forms (S3138, S3139). — [ameli CIR-16-2020](https://circulaires.ameli.fr/sites/default/files/directives/cir/2020/CIR-16-2020.PDF)
- Synovo's Rubis Santé combines external-transport ordering and internal brancardage. — [hospitalia tags](https://www.hospitalia.fr/tags/logiciel/)
- The ARS Bretagne bed-management note requires coordination of bed management with bionettoyage and transport support functions. — [ARS Bretagne](https://bretagne.ars.sante.fr/media/111322/download)

### Inferences
- Transport ordering at discharge is on the critical path for freeing beds, because a patient waiting for an ambulance blocks a bed. A bed tool that links "discharge planned → transport ordered → patient left → cleaning done → bed available" would cover the real chain of steps that delay freeing a bed.

### Gaps
- I did not research meals, linen, pharmacy stock (PUI, armoires automatisées) or sterilisation traceability in this session.
- I found no current (2025-2026) status of transport ordering platforms or e-prescription of transport.
