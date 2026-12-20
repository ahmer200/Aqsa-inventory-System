# ABMS Firestore Security Specification

## 1. Data Invariants
1. Every document under `/workspaces/{workspaceId}` belongs to the N.A GEM'S business workspace and is accessible only to the verified Owner (`ahmer.iqbal.khan@gmail.com` with `email_verified == true`) or explicitly authorized active staff members registered under `/workspaces/{workspaceId}/staffMembers/{uid}`.
2. Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
3. All string fields enforce explicit `.size()` upper bounds matching `firebase-blueprint.json`.
4. All create/update mutations strictly enforce `keys().hasAll(...)` and `keys().hasOnly(...)` (and `affectedKeys().hasOnly(...)` on updates) to block shadow fields.
5. Audit logs are append-only (`allow update, delete: if false`) so historical logs cannot be tampered with.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/workspaces/na_gems/sales/NA-1215`.
2. Unauthenticated write on `/workspaces/na_gems/inventory/ABMS-001`.
3. Spoofed owner email with `email_verified: false` reading `/workspaces/na_gems`.
4. Random authenticated user (non-owner, non-staff) reading `/workspaces/na_gems/sales/NA-1215`.
5. Shadow field injection (`isAdmin: true`) during inventory create.
6. Oversized SKU/name (> 200 chars) resource poisoning on inventory write.
7. Invalid document ID (`../../etc/passwd` or >128 chars) on sale creation.
8. Staff deleting an audit log (`delete` on `/workspaces/na_gems/auditLogs/log1`).
9. Staff updating an audit log (`update` on `/workspaces/na_gems/auditLogs/log1`).
10. Staff modifying workspace `ownerEmail` or `onlineActive` toggle.
11. Unbounded items array (`items.size() > 100`) in sale invoice.
12. Wrong type (`grandTotal: "free"`) on sale invoice update.
