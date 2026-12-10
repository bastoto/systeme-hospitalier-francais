# Système hospitalier français — unified hospital platform (proof of concept)

A sovereign, AI-assisted platform for French hospitals. The goal is to take repetitive administrative work off caregivers (doctors, nurses, medical secretaries, admissions staff) so they can spend their time on patient care.

Core principles:

- **Enter once, reuse everywhere:** patient identity (INS), insurance and contact data are captured once and pre-filled into every form, letter and printout.
- **Automation with human validation:** agents and workflows draft documents, coding and reports; a professional always validates.
- **Sovereign AI:** Mistral AI models, self-hosted; no patient data leaves the hospital's infrastructure.
- **Security first:** built to meet HDS, PGSSI-S, GDPR/CNIL, NIS2 and EU AI Act requirements.

## Status

Phase 1, research: a study of how French hospitals operate today and which tasks can be automated. See `reports/` and `research_notes/`.

Strategy: the platform is built as a complete system of record (designed to replace the patient record and admissions software over time) but adopted module by module, with connectors to legacy systems during migration.
