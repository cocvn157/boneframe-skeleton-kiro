# Product Steering — BoneFrame Starter

## Identity
BoneFrame Starter is a lean, zero-dependency workflow skeleton for Kiroween 2026 (`Skeleton Crew` category). It proves that a single 100%-reused core (`shared/boneframeCore.ts`) can drive radically different regulated workflows without any duplicated state-machine or cryptographic audit logic.

## Product Guardrails
- Keep `shared/boneframeCore.ts` strictly domain-agnostic.
- Demonstrate real domain depth in both `apps/clinicShift.ts` and `apps/freightCustoms.ts` rather than toy placeholders.
- Keep the Studio UI factual, architectural, and verifiable: every state transition, blocked gate reason, SHA-256 digest, and tamper detection runs live in-browser via the actual TypeScript engine.
