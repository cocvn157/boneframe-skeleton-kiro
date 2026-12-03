import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  GitCompare,
  Lock,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  applySignedTransition,
  diffTemplateUsage,
  evaluateGateConstraints,
  verifyAuditChain,
  type ChainVerificationResult,
  type WorkflowInstance,
} from '@shared/boneframeCore';
import {
  CLINIC_CASE_SEEDS,
  clinicShiftTemplate,
  createClinicShiftInstance,
  type ClinicShiftPayload,
  type ClinicShiftRole,
  type ClinicShiftState,
} from '@apps/clinicShift';
import {
  createFreightCustomsInstance,
  FREIGHT_CASE_SEEDS,
  freightCustomsTemplate,
  type FreightCustomsPayload,
  type FreightCustomsRole,
  type FreightCustomsState,
} from '@apps/freightCustoms';
import type { StudioTab } from './SpecView';

function shortHash(hash: string): string {
  return hash.length > 16 ? `${hash.slice(0, 8)}...${hash.slice(-8)}` : hash;
}

interface ReuseProofViewProps {
  onNavigate: (tab: StudioTab) => void;
}

export function ReuseProofView({ onNavigate }: ReuseProofViewProps) {
  const diff = useMemo(
    () => diffTemplateUsage(clinicShiftTemplate, freightCustomsTemplate),
    [],
  );

  const [clinicInst, setClinicInst] = useState<WorkflowInstance<
    ClinicShiftState,
    ClinicShiftRole,
    ClinicShiftPayload
  > | null>(null);
  const [clinicVer, setClinicVer] = useState<ChainVerificationResult | null>(null);
  const [clinicMsg, setClinicMsg] = useState<string | null>(null);

  const [freightInst, setFreightInst] = useState<WorkflowInstance<
    FreightCustomsState,
    FreightCustomsRole,
    FreightCustomsPayload
  > | null>(null);
  const [freightVer, setFreightVer] = useState<ChainVerificationResult | null>(null);
  const [freightMsg, setFreightMsg] = useState<string | null>(null);

  const resetBoth = async () => {
    const [c, f] = await Promise.all([
      createClinicShiftInstance(CLINIC_CASE_SEEDS[0]),
      createFreightCustomsInstance(FREIGHT_CASE_SEEDS[0]),
    ]);
    const [cv, fv] = await Promise.all([
      verifyAuditChain(c.auditChain),
      verifyAuditChain(f.auditChain),
    ]);
    setClinicInst(c);
    setClinicVer(cv);
    setClinicMsg(null);
    setFreightInst(f);
    setFreightVer(fv);
    setFreightMsg(null);
  };

  useEffect(() => {
    void resetBoth();
  }, []);

  const clinicTransition = useMemo(() => {
    if (!clinicInst) return clinicShiftTemplate.transitions[0];
    return (
      clinicShiftTemplate.transitions.find((t) => t.from === clinicInst.currentState) ??
      clinicShiftTemplate.transitions[0]
    );
  }, [clinicInst]);

  const freightTransition = useMemo(() => {
    if (!freightInst) return freightCustomsTemplate.transitions[0];
    return (
      freightCustomsTemplate.transitions.find((t) => t.from === freightInst.currentState) ??
      freightCustomsTemplate.transitions[0]
    );
  }, [freightInst]);

  const clinicEval = useMemo(() => {
    if (!clinicInst) return null;
    return evaluateGateConstraints(clinicShiftTemplate, clinicInst, clinicTransition.id);
  }, [clinicInst, clinicTransition.id]);

  const freightEval = useMemo(() => {
    if (!freightInst) return null;
    return evaluateGateConstraints(freightCustomsTemplate, freightInst, freightTransition.id);
  }, [freightInst, freightTransition.id]);

  const runClinicGate = async () => {
    if (!clinicInst) return;
    const role = clinicTransition.requiredRoles[0];
    const outcome = await applySignedTransition(clinicShiftTemplate, clinicInst, {
      transitionId: clinicTransition.id,
      actorId: 'rn.k.chen',
      role,
      signatureNote: 'Reuse proof gate check',
    });
    if (!outcome.ok) {
      setClinicMsg(`Blocked: ${outcome.error}`);
      return;
    }
    const ver = await verifyAuditChain(outcome.instance.auditChain);
    setClinicInst(outcome.instance);
    setClinicVer(ver);
    setClinicMsg(`Committed ${clinicTransition.from} → ${clinicTransition.to}`);
  };

  const runFreightGate = async () => {
    if (!freightInst) return;
    const role = freightTransition.requiredRoles[0];
    const outcome = await applySignedTransition(freightCustomsTemplate, freightInst, {
      transitionId: freightTransition.id,
      actorId: 'ops.t.nguyen',
      role,
      signatureNote: 'Reuse proof gate check',
    });
    if (!outcome.ok) {
      setFreightMsg(`Blocked: ${outcome.error}`);
      return;
    }
    const ver = await verifyAuditChain(outcome.instance.auditChain);
    setFreightInst(outcome.instance);
    setFreightVer(ver);
    setFreightMsg(`Committed ${freightTransition.from} → ${freightTransition.to}`);
  };

  return (
    <div className="space-y-6">
      {/* Top Reuse Summary */}
      <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-[var(--ink-muted)]">
              <GitCompare className="h-4 w-4 text-[var(--accent-indigo-ink)]" strokeWidth={1.5} />
              <span>diffTemplateUsage(clinicShiftTemplate, freightCustomsTemplate)</span>
            </div>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
              Side-by-side core reuse proof
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              Both applications bind directly to the identical zero-dependency{' '}
              <code className="font-mono text-xs">shared/boneframeCore.ts</code> engine with zero
              duplicated state-machine or SHA-256 ledger code.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void resetBoth()}
            className="blueprint-transition inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-white px-3.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-well)]"
          >
            <RotateCcw className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
            <span>Reset Both Consoles</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[var(--hairline)] pt-5 sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-xs text-[var(--ink-muted)]">Duplicated core LOC</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--gate-pass)]">
              {diff.duplicatedCoreLoc}
            </div>
            <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">0% duplicated engine</div>
          </div>
          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-xs text-[var(--ink-muted)]">Core reuse ratio</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
              {Math.round(diff.coreReuseRatio * 100)}%
            </div>
            <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              {diff.sharedCorePrimitives.length} shared primitives
            </div>
          </div>
          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-xs text-[var(--ink-muted)]">Shared constraint kinds</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--accent-indigo-ink)]">
              {diff.sharedConstraintKinds.length}
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] text-[var(--ink-secondary)]">
              {diff.sharedConstraintKinds.join(', ')}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-xs text-[var(--ink-muted)]">Combined rules enforced</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
              {diff.left.constraintCount + diff.right.constraintCount}
            </div>
            <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              {diff.left.constraintCount} ICU + {diff.right.constraintCount} Customs
            </div>
          </div>
        </div>
      </section>

      {/* Side-by-Side Live Consoles */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: ClinicShift ICU */}
        <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
            <div>
              <div className="font-mono text-xs text-[var(--ink-muted)]">
                App 1 · {clinicShiftTemplate.templateId}
              </div>
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                ClinicShift ICU Handover Gate
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('clinic')}
              className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--accent-indigo-ink)] hover:underline"
            >
              <span>Full Studio</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>

          {clinicInst && clinicEval && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hairline)] bg-[var(--bg-well)] px-3 py-2">
                <span className="font-mono text-xs font-medium text-[var(--ink-primary)]">
                  State: {clinicInst.currentState}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium ${
                    clinicEval.allowed ? 'text-[var(--gate-pass)]' : 'text-[var(--gate-block)]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      clinicEval.allowed ? 'bg-[var(--gate-pass)]' : 'bg-[var(--gate-block)]'
                    }`}
                  />
                  <span>{clinicEval.allowed ? 'Gate READY' : 'Gate BLOCKED'}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    ['vitalsVerified', 'Patient acuity & vitals verified'],
                    ['allergyBannerConfirmed', 'Allergy banner confirmed'],
                    ['criticalLabAcknowledged', 'Critical lab acknowledged'],
                    ['controlledMedDualCount', 'Controlled-med dual count'],
                  ] as const
                ).map(([key, label]) => {
                  const on = Boolean(clinicInst.payload[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setClinicInst({
                          ...clinicInst,
                          payload: { ...clinicInst.payload, [key]: !on },
                        })
                      }
                      className="flex items-center gap-2 rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-well)]"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          on
                            ? 'border-[var(--gate-pass)] bg-[var(--gate-pass)] text-white'
                            : 'border-[var(--hairline-strong)] bg-white'
                        }`}
                      >
                        {on && <Check className="h-3 w-3" strokeWidth={2} />}
                      </span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                {clinicEval.constraintResults.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-md border border-[var(--hairline)] px-3 py-1.5 text-xs"
                  >
                    <span className="text-[var(--ink-secondary)]">{c.label}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium ${
                        c.passed ? 'text-[var(--gate-pass)]' : 'text-[var(--gate-block)]'
                      }`}
                    >
                      {c.passed ? (
                        <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                      ) : (
                        <XCircle className="h-3 w-3" strokeWidth={1.5} />
                      )}
                      <span>{c.actualSummary}</span>
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-3">
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink-secondary)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--gate-pass)]" strokeWidth={1.5} />
                  <span>
                    Chain ({clinicVer?.checkedCount ?? 0}):{' '}
                    {shortHash(clinicVer?.headHash ?? '')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void runClinicGate()}
                  className="blueprint-transition inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-indigo)] px-3 text-xs font-medium text-white hover:bg-[#4338CA]"
                >
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Execute Gate</span>
                </button>
              </div>
              {clinicMsg && (
                <div className="rounded-md bg-[var(--bg-well)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)]">
                  {clinicMsg}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: FreightGate Customs */}
        <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
            <div>
              <div className="font-mono text-xs text-[var(--ink-muted)]">
                App 2 · {freightCustomsTemplate.templateId}
              </div>
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                FreightGate Cold-Chain Customs Release
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('freight')}
              className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--accent-indigo-ink)] hover:underline"
            >
              <span>Full Studio</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>

          {freightInst && freightEval && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--hairline)] bg-[var(--bg-well)] px-3 py-2">
                <span className="font-mono text-xs font-medium text-[var(--ink-primary)]">
                  State: {freightInst.currentState}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium ${
                    freightEval.allowed ? 'text-[var(--gate-pass)]' : 'text-[var(--gate-block)]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      freightEval.allowed ? 'bg-[var(--gate-pass)]' : 'bg-[var(--gate-block)]'
                    }`}
                  />
                  <span>{freightEval.allowed ? 'Gate READY' : 'Gate BLOCKED'}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                  <label className="block text-[11px] text-[var(--ink-secondary)]">
                    Core probe (°C &lt;= -18.0)
                  </label>
                  <input
                    type="number"
                    step={0.5}
                    value={freightInst.payload.coreProbeTempC}
                    onChange={(e) =>
                      setFreightInst({
                        ...freightInst,
                        payload: {
                          ...freightInst.payload,
                          coreProbeTempC: Number(e.target.value),
                        },
                      })
                    }
                    className="mt-1 h-7 w-full rounded border border-[var(--hairline-strong)] bg-white px-2 font-mono text-xs tabular-nums"
                  />
                </div>
                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                  <label className="block text-[11px] text-[var(--ink-secondary)]">
                    Excursion (min &lt;= 15)
                  </label>
                  <input
                    type="number"
                    step={1}
                    value={freightInst.payload.maxExcursionMinutes}
                    onChange={(e) =>
                      setFreightInst({
                        ...freightInst,
                        payload: {
                          ...freightInst.payload,
                          maxExcursionMinutes: Number(e.target.value),
                        },
                      })
                    }
                    className="mt-1 h-7 w-full rounded border border-[var(--hairline-strong)] bg-white px-2 font-mono text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                {freightEval.constraintResults.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-md border border-[var(--hairline)] px-3 py-1.5 text-xs"
                  >
                    <span className="text-[var(--ink-secondary)]">{c.label}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium ${
                        c.passed ? 'text-[var(--gate-pass)]' : 'text-[var(--gate-block)]'
                      }`}
                    >
                      {c.passed ? (
                        <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                      ) : (
                        <XCircle className="h-3 w-3" strokeWidth={1.5} />
                      )}
                      <span>{c.actualSummary}</span>
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-3">
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink-secondary)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--gate-pass)]" strokeWidth={1.5} />
                  <span>
                    Chain ({freightVer?.checkedCount ?? 0}):{' '}
                    {shortHash(freightVer?.headHash ?? '')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void runFreightGate()}
                  className="blueprint-transition inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-indigo)] px-3 text-xs font-medium text-white hover:bg-[#4338CA]"
                >
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Execute Gate</span>
                </button>
              </div>
              {freightMsg && (
                <div className="rounded-md bg-[var(--bg-well)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)]">
                  {freightMsg}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Structural Diff Matrix */}
      <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-5">
        <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
          Template structural comparison
        </h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-[var(--hairline)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)]">
                <th className="px-3 py-2 font-medium">Dimension</th>
                <th className="px-3 py-2 font-medium">ClinicShift ICU</th>
                <th className="px-3 py-2 font-medium">FreightGate Customs</th>
                <th className="px-3 py-2 font-medium">Shared Core Primitive</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)] font-mono tabular-nums">
              <tr>
                <td className="px-3 py-2.5 font-sans text-[var(--ink-primary)]">States</td>
                <td className="px-3 py-2.5">{diff.left.stateCount}</td>
                <td className="px-3 py-2.5">{diff.right.stateCount}</td>
                <td className="px-3 py-2.5 text-[var(--accent-indigo-ink)]">
                  defineWorkflowTemplate
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-sans text-[var(--ink-primary)]">Roles</td>
                <td className="px-3 py-2.5">{diff.left.roleCount}</td>
                <td className="px-3 py-2.5">{diff.right.roleCount}</td>
                <td className="px-3 py-2.5 text-[var(--accent-indigo-ink)]">
                  applySignedTransition
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-sans text-[var(--ink-primary)]">
                  Transitions / Gates
                </td>
                <td className="px-3 py-2.5">{diff.left.transitionCount}</td>
                <td className="px-3 py-2.5">{diff.right.transitionCount}</td>
                <td className="px-3 py-2.5 text-[var(--accent-indigo-ink)]">
                  evaluateGateConstraints
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-sans text-[var(--ink-primary)]">
                  Gate constraints
                </td>
                <td className="px-3 py-2.5">{diff.left.constraintCount}</td>
                <td className="px-3 py-2.5">{diff.right.constraintCount}</td>
                <td className="px-3 py-2.5 text-[var(--accent-indigo-ink)]">
                  verifyAuditChain + exportAuditBundle
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
