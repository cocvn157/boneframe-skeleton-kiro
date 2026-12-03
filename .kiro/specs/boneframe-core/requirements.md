# Requirements Document — BoneFrame Core Skeleton

## Introduction
BoneFrame Core (`shared/boneframeCore.ts`) is a zero-dependency declarative approval-gate, deterministic state-machine, and SHA-256 hash-chained audit ledger skeleton. It enables teams to ship regulated multi-role sign-off workflows across completely unrelated domains without duplicating state-machine or cryptographic verification code.

## Requirements

### Requirement 1: Zero-Dependency Domain-Agnostic Core
**User Story:** As a platform engineer, I want `shared/boneframeCore.ts` to have zero external runtime dependencies and zero domain-specific hardcoding, so that it can be reused verbatim across healthcare, logistics, finance, or manufacturing templates.

#### Acceptance Criteria
1. `shared/boneframeCore.ts` SHALL import zero third-party packages and zero domain modules from `apps/`.
2. `shared/boneframeCore.ts` SHALL contain zero domain-specific identifiers (such as clinical, ICU, nurse, customs, container, or temperature literals).
3. All cryptographic digests SHALL use standard WebCrypto `globalThis.crypto.subtle.digest('SHA-256', ...)` so the core runs identically in Node.js 20+ and modern browsers.

### Requirement 2: Declarative Template Definition & Validation
**User Story:** As a template author, I want `defineWorkflowTemplate` to validate all structural invariants at load time, so invalid state graphs or dangling role references fail fast.

#### Acceptance Criteria
1. `defineWorkflowTemplate` SHALL verify non-empty `templateId`, `version`, `states`, `roles`, and `transitions`.
2. `defineWorkflowTemplate` SHALL reject duplicate state IDs, role IDs, transition IDs, or per-transition constraint IDs with `TemplateValidationError`.
3. `defineWorkflowTemplate` SHALL verify `initialState`, `terminalStates`, transition `from`/`to` states, and `requiredRoles` all resolve to declared definitions, and `quorum >= 1`.

### Requirement 3: Deterministic Gate Evaluation & Signed Transitions
**User Story:** As a workflow operator, I want transitions to block deterministically when any constraint or quorum rule fails, and commit a signed audit entry only when all gates pass.

#### Acceptance Criteria
1. `evaluateGateConstraints` SHALL evaluate all declarative constraints (`boolean_true`, `numeric_max`, `numeric_min`, `numeric_range`, `equals`, `non_empty`, `predicate`) and role/quorum requirements without mutating state.
2. `applySignedTransition` SHALL reject unauthorized roles, unmet quorums, or failing constraints and return `{ ok: false, committedEntry: null }` while preserving `instance.currentState` and `instance.auditChain`.
3. When all constraints and quorum checks pass, `applySignedTransition` SHALL advance `currentState`, compute canonical `payloadDigest`, link `prevHash` to the prior chain head (or 64-zero `GENESIS_HASH`), and append a SHA-256 hashed `TRANSITION_COMMITTED` entry.

### Requirement 4: Tamper-Evident Audit Verification, Bundle Export & Reuse Diffing
**User Story:** As an auditor, I want to verify the full hash chain, export self-contained audit bundles, and prove structural core reuse across two distinct apps.

#### Acceptance Criteria
1. `verifyAuditChain` SHALL recompute every entry's SHA-256 `entryHash` from canonical JSON and detect modified payloads, broken `prevHash` links, or index mismatches with exact `brokenAtIndex`.
2. `exportAuditBundle` SHALL return a self-contained JSON bundle containing template metadata, instance snapshot, `chainVerification`, `auditChain`, and `bundleDigest`.
3. `diffTemplateUsage` SHALL compare two `WorkflowTemplate` instances and report `duplicatedCoreLoc: 0`, `coreReuseRatio: 1`, shared primitives, and per-template constraint profiles.
