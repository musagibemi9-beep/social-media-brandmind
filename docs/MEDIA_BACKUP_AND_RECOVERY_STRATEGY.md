# Independent Media Backup & Recovery Verification Strategy

**Date:** 2026-11-30  
**Implementation:** `src/lib/media/backup-recovery.ts`, `src/app/api/admin/backups/route.ts`, `arstar_media_backup_manifests`

---

## 1. Design Principles

1. **Zero Mutation of Live Customer Media:** Backup inventory snapshots and recovery verification drills must never modify, overwrite, or delete active objects in `brand_assets` or production storage paths.
2. **Cryptographic Integrity:** Every manifest hashes sorted `{path}:{sha256}:{bytes}` asset records into a deterministic `sha256_manifest_digest` so drift or silent corruption is immediately detectable.
3. **Isolated Verification Drills:** `runIsolatedBackupRecoveryCheck()` writes a synthetic verification artifact (`ARSTARCOM_ISOLATED_RECOVERY_TEST:...`) into an isolated staging prefix (`isolated-backup-test/{workspaceId}/...`), downloads it back, verifies identical SHA-256 digest equality, deletes the synthetic test object, and logs the drill in `arstar_media_backup_manifests` with `is_synthetic: true`.

---

## 2. Recovery Objectives & Operational Cadence

| Metric | Target | Enforcement |
| --- | --- | --- |
| Inventory Snapshot (RPO metadata) | Daily / pre-migration | `buildWorkspaceMediaManifest()` via `/api/admin/backups` |
| Checksum Verification Drill | Weekly + before storage migration | `runIsolatedBackupRecoveryCheck()` (`verified_by_test = true`) |
| Audit Trail | Mandatory for all snapshots/drills | `arstar_admin_audit_logs` (`media.backup.*`) |

---

## 3. Secondary Off-Provider Archive (Next Phase)

When Cloudflare R2 credentials (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BACKUP_BUCKET`) are provisioned, `buildWorkspaceMediaManifest()` provides the exact immutable content-addressed SHA-256 object list required for incremental `aws s3 sync` / R2 replication.
