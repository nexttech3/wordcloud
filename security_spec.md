# Phase 0: Payload-First Security TDD (`security_spec.md`)

## 1. Data Invariants
1. **Authentication, Email Verification & Team Gate**: All reads and writes to `/admins/{adminUid}` and `/teamMembers/{memberUid}` require `request.auth.token.email_verified == true`. All reads and writes to `/savedAnalyses/{analysisId}` require `isTeamMember()` (`email_verified == true` AND `@tibinvestiga.com.br` domain OR existence in `/admins/{uid}` OR `/teamMembers/{uid}`).
2. **Schema & Volumetric Bounds**: Every `SavedAnalysis` document must strictly contain the 13 required keys (`title`, `surveyQuestion`, `executiveSummary`, `analyticalReport`, `sourceLabel`, `totalWordsRaw`, `totalConnectorsRemoved`, `clusters`, `visibility`, `authorId`, `authorName`, `createdAt`, `updatedAt`) and may optionally include `totalRespondents` (`int`, `0..10000000`), with enforced string lengths and bounded list sizes (`clusters.size() >= 1 && clusters.size() <= 60`).
3. **Identity & Temporal Integrity**: On creation, `authorId == request.auth.uid`, `createdAt == request.time`, and `updatedAt == request.time`. On update, `authorId` and `createdAt` are immutable, `updatedAt == request.time`, and `affectedKeys().hasOnly(['title', 'executiveSummary', 'analyticalReport', 'visibility', 'clusters', 'totalRespondents', 'updatedAt'])`.
4. **Query Enforcer (`allow list`)**: `allow list` on `/savedAnalyses/{analysisId}` explicitly enforces `resource.data.visibility == 'team' || resource.data.authorId == request.auth.uid`.
5. **PII Isolation**: No email addresses, phone numbers, or sensitive PII are stored in `/savedAnalyses/{analysisId}`.

## 2. The "Dirty Dozen" Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Write**: Creating `/savedAnalyses/analysis_1` with `request.auth == null`.
2. **Unverified Email Spoof**: Creating `/savedAnalyses/analysis_1` with `email_verified: false`.
3. **Identity Spoofing (`authorId` mismatch)**: Creating `/savedAnalyses/analysis_1` where `authorId != request.auth.uid`.
4. **Shadow Field Injection on Create**: Creating `/savedAnalyses/analysis_1` with an extra key `"isVerified": true`.
5. **Shadow Field Injection on Update**: Updating `/savedAnalyses/analysis_1` with an undeclared key `"adminOverride": true`.
6. **Value Poisoning on Update**: Updating allowed key `title` with an integer `12345` or an empty string `""`.
7. **ID Poisoning Attack**: Creating a document with a 300-character ID or invalid characters (`analysis$bad!id`).
8. **Denial-of-Wallet Oversized String**: Creating `/savedAnalyses/analysis_1` with `analyticalReport` exceeding 15,000 characters.
9. **Unbounded Array Attack**: Creating `/savedAnalyses/analysis_1` with `clusters` containing 0 items or > 60 items, or non-map first element.
10. **Immortal Field Mutation**: Updating `createdAt` or `authorId` on an existing `/savedAnalyses/analysis_1` document.
11. **Forged Client Timestamp**: Creating `/savedAnalyses/analysis_1` with a past/future `createdAt != request.time`.
12. **Privilege Escalation (`/admins` & `/teamMembers` self-grant)**: Non-admin user attempting to create `/admins/{theirOwnUid}` or `/teamMembers/{theirOwnUid}`.
13. **External Verified Account Access**: Authenticated verified Google account outside `@tibinvestiga.com.br` (and not listed in `/admins` or `/teamMembers`) attempting to read or list `/savedAnalyses`.
