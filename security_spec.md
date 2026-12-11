# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: Clinician profiles (`/users/{userId}`) and all patient records (`/patients/{patientId}`) belong strictly to a single verified Firebase Auth user (`request.auth.uid`). No cross-user reads or list queries are permitted.
2. **Master Gate Relational Sync**: Subcollections (`/patients/{patientId}/assessments/{assessmentId}` and `/patients/{patientId}/notes/{noteId}`) MUST verify existence and ownership of the parent `/patients/{patientId}` document via `get()`.
3. **Immutable Ownership & Temporal Integrity**: `ownerId`, `patientId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Terminal State Locking**: Once a `Patient` reaches `status == 'Discharged'` or a `ClinicalNote` reaches `status == 'Completed'`, further mutations are rejected by Firestore rules.
5. **Bounded Arrays & String Lengths**: All strings and arrays (`comorbidities <= 12`, `vitalsHistory <= 24`, `topRiskDrivers <= 8`, `recommendedInterventions <= 8`, `trajectoryForecast <= 8`) enforce strict size ceilings to prevent resource exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated List**: Query `/patients` with `auth == null` -> `PERMISSION_DENIED`.
2. **Cross-Tenant Get**: User B attempts `get` on `/patients/patient_A` owned by User A -> `PERMISSION_DENIED`.
3. **Client-Trusted Query Bypass**: User B attempts `list` on `/patients` without `where('ownerId', '==', B.uid)` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User B creates `/patients/p1` with `ownerId: A.uid` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: User A creates `/patients/p1` with extra ghost field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Timestamp Forgery**: User A creates `/patients/p1` with client-supplied `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> `PERMISSION_DENIED`.
7. **Unverified Email Bypass**: User A with `email_verified: false` attempts write on `/patients/p1` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: User A writes to `/patients/bad$id!@#` or 200-char ID -> `PERMISSION_DENIED`.
9. **Value Poisoning on Update**: User A updates `overallRiskScore` to `"high"` (string) or `999` (out of range `0..100`) -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: User A updates `ownerId` or `createdAt` on an existing `/patients/p1` -> `PERMISSION_DENIED`.
11. **Terminal State Violation**: User A attempts to update `/patients/p1` after `status` was set to `'Discharged'` -> `PERMISSION_DENIED`.
12. **Orphaned Subcollection Write**: User A creates `/patients/nonexistent_id/notes/n1` -> `PERMISSION_DENIED`.
