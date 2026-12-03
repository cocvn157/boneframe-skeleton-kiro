import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileCode2,
  GitBranch,
  Lock,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  BONEFRAME_SCHEMA_VERSION,
  CORE_PRIMITIVES,
  diffTemplateUsage,
} from '@shared/boneframeCore';
import { clinicShiftTemplate } from '@apps/clinicShift';
import { freightCustomsTemplate } from '@apps/freightCustoms';

export type StudioTab = 'spec' | 'clinic' | 'freight' | 'reuse';

interface PrimitiveDoc {
  name: (typeof CORE_PRIMITIVES)[number];
  signature: string;
  purpose: string;
  invariant: string;
  clinicUsage: string;
  freightUsage: string;
}

const PRIMITIVE_DOCS: readonly PrimitiveDoc[] = [
  {
    name: 'defineWorkflowTemplate',
    signature:
      'defineWorkflowTemplate<TState, TRole, TPayload>(input) => WorkflowTemplate<...>',
    purpose:
      'Validates and freezes a declarative state machine, role catalog, transition graph, and constraint matrix at load time.',
    invariant:
      'Rejects duplicate state/role/transition/constraint IDs, unknown state references, and invalid quorum bounds via TemplateValidationError.',
    clinicUsage:
      'Binds 5 ICU handover states, 4 clinical roles, 5 transitions, and 13 patient-safety constraints.',
    freightUsage:
      'Binds 5 reefer customs states, 4 maritime roles, 5 transitions, and 13 cold-chain/seal constraints.',
  },
  {
    name: 'evaluateGateConstraints',
    signature:
      'evaluateGateConstraints(template, instance, transitionId, candidateApprovals?) => GateEvaluationResult',
    purpose:
      'Evaluates every declarative constraint and multi-signer role quorum for a target transition without mutating state.',
    invariant:
      'Pure deterministic check across boolean_true, numeric_max, numeric_min, numeric_range, equals, non_empty, and predicate constraints.',
    clinicUsage:
      'Checks NEWS2 <= 14 pts, pump delta <= 0.5%, critical lab ack, dual controlled-med count, and 2-role quorum.',
    freightUsage:
      'Checks core probe <= -18.0 °C, excursion <= 15 min, ePhyto cert, ISO 17712 bolt seal, customs bond, and 2-role quorum.',
  },
  {
    name: 'applySignedTransition',
    signature:
      'async applySignedTransition(template, instance, request) => SignedTransitionOutcome',
    purpose:
      'Verifies role authorization, quorum, and all gate constraints before committing a state transition and SHA-256 chain entry.',
    invariant:
      'Returns { ok: false, committedEntry: null } and preserves currentState + auditChain verbatim whenever any gate fails.',
    clinicUsage:
      'Transitions SHIFT_DRAFT -> CLINICAL_REVIEW -> MED_RECONCILE -> HANDOVER_ACCEPTED with actor signatures.',
    freightUsage:
      'Transitions MANIFEST_FILED -> COLD_CHAIN_AUDIT -> CUSTOMS_EXAM -> RELEASED_TO_DRAYAGE with actor signatures.',
  },
  {
    name: 'verifyAuditChain',
    signature: 'async verifyAuditChain(chain) => ChainVerificationResult',
    purpose:
      'Recomputes deterministic canonical JSON SHA-256 digests across every ledger entry from GENESIS_HASH to the head.',
    invariant:
      'Detects payload edits, broken prevHash links, or index tampering and reports the exact brokenAtIndex.',
    clinicUsage:
      'Verifies bedside handover custody chain integrity before incoming RN and attending sign-off.',
    freightUsage:
      'Verifies port thermal & seal custody chain integrity before drayage gate release.',
  },
  {
    name: 'diffTemplateUsage',
    signature: 'diffTemplateUsage(templateA, templateB) => TemplateUsageDiff',
    purpose:
      'Computes structural reuse metrics, shared constraint kinds, and zero-duplication proof across two domain templates.',
    invariant:
      'Proves duplicatedCoreLoc === 0 and coreReuseRatio === 1 across arbitrary unrelated workflow domains.',
    clinicUsage:
      'Left operand in live Side-by-Side Core Reuse Proof against FreightGate Customs.',
    freightUsage:
      'Right operand in live Side-by-Side Core Reuse Proof against ClinicShift ICU.',
  },
  {
    name: 'exportAuditBundle',
    signature: 'async exportAuditBundle(template, instance) => AuditBundle',
    purpose:
      'Packages template metadata, instance snapshot, chainVerification status, auditChain, and a canonical SHA-256 bundleDigest.',
    invariant:
      'Self-contained JSON artifact verifiable offline without access to the originating runtime.',
    clinicUsage:
      'Produces portable ICU shift-handover compliance packet.',
    freightUsage:
      'Produces portable port customs cold-chain release dossier.',
  },
];

interface SpecViewProps {
  onNavigate: (tab: StudioTab) => void;
}

export function SpecView({ onNavigate }: SpecViewProps) {
  const [selectedName, setSelectedName] =
    useState<(typeof CORE_PRIMITIVES)[number]>('defineWorkflowTemplate');

  const diff = diffTemplateUsage(clinicShiftTemplate, freightCustomsTemplate);
  const selectedDoc =
    PRIMITIVE_DOCS.find((p) => p.name === selectedName) ?? PRIMITIVE_DOCS[0];

  return (
    <div className="space-y-6">
      {/* Blueprint Header Banner */}
      <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-md border border-[var(--hairline)] bg-[var(--bg-well)] px-2.5 py-1 text-xs font-mono text-[var(--ink-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[var(--accent-indigo)]" />
              <span>shared/boneframeCore.ts · {BONEFRAME_SCHEMA_VERSION}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
              Zero-dependency approval-gate and hash-chained ledger skeleton
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              One domain-agnostic TypeScript core drives two regulated applications—ICU nursing shift
              handover and maritime cold-chain customs release—with zero duplicated state-machine or
              SHA-256 verification code.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('clinic')}
              className="blueprint-transition inline-flex items-center gap-2 rounded-lg bg-[var(--accent-indigo)] px-4 py-2 text-sm font-medium text-white hover:bg-[#4338CA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-indigo)]"
            >
              <span>Open ClinicShift ICU</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('freight')}
              className="blueprint-transition inline-flex items-center gap-2 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-card)] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-well)]"
            >
              <span>Open FreightGate Customs</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* 4 Key Architectural Figures */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[var(--hairline)] pt-5 sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-xs text-[var(--ink-muted)]">External runtime deps</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
              0
            </div>
            <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">Standard WebCrypto only</div>
          </div>
          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-xs text-[var(--ink-muted)]">Duplicated core LOC</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--gate-pass)]">
              {diff.duplicatedCoreLoc}
            </div>
            <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              {Math.round(diff.coreReuseRatio * 100)}% core reuse ratio
            </div>
          </div>
          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-xs text-[var(--ink-muted)]">Exported primitives</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
              {diff.sharedCorePrimitives.length}
            </div>
            <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">Typed contract API</div>
          </div>
          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-xs text-[var(--ink-muted)]">Live domain apps</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--accent-indigo-ink)]">
              2
            </div>
            <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              {diff.left.constraintCount + diff.right.constraintCount} total gate rules
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Schematic + Primitive Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Primitives Selector + Architecture Flow */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                <Terminal className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                <span>Core contract primitives</span>
              </div>
              <span className="font-mono text-xs text-[var(--ink-muted)]">6 exports</span>
            </div>

            <div className="space-y-1.5">
              {PRIMITIVE_DOCS.map((item) => {
                const active = item.name === selectedName;
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setSelectedName(item.name)}
                    className={`blueprint-transition flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left ${
                      active
                        ? 'border-[var(--accent-indigo)] bg-[var(--bg-well)] text-[var(--ink-primary)]'
                        : 'border-[var(--hairline)] bg-[var(--bg-card)] text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          active ? 'bg-[var(--accent-indigo)]' : 'bg-[#D4D4D0]'
                        }`}
                      />
                      <span className="font-mono text-xs font-medium">{item.name}</span>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[var(--ink-muted)]" strokeWidth={1.5} />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Blueprint Dependency Schematic */}
          <section className="blueprint-grid-bg rounded-xl border border-[var(--hairline)] bg-[var(--bg-well)] p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
              <GitBranch className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
              <span>Skeleton dependency topology</span>
            </div>

            <div className="space-y-3">
              <div className="rounded-lg border border-[var(--accent-indigo)] bg-[var(--bg-card)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-medium text-[var(--accent-indigo-ink)]">
                    shared/boneframeCore.ts
                  </span>
                  <span className="rounded-md bg-[#EEF2FF] px-2 py-0.5 font-mono text-xs text-[var(--accent-indigo-ink)]">
                    0 domain strings
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  State machine, gate evaluator, quorum counter, canonical JSON SHA-256 chain
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-card)] p-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[var(--gate-pass)]" />
                    <span className="font-mono text-xs font-medium text-[var(--ink-primary)]">
                      apps/clinicShift.ts
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-[var(--ink-secondary)]">
                    {diff.left.stateCount} states · {diff.left.transitionCount} gates ·{' '}
                    {diff.left.constraintCount} checks
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-card)] p-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[var(--gate-pass)]" />
                    <span className="font-mono text-xs font-medium text-[var(--ink-primary)]">
                      apps/freightCustoms.ts
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-[var(--ink-secondary)]">
                    {diff.right.stateCount} states · {diff.right.transitionCount} gates ·{' '}
                    {diff.right.constraintCount} checks
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Selected Primitive Contract Detail */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-4">
              <div className="flex items-center gap-2.5">
                <FileCode2 className="h-4 w-4 text-[var(--accent-indigo-ink)]" strokeWidth={1.5} />
                <h2 className="font-mono text-base font-semibold text-[var(--ink-primary)]">
                  {selectedDoc.name}
                </h2>
              </div>
              <span className="rounded-md border border-[var(--hairline)] bg-[var(--bg-well)] px-2.5 py-1 font-mono text-xs text-[var(--ink-secondary)]">
                shared/boneframeCore.ts
              </span>
            </div>

            <div className="mt-4 rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
              <div className="text-xs text-[var(--ink-muted)]">Type signature</div>
              <pre className="mt-1 overflow-x-auto font-mono text-xs leading-5 text-[var(--ink-primary)]">
                {selectedDoc.signature}
              </pre>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-[var(--hairline)] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                  <ShieldCheck className="h-4 w-4 text-[var(--gate-pass)]" strokeWidth={1.5} />
                  <span>Contract purpose</span>
                </div>
                <p className="mt-2 text-sm text-[var(--ink-secondary)]">{selectedDoc.purpose}</p>
              </div>
              <div className="rounded-lg border border-[var(--hairline)] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                  <Lock className="h-4 w-4 text-[var(--accent-indigo-ink)]" strokeWidth={1.5} />
                  <span>Enforced invariant</span>
                </div>
                <p className="mt-2 text-sm text-[var(--ink-secondary)]">{selectedDoc.invariant}</p>
              </div>
            </div>

            <div className="mt-5 space-y-3 border-t border-[var(--hairline)] pt-5">
              <div className="text-xs font-medium text-[var(--ink-primary)]">
                Live bindings across both domain apps
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--ink-primary)]">
                      App 1 · ClinicShift ICU
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('clinic')}
                      className="font-mono text-xs font-medium text-[var(--accent-indigo-ink)] hover:underline"
                    >
                      Inspect live
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
                    {selectedDoc.clinicUsage}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--ink-primary)]">
                      App 2 · FreightGate Customs
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('freight')}
                      className="font-mono text-xs font-medium text-[var(--accent-indigo-ink)] hover:underline"
                    >
                      Inspect live
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
                    {selectedDoc.freightUsage}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Kiro Template Architecture Summary */}
          <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--gate-pass)]" strokeWidth={1.5} />
                <span>Kiro spec-driven contract artifacts</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reuse')}
                className="blueprint-transition inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-well)]"
              >
                <span>Open Reuse Proof</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 py-2.5">
                <div className="font-mono text-xs font-medium text-[var(--ink-primary)]">
                  .kiro/specs/boneframe-core/
                </div>
                <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  requirements.md · design.md · tasks.md
                </div>
              </div>
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 py-2.5">
                <div className="font-mono text-xs font-medium text-[var(--ink-primary)]">
                  .kiro/steering/
                </div>
                <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  product.md · architecture.md
                </div>
              </div>
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 py-2.5">
                <div className="font-mono text-xs font-medium text-[var(--ink-primary)]">
                  .kiro/hooks/
                </div>
                <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  audit-template-contract.kiro.hook
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
