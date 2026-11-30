# Hybrid Media Storage Feasibility: Supabase Storage vs Cloudflare R2

**Prepared for:** ARSTARCOM Commercial & Infrastructure Review (Team B Economics)  
**Date:** 2026-11-30

---

## 1. Executive Summary

BrandMind currently stores customer media inside Supabase Storage (`brand-assets` and `arstar-media-staging`) with SHA-256 content deduplication (`src/lib/media/asset-registry.ts`), distributed storage reservation/deletion locks, and per-operation transfer metering (`arstar_storage_transfer_events`).

As media-heavy workspaces grow (10 GB–100 GB storage tiers), **data egress fees** become the dominant variable infrastructure expense on Supabase Storage (`~$0.09/GB` beyond included quota), whereas **Cloudflare R2** charges `$0.00/GB` egress with `$0.015/GB-month` storage.

---

## 2. Reference Tariff Comparison (Estimated Model — Not Provider Invoices)

> **Important Disclosure:** `INFRA_COST_ASSUMPTIONS` (`src/lib/admin/commercial-research.ts`) explicitly sets `costSource: "estimated_model"` and `providerInvoiceAvailable: false`. Live Supabase/Cloudflare invoices are not pulled via API.

| Component | Supabase Storage (Reference) | Cloudflare R2 (Reference) |
| --- | --- | --- |
| Storage | `$0.021 / GiB-month` | `$0.015 / GiB-month` |
| Public / Signed Egress | `$0.090 / GiB` | `$0.000 / GiB` |
| Class A Ops (Writes/Lists) | Bundled | `$4.50 / 1M ops` |
| Class B Ops (Reads) | Bundled | `$0.36 / 1M ops` |

### Break-Even Illustration (50 GiB Stored, 200 GiB Monthly Egress)
- **Supabase Estimated:** `(50 * $0.021) + (200 * $0.09)` = `$1.05 + $18.00` = **`$19.05/mo`**
- **Cloudflare R2 Estimated:** `(50 * $0.015) + ops` ≈ **`~$1.56/mo`**
- **Estimated Monthly Savings:** **`~$17.49/mo`** at just 50 GiB / 4x egress ratio.

---

## 3. Recommended Hybrid Architecture

1. **Control Plane in PostgreSQL (Supabase):** Retain `brand_assets`, `arstar_storage_reservations`, `arstar_media_operation_locks`, `arstar_storage_transfer_events`, and `arstar_media_backup_manifests` in Supabase Postgres for atomic quota enforcement and RLS workspace isolation.
2. **Object Blob Plane on Cloudflare R2 (Phase 5 Execution):** Swap upload/signed-URL signing inside `src/lib/media/asset-registry.ts` to an S3-compatible R2 driver behind a feature flag (`ARSTAR_MEDIA_DRIVER=supabase|r2`), preserving SHA-256 object keys (`{workspaceId}/{sha256}`).
3. **Cache Layer Telemetry:** Continue logging `cache_status` (`hit` / `miss` / `origin`) and `bytes_transferred` into `arstar_storage_transfer_events` so the Admin Console Economics tab tracks real egress reduction without guesswork.

---

## 4. Team B Storage Add-On Research Tiers (Inactive for Billing)

Stored in `arstar_storage_package_research` and exposed as configurable research previews:
- `1 GB`: `$0.49/mo` | `5 GB`: `$1.49/mo` | `10 GB`: `$2.49/mo` | `25 GB`: `$4.49/mo` | `50 GB`: `$6.99/mo` | `100 GB`: `$10.99/mo`
- Explicitly flagged `isResearchOnly: true`, `billingActive: false` across `/api/admin/research`, `/api/admin/billing`, and `/dashboard/plans`.
