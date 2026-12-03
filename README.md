# BoneFrame Starter (`boneframe-skeleton-kiro`)

**BoneFrame Starter** is a zero-dependency TypeScript approval-gate, deterministic state-machine, and SHA-256 hash-chained audit ledger skeleton built for **Kiroween 2026 (`Skeleton Crew`)**.

One lean, domain-agnostic core (`shared/boneframeCore.ts`) powers two completely distinct, real-world regulated applications with **0% duplicated state-machine or cryptographic verification code**:

1. **App 1 — `ClinicShift ICU Handover Gate` (`apps/clinicShift.ts`):** Hospital ICU nurse-to-nurse shift transfer workflow enforcing patient acuity (`NEWS2 <= 14`), critical lab acknowledgement, controlled-medication dual count, infusion pump variance (`<= 0.5%`), and attending sign-off quorum.
2. **App 2 — `FreightGate Cold-Chain Customs Release` (`apps/freightCustoms.ts`):** Maritime reefer container customs release gate enforcing continuous `-20°C` thermal excursion checks (`coreProbeTempC <= -18.0°C`, `maxExcursionMinutes <= 15 min`), phytosanitary ePhyto certification, customs surety bond clearance, and ISO 17712 tamper bolt seal validation.

- **Live Studio:** https://cocvn157.github.io/boneframe-skeleton-kiro/
- **Demo Video (HD H.264):** https://cdn.jsdelivr.net/gh/cocvn157/boneframe-skeleton-kiro@media/boneframe-demo.mp4
- **License:** MIT (2026 Luu Quoc Trung `@cocvn157`)

---

## Architecture: 1 Lean Core -> 2 Distinct Live Apps

```text
shared/boneframeCore.ts          <-- Zero dependencies, zero domain strings
  ├── defineWorkflowTemplate
  ├── evaluateGateConstraints
  ├── applySignedTransition
  ├── verifyAuditChain
  ├── diffTemplateUsage
  └── exportAuditBundle
        │
        ├── apps/clinicShift.ts      (5 states, 4 roles, 5 transitions, 14 constraints)
        └── apps/freightCustoms.ts   (5 states, 4 roles, 5 transitions, 13 constraints)
```

### Core Contract Primitives (`shared/boneframeCore.ts`)
- `defineWorkflowTemplate` — Validates state graphs, terminal states, role catalogs, transition quorum bounds, and constraint uniqueness at load time.
- `evaluateGateConstraints` — Evaluates `boolean_true`, `numeric_max`, `numeric_min`, `numeric_range`, `equals`, `non_empty`, and `predicate` rules alongside multi-signer distinct-role quorum without mutating state.
- `applySignedTransition` — Blocks unauthorized roles, unmet quorums, or failing gate constraints cleanly; commits state transitions with canonical JSON SHA-256 hash chaining via WebCrypto `crypto.subtle`.
- `verifyAuditChain` — Recomputes deterministic SHA-256 digests from `GENESIS_HASH` (`0x00...00`) to head and pinpoints tampered entries or broken `prevHash` links by `brokenAtIndex`.
- `diffTemplateUsage` — Quantifies template complexity and proves `duplicatedCoreLoc === 0` (`100%` core reuse) across unrelated domain templates.
- `exportAuditBundle` — Produces a self-contained JSON compliance dossier with `chainVerification` and a canonical `bundleDigest`.

---

## Kiro Spec-Driven Structure (`.kiro/`)

- `.kiro/specs/boneframe-core/requirements.md` — Core purity, validation, gate blocking, and cryptographic audit requirements.
- `.kiro/specs/boneframe-core/design.md` — Canonical JSON hashing, multi-signer quorum design, and dual-app bindings.
- `.kiro/specs/boneframe-core/tasks.md` — Tracked implementation checklist.
- `.kiro/steering/product.md` & `.kiro/steering/architecture.md` — Strict unidirectional dependency rules and blueprint UI design constraints.
- `.kiro/hooks/audit-template-contract.kiro.hook` — Automated hook auditing `shared/boneframeCore.ts` and `apps/*.ts` on save.

---

## Quick Start

```bash
npm install
npx tsc --noEmit
npx vitest run
npm run dev
```

Build for production:

```bash
npm run build
```
