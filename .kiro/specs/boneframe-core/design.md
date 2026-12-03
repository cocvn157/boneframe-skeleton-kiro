# Design Document — BoneFrame Core & Dual-App Skeleton

## Architecture Overview
BoneFrame follows a strict two-layer separation:
1. **Skeleton Core (`shared/boneframeCore.ts`):** Pure TypeScript module exporting `defineWorkflowTemplate`, `createWorkflowInstance`, `evaluateGateConstraints`, `recordApproval`, `applySignedTransition`, `verifyAuditChain`, `diffTemplateUsage`, and `exportAuditBundle`.
2. **Domain Templates (`apps/clinicShift.ts`, `apps/freightCustoms.ts`):** Declarative configurations binding domain states, roles, payload schemas, and seed scenarios onto the core primitives without re-implementing state transitions, quorum math, or SHA-256 chaining.

## Canonical Serialization & Hash Chain
To guarantee identical SHA-256 hashes between Node.js (Vitest) and browser runtimes:
- `canonicalStringify` recursively serializes objects with lexicographically sorted keys while skipping `undefined` properties and preserving array element order.
- Entry index `0` (`INSTANCE_CREATED`) anchors `prevHash = "0".repeat(64)`.
- Subsequent `APPROVAL_RECORDED` and `TRANSITION_COMMITTED` entries set `prevHash = chain[i - 1].entryHash` and `entryHash = sha256Hex(canonicalStringify(entryBody))`.

## Multi-Signer Quorum Model
Transitions can require `quorum >= 1` and `distinctRolesRequired >= 1`.
- Co-signers can pre-sign via `recordApproval`, appending an `APPROVAL_RECORDED` entry to the chain.
- The final signer calls `applySignedTransition`, which evaluates `instance.approvals` combined with the caller's signature. Only when `approvalsCount >= quorum` and `distinctRolesCount >= distinctRolesRequired` and all `constraints` pass does the state transition commit.

## Reference Domain Applications
- **App 1 (`apps/clinicShift.ts`):** `ClinicShift ICU Handover Gate` — 5 states (`SHIFT_DRAFT`, `CLINICAL_REVIEW`, `MED_RECONCILE`, `ESCALATION_HOLD`, `HANDOVER_ACCEPTED`), 4 clinical roles, 5 transitions, 14 declarative gate constraints (NEWS2 acuity ceiling, vitals check, critical lab acknowledgement, controlled-med dual count, pump variance <= 0.5%).
- **App 2 (`apps/freightCustoms.ts`):** `FreightGate Cold-Chain Customs Release` — 5 states (`MANIFEST_FILED`, `COLD_CHAIN_AUDIT`, `CUSTOMS_EXAM`, `BOND_HOLD`, `RELEASED_TO_DRAYAGE`), 4 maritime/customs roles, 5 transitions, 13 declarative gate constraints (-18.0 °C probe threshold, <= 15 min excursion window, ePhyto cert, customs surety bond, ISO 17712 bolt seal).
