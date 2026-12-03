# Devpost Submission — BoneFrame Starter (`boneframe-skeleton-kiro`)

## Project Name
**BoneFrame Starter**

## Category
**Kiroween 2026 — Skeleton Crew**

## Tagline
A zero-dependency declarative approval-gate, state-machine, and SHA-256 hash-chained audit ledger skeleton driving two distinct regulated applications (`ClinicShift ICU` and `FreightGate Customs`) with 0% duplicated core logic.

---

## Links
- **GitHub Repository:** https://github.com/cocvn157/boneframe-skeleton-kiro
- **Live Interactive Studio:** https://cocvn157.github.io/boneframe-skeleton-kiro/
- **HD Demo Video (`.mp4`):** https://cdn.jsdelivr.net/gh/cocvn157/boneframe-skeleton-kiro@media/boneframe-demo.mp4

---

## Inspiration
Regulated operational workflows—from hospital ICU shift handovers to maritime cold-chain customs releases—share the exact same structural backbone: strict state transitions, multi-role sign-off quorums, quantitative safety gates, and tamper-evident audit trails. Yet teams routinely rebuild brittle ad-hoc `if/else` state machines for each domain. **BoneFrame Starter** extracts that shared backbone into a lean, zero-dependency TypeScript skeleton (`shared/boneframeCore.ts`) and proves its versatility by running two completely unrelated real-world applications on the identical core.

## What It Does
1. **Zero-Dependency Skeleton Core (`shared/boneframeCore.ts`):**
   - `defineWorkflowTemplate`: Declaratively compiles and validates states, roles, transitions, quorum rules, and gate constraints.
   - `evaluateGateConstraints`: Evaluates boolean checklists, numeric bounds, equality checks, non-empty checks, and custom predicates deterministically without mutating state.
   - `applySignedTransition` & `recordApproval`: Enforces authorized roles and distinct-role quorum signatures, blocking invalid transitions with explicit reasons and committing valid ones into a WebCrypto SHA-256 hash chain.
   - `verifyAuditChain`: Walks every ledger entry from `GENESIS_HASH` to head, detecting payload, `prevHash`, or index tampering down to the exact `brokenAtIndex`.
   - `diffTemplateUsage` & `exportAuditBundle`: Computes cross-domain core reuse metrics (`duplicatedCoreLoc: 0`) and exports self-contained JSON audit bundles with a canonical `bundleDigest`.
2. **App 1 — ClinicShift ICU Handover Gate (`apps/clinicShift.ts`):**
   - Enforces patient acuity (`NEWS2 <= 14`), hemodynamic vitals verification, critical lab acknowledgement, controlled-medication dual witness counts, infusion pump rate variance (`<= 0.5%`), and attending/receiving RN sign-off quorum across 5 states (`SHIFT_DRAFT`, `CLINICAL_REVIEW`, `MED_RECONCILE`, `ESCALATION_HOLD`, `HANDOVER_ACCEPTED`).
3. **App 2 — FreightGate Cold-Chain Customs Release (`apps/freightCustoms.ts`):**
   - Enforces continuous `-20°C` reefer thermal limits (`coreProbeTempC <= -18.0°C`, `maxExcursionMinutes <= 15 min`), ePhyto certificate validation, ISO 17712 tamper bolt seal checks, and customs surety bond clearance across 5 states (`MANIFEST_FILED`, `COLD_CHAIN_AUDIT`, `CUSTOMS_EXAM`, `BOND_HOLD`, `RELEASED_TO_DRAYAGE`).
4. **Interactive Blueprint Studio (`web/`):**
   - Lets judges switch instantaneously between **Skeleton Contract Spec**, **App 1: ClinicShift ICU**, **App 2: FreightGate Customs**, and **Side-by-Side Core Reuse Proof**, toggle domain checks live, trigger blocked transition rejections, simulate ledger tampering, and verify SHA-256 digests in real time.

---

## Kiro Template Architecture Writeup
BoneFrame Starter was engineered using Kiro's spec-driven workflow inside `.kiro/`:
- **`.kiro/specs/boneframe-core/{requirements.md,design.md,tasks.md}`** formalize the strict zero-dependency boundary of `shared/boneframeCore.ts`, the canonical JSON SHA-256 chaining protocol across Node and browser WebCrypto runtimes, and the multi-signer quorum state machine.
- **`.kiro/steering/{product.md,architecture.md}`** enforce unidirectional dependency boundaries (`shared/boneframeCore.ts` never imports from `apps/` or `web/`, and contains zero domain strings) alongside disciplined architectural UI tokens (`#F7F7F5` canvas, `#4F46E5` blueprint accent, `IBM Plex Sans` + `IBM Plex Mono`, zero slop).
- **`.kiro/hooks/audit-template-contract.kiro.hook`** monitors edits to `shared/boneframeCore.ts` and `apps/*.ts` to trigger automated contract-purity verification (`tsc --noEmit` + `vitest run`).

---

## Verification Summary
- **TypeScript:** `npx tsc --noEmit` — 0 errors.
- **Automated Test Suite:** `npx vitest run` — 44/44 tests passing (`tests/boneframeCore.test.ts`, `tests/clinicShift.test.ts`, `tests/freightCustoms.test.ts`), covering core structural invariants, zero domain leakage, both domain workflows, and SHA-256 tamper detection.
- **Production Build & Browser QA:** `npm run build` + headless Chrome Playwright verification across desktop (`1280x720`) and mobile (`390x844`) viewports with 0 console errors, 0 page errors, 0 broken images, and 0 horizontal overflow.
