# Implementation Plan — BoneFrame Starter

- [x] 1. Implement zero-dependency core engine (`shared/boneframeCore.ts`)
  - [x] 1.1 Implement `canonicalStringify` and WebCrypto `sha256Hex` helpers
  - [x] 1.2 Implement `defineWorkflowTemplate` with structural validation (`TemplateValidationError`)
  - [x] 1.3 Implement `createWorkflowInstance`, `evaluateGateConstraints`, `recordApproval`, and `applySignedTransition`
  - [x] 1.4 Implement `verifyAuditChain`, `diffTemplateUsage`, and `exportAuditBundle`
- [x] 2. Build two domain applications on the identical core
  - [x] 2.1 Implement `apps/clinicShift.ts` (`ClinicShift ICU Handover Gate`) with clinical seeds and descriptors
  - [x] 2.2 Implement `apps/freightCustoms.ts` (`FreightGate Cold-Chain Customs Release`) with reefer seeds and descriptors
- [x] 3. Build Architectural Blueprint Light Studio UI (`web/`)
  - [x] 3.1 Configure bundled `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`, and `#F7F7F5` / `#FFFFFF` / `#4F46E5` palette
  - [x] 3.2 Implement 4-mode top switcher (`Skeleton Contract Spec`, `App 1: ClinicShift ICU`, `App 2: FreightGate Customs`, `Side-by-Side Core Reuse Proof`)
  - [x] 3.3 Wire live constraint toggles, blocked transition testing, multi-signer quorum controls, SHA-256 chain verification, tamper simulation, and JSON bundle export
- [x] 4. Verify contract invariants & publish
  - [x] 4.1 Write `>= 42` Vitest tests covering core invariants, App 1, App 2, and chain tampering
  - [x] 4.2 Run `tsc --noEmit`, `vitest run`, `vite build`, Chrome Playwright QA, and record HD demo
