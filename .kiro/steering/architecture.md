# Architecture Steering — BoneFrame Starter

## Dependency Direction
- `shared/boneframeCore.ts` -> zero internal or external imports; depends only on standard ES2022 + WebCrypto `crypto.subtle`.
- `apps/*.ts` -> may import types and functions from `../shared/boneframeCore`, never from other `apps/*.ts` or `web/*`.
- `web/*` -> consumes `shared/boneframeCore.ts` and `apps/*.ts` directly in the browser.

## Visual & UI Discipline (`unslop`)
- Canvas `#F7F7F5`, raised cards `#FFFFFF`, schematic wells `#ECECE7`, ink `#18181B`, accent `#4F46E5`, pass `#059669`, block `#DC2626`.
- Typography: `@fontsource/ibm-plex-sans` (400/500/600) and `@fontsource/ibm-plex-mono` (400/500) with `tabular-nums` for hashes, metrics, and thresholds.
- Zero emojis, zero hue gradients, zero glowing shadows, zero uppercase tracked labels.
