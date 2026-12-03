# Verification checkpoint

Full-resolution browser captures from the local production frontend, Flask API, PostgreSQL ledger, audit worker and offline scanner.

- [Populated overview](overview.png)
- [Verification intake with the selected evidence](intake.png)
- [Saved result on desktop](result.png)
- [Saved result on mobile](mobile-result.png)

The test account submitted the Express cookie fixture from `fixtures/audit_express_vulnerable`. The result cites `src/admin.ts:11` and identifies the uploaded source by its SHA-256 digest. All review rows shown in the overview are persisted local test submissions. Desktop captures use a 1440-pixel viewport and the mobile result uses a 390-pixel viewport.
