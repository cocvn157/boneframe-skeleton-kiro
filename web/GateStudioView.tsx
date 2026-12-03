import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileWarning,
  Hash,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  applySignedTransition,
  createWorkflowInstance,
  evaluateGateConstraints,
  exportAuditBundle,
  recordApproval,
  verifyAuditChain,
  type AuditBundle,
  type ChainVerificationResult,
  type WorkflowInstance,
  type WorkflowTemplate,
} from '@shared/boneframeCore';

export interface StudioFieldDescriptor<TPayload extends Record<string, unknown>> {
  key: keyof TPayload & string;
  label: string;
  kind: 'boolean' | 'number' | 'text';
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  help: string;
}

export interface StudioSeed<TRole extends string, TPayload extends Record<string, unknown>> {
  id: string;
  label: string;
  actorDefault: { actorId: string; role: TRole };
  payload: TPayload;
}

interface GateStudioViewProps<
  TState extends string,
  TRole extends string,
  TPayload extends Record<string, unknown>,
> {
  appBadge: string;
  template: WorkflowTemplate<TState, TRole, TPayload>;
  seeds: readonly StudioSeed<TRole, TPayload>[];
  fieldDescriptors: readonly StudioFieldDescriptor<TPayload>[];
  defaultActorByRole: Record<TRole, string>;
  summaryFieldKey: keyof TPayload & string;
  summaryFieldLabel: string;
  metaChips: (payload: TPayload) => { label: string; value: string }[];
}

function shortHash(hash: string): string {
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-8)}`;
}

export function GateStudioView<
  TState extends string,
  TRole extends string,
  TPayload extends Record<string, unknown>,
>({
  appBadge,
  template,
  seeds,
  fieldDescriptors,
  defaultActorByRole,
  summaryFieldKey,
  summaryFieldLabel,
  metaChips,
}: GateStudioViewProps<TState, TRole, TPayload>) {
  const [selectedSeedId, setSelectedSeedId] = useState<string>(seeds[0].id);
  const [instance, setInstance] = useState<WorkflowInstance<TState, TRole, TPayload> | null>(null);
  const [selectedTransitionId, setSelectedTransitionId] = useState<string>(
    template.transitions[0].id,
  );
  const [actorId, setActorId] = useState<string>(seeds[0].actorDefault.actorId);
  const [actorRole, setActorRole] = useState<TRole>(seeds[0].actorDefault.role);
  const [signatureNote, setSignatureNote] = useState<string>(
    'Verified telemetry and dual-check gate parameters',
  );
  const [verification, setVerification] = useState<ChainVerificationResult | null>(null);
  const [lastOutcomeBanner, setLastOutcomeBanner] = useState<{
    kind: 'pass' | 'blocked';
    title: string;
    reasons: string[];
  } | null>(null);
  const [exportedBundle, setExportedBundle] = useState<AuditBundle<
    TState,
    TRole,
    TPayload
  > | null>(null);
  const [tamperSnapshot, setTamperSnapshot] = useState<WorkflowInstance<
    TState,
    TRole,
    TPayload
  > | null>(null);

  const activeSeed = useMemo(
    () => seeds.find((s) => s.id === selectedSeedId) ?? seeds[0],
    [seeds, selectedSeedId],
  );

  const initCase = async (seed: StudioSeed<TRole, TPayload>) => {
    const created = await createWorkflowInstance(template, {
      instanceId: seed.id,
      title: seed.label,
      payload: seed.payload,
      actorId: seed.actorDefault.actorId,
    });
    const verified = await verifyAuditChain(created.auditChain);
    const outgoing = template.transitions.filter((t) => t.from === created.currentState);
    setInstance(created);
    setVerification(verified);
    setTamperSnapshot(null);
    setExportedBundle(null);
    setLastOutcomeBanner(null);
    if (outgoing.length > 0) {
      setSelectedTransitionId(outgoing[0].id);
      const nextRole = outgoing[0].requiredRoles[0];
      setActorRole(nextRole);
      setActorId(defaultActorByRole[nextRole] ?? seed.actorDefault.actorId);
    }
  };

  useEffect(() => {
    void initCase(activeSeed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSeed.id, template.templateId]);

  const outgoingTransitions = useMemo(() => {
    if (!instance) return [];
    return template.transitions.filter((t) => t.from === instance.currentState);
  }, [instance, template.transitions]);

  const activeTransition = useMemo(() => {
    const exact = template.transitions.find((t) => t.id === selectedTransitionId);
    if (exact && instance && exact.from === instance.currentState) return exact;
    return outgoingTransitions[0] ?? template.transitions[0];
  }, [instance, outgoingTransitions, selectedTransitionId, template.transitions]);

  const liveEvaluation = useMemo(() => {
    if (!instance || !activeTransition) return null;
    return evaluateGateConstraints(template, instance, activeTransition.id);
  }, [activeTransition, instance, template]);

  const handleToggleBoolean = (key: keyof TPayload & string) => {
    if (!instance) return;
    setInstance({
      ...instance,
      payload: {
        ...instance.payload,
        [key]: !Boolean(instance.payload[key]),
      },
    });
    setLastOutcomeBanner(null);
  };

  const handleNumberChange = (key: keyof TPayload & string, value: number) => {
    if (!instance || Number.isNaN(value)) return;
    setInstance({
      ...instance,
      payload: {
        ...instance.payload,
        [key]: value,
      },
    });
    setLastOutcomeBanner(null);
  };

  const handleTextChange = (key: keyof TPayload & string, value: string) => {
    if (!instance) return;
    setInstance({
      ...instance,
      payload: {
        ...instance.payload,
        [key]: value,
      },
    });
    setLastOutcomeBanner(null);
  };

  const handleRoleChange = (nextRole: TRole) => {
    setActorRole(nextRole);
    setActorId(defaultActorByRole[nextRole] ?? actorId);
  };

  const handleSelectTransition = (transitionId: string) => {
    setSelectedTransitionId(transitionId);
    const tr = template.transitions.find((t) => t.id === transitionId);
    if (tr && !tr.requiredRoles.includes(actorRole)) {
      const nextRole = tr.requiredRoles[0];
      setActorRole(nextRole);
      setActorId(defaultActorByRole[nextRole] ?? actorId);
    }
    setLastOutcomeBanner(null);
  };

  const handleAddCoSignature = async () => {
    if (!instance || !activeTransition) return;
    const res = await recordApproval(template, instance, {
      transitionId: activeTransition.id,
      actorId: actorId.trim() || 'operator-1',
      role: actorRole,
      note: signatureNote.trim() || 'Co-signature recorded',
    });
    if (!res.ok) {
      setLastOutcomeBanner({
        kind: 'blocked',
        title: 'Co-signature rejected by core',
        reasons: [res.error ?? 'Unable to record approval signature'],
      });
      return;
    }
    const verified = await verifyAuditChain(res.instance.auditChain);
    setInstance(res.instance);
    setVerification(verified);
    setLastOutcomeBanner({
      kind: 'pass',
      title: `Recorded co-signature from ${actorId} (${actorRole})`,
      reasons: [`Audit chain extended to ${res.instance.auditChain.length} verified entries`],
    });
  };

  const handleExecuteTransition = async () => {
    if (!instance || !activeTransition) return;
    const outcome = await applySignedTransition(template, instance, {
      transitionId: activeTransition.id,
      actorId: actorId.trim() || 'operator-1',
      role: actorRole,
      signatureNote: signatureNote.trim() || `Executed ${activeTransition.id}`,
    });

    if (!outcome.ok) {
      setLastOutcomeBanner({
        kind: 'blocked',
        title: `Gate blocked transition "${activeTransition.label}"`,
        reasons: outcome.evaluation.blockingReasons,
      });
      return;
    }

    const verified = await verifyAuditChain(outcome.instance.auditChain);
    setInstance(outcome.instance);
    setVerification(verified);
    setTamperSnapshot(null);

    const nextOutgoing = template.transitions.filter(
      (t) => t.from === outcome.instance.currentState,
    );
    if (nextOutgoing.length > 0) {
      setSelectedTransitionId(nextOutgoing[0].id);
      const nextRole = nextOutgoing[0].requiredRoles[0];
      setActorRole(nextRole);
      setActorId(defaultActorByRole[nextRole] ?? actorId);
    }

    setLastOutcomeBanner({
      kind: 'pass',
      title: `Committed ${activeTransition.from} → ${activeTransition.to}`,
      reasons: [
        `Entry #${outcome.committedEntry?.index} hashed at ${shortHash(
          outcome.committedEntry?.entryHash ?? '',
        )}`,
      ],
    });
  };

  const handleVerifyNow = async () => {
    if (!instance) return;
    const verified = await verifyAuditChain(instance.auditChain);
    setVerification(verified);
  };

  const handleSimulateTamper = async () => {
    if (!instance || instance.auditChain.length === 0) return;
    if (!tamperSnapshot) {
      setTamperSnapshot(structuredClone(instance));
    }
    const targetIdx = instance.auditChain.length - 1;
    const tamperedChain = instance.auditChain.map((entry, idx) =>
      idx === targetIdx
        ? { ...entry, note: `${entry.note} [ALTERED_AFTER_SIGN_OFF]` }
        : entry,
    );
    const nextInstance = { ...instance, auditChain: tamperedChain };
    const verified = await verifyAuditChain(tamperedChain);
    setInstance(nextInstance);
    setVerification(verified);
    setLastOutcomeBanner({
      kind: 'blocked',
      title: 'Ledger tamper detected by verifyAuditChain',
      reasons: [verified.reason ?? `Entry #${targetIdx} hash mismatch`],
    });
  };

  const handleRestoreUntampered = async () => {
    if (!tamperSnapshot) return;
    const verified = await verifyAuditChain(tamperSnapshot.auditChain);
    setInstance(tamperSnapshot);
    setVerification(verified);
    setTamperSnapshot(null);
    setLastOutcomeBanner({
      kind: 'pass',
      title: 'Restored untampered SHA-256 chain',
      reasons: [`Verified ${verified.checkedCount} entries cleanly`],
    });
  };

  const handleExportBundle = async () => {
    if (!instance) return;
    const bundle = await exportAuditBundle(template, instance);
    setExportedBundle(bundle);
  };

  if (!instance || !liveEvaluation) {
    return (
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-6 text-sm text-[var(--ink-secondary)]">
        Initializing workflow ledger...
      </div>
    );
  }

  const isTerminal = template.terminalStates.includes(instance.currentState);
  const chips = metaChips(instance.payload);

  return (
    <div className="space-y-6">
      {/* Top Case & State Pipeline Card */}
      <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[var(--hairline)] bg-[var(--bg-well)] px-2 py-0.5 font-mono text-xs text-[var(--ink-secondary)]">
                {appBadge}
              </span>
              <span className="font-mono text-xs text-[var(--ink-muted)]">
                {template.templateId} · v{template.version}
              </span>
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
              {template.name}
            </h1>
            <p className="text-xs text-[var(--ink-secondary)]">{template.summary}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select workflow case"
              value={selectedSeedId}
              onChange={(e) => setSelectedSeedId(e.target.value)}
              className="h-9 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-indigo)] focus:outline-none"
            >
              {seeds.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void initCase(activeSeed)}
              className="blueprint-transition inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-well)]"
            >
              <RotateCcw className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
              <span>Reset Case</span>
            </button>
          </div>
        </div>

        {/* Domain Meta Strip */}
        <div className="mt-4 flex flex-wrap gap-2">
          {chips.map((c) => (
            <div
              key={c.label}
              className="rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs"
            >
              <span className="text-[var(--ink-muted)]">{c.label}: </span>
              <span className="font-mono font-medium tabular-nums text-[var(--ink-primary)]">
                {c.value}
              </span>
            </div>
          ))}
        </div>

        {/* Blueprint State Machine Stepper */}
        <div className="mt-5 border-t border-[var(--hairline)] pt-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {template.states.map((st) => {
              const active = st.id === instance.currentState;
              const isHold = st.kind === 'hold';
              const isDone = st.kind === 'terminal' && active;
              return (
                <div
                  key={st.id}
                  className={`rounded-lg border p-3 ${
                    active
                      ? isHold
                        ? 'border-[var(--gate-block)] bg-[#FEF2F2]'
                        : isDone
                          ? 'border-[var(--gate-pass)] bg-[#ECFDF5]'
                          : 'border-[var(--accent-indigo)] bg-[#EEF2FF]'
                      : 'border-[var(--hairline)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-[var(--ink-primary)]">
                      {st.label}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        active
                          ? isHold
                            ? 'bg-[var(--gate-block)]'
                            : isDone
                              ? 'bg-[var(--gate-pass)]'
                              : 'bg-[var(--accent-indigo)]'
                          : 'bg-[#D4D4D0]'
                      }`}
                    />
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-[var(--ink-muted)]">{st.id}</div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Live Telemetry Inputs + Gate Evaluation + Signer Console */}
        <div className="space-y-6 lg:col-span-7">
          {/* Domain Checklist & Numeric Inputs */}
          <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Checklist and telemetry controls
              </h2>
              <span className="font-mono text-xs text-[var(--ink-muted)]">
                Live payload state
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {fieldDescriptors.map((desc) => {
                const value = instance.payload[desc.key];
                if (desc.kind === 'boolean') {
                  const checked = Boolean(value);
                  return (
                    <button
                      key={desc.key}
                      type="button"
                      onClick={() => handleToggleBoolean(desc.key)}
                      className={`blueprint-transition flex items-start gap-3 rounded-lg border p-3 text-left ${
                        checked
                          ? 'border-[rgba(5,150,105,0.35)] bg-[#ECFDF5]/60'
                          : 'border-[var(--hairline-strong)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-well)]'
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-[var(--gate-pass)] bg-[var(--gate-pass)] text-white'
                            : 'border-[var(--hairline-strong)] bg-white'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" strokeWidth={2} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[var(--ink-primary)]">
                          {desc.label}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                          {desc.help}
                        </div>
                      </div>
                    </button>
                  );
                }

                return (
                  <div
                    key={desc.key}
                    className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`field-${desc.key}`}
                        className="text-xs font-medium text-[var(--ink-primary)]"
                      >
                        {desc.label}
                      </label>
                      <span className="font-mono text-xs tabular-nums text-[var(--ink-muted)]">
                        {desc.unit ?? ''}
                      </span>
                    </div>
                    <input
                      id={`field-${desc.key}`}
                      type="number"
                      min={desc.min}
                      max={desc.max}
                      step={desc.step ?? 1}
                      value={typeof value === 'number' ? value : 0}
                      onChange={(e) => handleNumberChange(desc.key, Number(e.target.value))}
                      className="mt-2 h-8 w-full rounded-md border border-[var(--hairline-strong)] bg-white px-2.5 font-mono text-xs tabular-nums text-[var(--ink-primary)] focus:border-[var(--accent-indigo)] focus:outline-none"
                    />
                    <div className="mt-1 text-[11px] text-[var(--ink-secondary)]">{desc.help}</div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3">
              <label
                htmlFor="summary-field"
                className="text-xs font-medium text-[var(--ink-primary)]"
              >
                {summaryFieldLabel}
              </label>
              <input
                id="summary-field"
                type="text"
                value={String(instance.payload[summaryFieldKey] ?? '')}
                onChange={(e) => handleTextChange(summaryFieldKey, e.target.value)}
                className="mt-1.5 h-8 w-full rounded-md border border-[var(--hairline-strong)] bg-white px-2.5 font-mono text-xs text-[var(--ink-primary)] focus:border-[var(--accent-indigo)] focus:outline-none"
              />
            </div>
          </section>

          {/* Gate Evaluation Matrix + Signed Transition Controls */}
          <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Gate constraint matrix and sign-off
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-xs font-medium ${
                  isTerminal
                    ? 'bg-[#ECFDF5] text-[var(--gate-pass)]'
                    : liveEvaluation.allowed
                      ? 'bg-[#ECFDF5] text-[var(--gate-pass)]'
                      : 'bg-[#FEF2F2] text-[var(--gate-block)]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isTerminal || liveEvaluation.allowed
                      ? 'bg-[var(--gate-pass)]'
                      : 'bg-[var(--gate-block)]'
                  }`}
                />
                <span>
                  {isTerminal
                    ? 'Terminal state reached'
                    : liveEvaluation.allowed
                      ? 'Gate ready to commit'
                      : `Blocked (${liveEvaluation.blockingReasons.length})`}
                </span>
              </span>
            </div>

            {!isTerminal && outgoingTransitions.length > 0 ? (
              <>
                {/* Transition Selector */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {outgoingTransitions.map((tr) => {
                    const selected = tr.id === activeTransition.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => handleSelectTransition(tr.id)}
                        className={`blueprint-transition inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                          selected
                            ? 'border-[var(--accent-indigo)] bg-[#EEF2FF] text-[var(--accent-indigo-ink)]'
                            : 'border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-well)]'
                        }`}
                      >
                        <span>{tr.label}</span>
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span className="font-mono">{tr.to}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Constraints Table */}
                <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--hairline)]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)]">
                        <th className="px-3 py-2 font-medium">Constraint</th>
                        <th className="px-3 py-2 font-medium">Actual</th>
                        <th className="px-3 py-2 font-medium">Expected</th>
                        <th className="px-3 py-2 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hairline)] bg-[var(--bg-card)]">
                      {liveEvaluation.constraintResults.map((cr) => (
                        <tr key={cr.id}>
                          <td className="px-3 py-2.5 text-[var(--ink-primary)]">
                            <div>{cr.label}</div>
                            <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                              {cr.id}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-[var(--ink-secondary)]">
                            {cr.actualSummary}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-[var(--ink-muted)]">
                            {cr.expectedSummary}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                                cr.passed
                                  ? 'bg-[#ECFDF5] text-[var(--gate-pass)]'
                                  : 'bg-[#FEF2F2] text-[var(--gate-block)]'
                              }`}
                            >
                              {cr.passed ? (
                                <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                              ) : (
                                <XCircle className="h-3 w-3" strokeWidth={1.5} />
                              )}
                              <span>{cr.passed ? 'PASS' : 'BLOCK'}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Quorum & Signer Bar */}
                <div className="mt-4 rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                      <UserCheck className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                      <span>
                        Signer quorum: {liveEvaluation.approvalsCount} /{' '}
                        {liveEvaluation.quorumRequired} signatures ({liveEvaluation.distinctRolesCount}{' '}
                        / {liveEvaluation.distinctRolesRequired} distinct roles)
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                      Allowed roles: {activeTransition.requiredRoles.join(', ')}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] text-[var(--ink-secondary)]">
                        Signing role
                      </label>
                      <select
                        value={actorRole}
                        onChange={(e) => handleRoleChange(e.target.value as TRole)}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--hairline-strong)] bg-white px-2.5 text-xs text-[var(--ink-primary)]"
                      >
                        {template.roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.label} ({r.id})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--ink-secondary)]">
                        Actor ID
                      </label>
                      <input
                        type="text"
                        value={actorId}
                        onChange={(e) => setActorId(e.target.value)}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--hairline-strong)] bg-white px-2.5 font-mono text-xs text-[var(--ink-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--ink-secondary)]">
                        Signature note
                      </label>
                      <input
                        type="text"
                        value={signatureNote}
                        onChange={(e) => setSignatureNote(e.target.value)}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--hairline-strong)] bg-white px-2.5 text-xs text-[var(--ink-primary)]"
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {activeTransition.quorum > 1 && (
                      <button
                        type="button"
                        onClick={() => void handleAddCoSignature()}
                        className="blueprint-transition inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-white px-3.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-well)]"
                      >
                        <UserCheck className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                        <span>Add Co-Signature</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleExecuteTransition()}
                      className="blueprint-transition inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-indigo)] px-4 text-xs font-medium text-white hover:bg-[#4338CA]"
                    >
                      <Lock className="h-4 w-4" strokeWidth={1.5} />
                      <span>Sign &amp; Execute Gate</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="mt-4 rounded-lg border border-[rgba(5,150,105,0.3)] bg-[#ECFDF5] p-4 text-xs text-[var(--gate-pass)]">
                Workflow reached terminal state {instance.currentState}. Export the SHA-256 audit
                bundle or reset the case to replay transitions.
              </div>
            )}

            {/* Outcome Banner (Blocked or Committed) */}
            {lastOutcomeBanner && (
              <div
                role="status"
                className={`mt-4 rounded-lg border p-3.5 text-xs ${
                  lastOutcomeBanner.kind === 'pass'
                    ? 'border-[rgba(5,150,105,0.3)] bg-[#ECFDF5] text-[var(--ink-primary)]'
                    : 'border-[rgba(220,38,38,0.3)] bg-[#FEF2F2] text-[var(--ink-primary)]'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {lastOutcomeBanner.kind === 'pass' ? (
                    <ShieldCheck className="h-4 w-4 text-[var(--gate-pass)]" strokeWidth={1.5} />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-[var(--gate-block)]" strokeWidth={1.5} />
                  )}
                  <span>{lastOutcomeBanner.title}</span>
                </div>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-6 text-[var(--ink-secondary)]">
                  {lastOutcomeBanner.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* Right 5 Cols: Cryptographic SHA-256 Audit Ledger */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Hash className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                  SHA-256 hash-chained ledger
                </h2>
              </div>
              {verification && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-xs font-medium ${
                    verification.valid
                      ? 'bg-[#ECFDF5] text-[var(--gate-pass)]'
                      : 'bg-[#FEF2F2] text-[var(--gate-block)]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      verification.valid ? 'bg-[var(--gate-pass)]' : 'bg-[var(--gate-block)]'
                    }`}
                  />
                  <span>
                    {verification.valid
                      ? `VALID (${verification.checkedCount})`
                      : `TAMPERED @ #${verification.brokenAtIndex}`}
                  </span>
                </span>
              )}
            </div>

            {/* Chain Head Digest */}
            <div className="mt-3 rounded-lg border border-[var(--hairline)] bg-[var(--bg-well)] px-3 py-2.5">
              <div className="text-[11px] text-[var(--ink-muted)]">Head chain hash</div>
              <div className="mt-0.5 truncate font-mono text-xs tabular-nums text-[var(--ink-primary)]">
                sha256:{verification?.headHash ?? ''}
              </div>
            </div>

            {/* Ledger Actions */}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleVerifyNow()}
                className="blueprint-transition inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-white px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-well)]"
              >
                <ShieldCheck className="h-4 w-4 text-[var(--gate-pass)]" strokeWidth={1.5} />
                <span>Verify Chain</span>
              </button>

              {tamperSnapshot ? (
                <button
                  type="button"
                  onClick={() => void handleRestoreUntampered()}
                  className="blueprint-transition inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--gate-pass)] bg-[#ECFDF5] px-3 text-xs font-medium text-[var(--gate-pass)] hover:opacity-90"
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
                  <span>Restore Chain</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSimulateTamper()}
                  className="blueprint-transition inline-flex h-8 items-center gap-1.5 rounded-lg border border-[rgba(220,38,38,0.35)] bg-[#FEF2F2] px-3 text-xs font-medium text-[var(--gate-block)] hover:opacity-90"
                >
                  <FileWarning className="h-4 w-4" strokeWidth={1.5} />
                  <span>Simulate Tamper</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleExportBundle()}
                className="blueprint-transition inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-white px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-well)]"
              >
                <Download className="h-4 w-4 text-[var(--ink-secondary)]" strokeWidth={1.5} />
                <span>Export Bundle</span>
              </button>
            </div>

            {/* Tamper Alert */}
            {verification && !verification.valid && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-[rgba(220,38,38,0.35)] bg-[#FEF2F2] p-3 text-xs text-[var(--gate-block)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
                <div>
                  <div className="font-semibold">Integrity check failed</div>
                  <div className="mt-0.5">{verification.reason}</div>
                </div>
              </div>
            )}

            {/* Ledger Entries List */}
            <div className="mt-4 space-y-2.5">
              {instance.auditChain.map((entry) => {
                const broken =
                  verification &&
                  !verification.valid &&
                  verification.brokenAtIndex === entry.index;
                return (
                  <div
                    key={`${entry.index}-${entry.entryHash}`}
                    className={`rounded-lg border p-3 ${
                      broken
                        ? 'border-[var(--gate-block)] bg-[#FEF2F2]'
                        : 'border-[var(--hairline)] bg-[var(--bg-canvas)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium tabular-nums text-[var(--ink-primary)]">
                        #{entry.index} · {entry.kind}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                        {entry.actorId} ({entry.role})
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[var(--ink-secondary)]">
                      {entry.fromState ? `${entry.fromState} → ${entry.toState}` : entry.toState}
                    </div>
                    <div className="mt-1 text-xs text-[var(--ink-primary)]">{entry.note}</div>
                    <div className="mt-2 space-y-0.5 border-t border-[var(--hairline)] pt-1.5 font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                      <div>prev: {shortHash(entry.prevHash)}</div>
                      <div className="text-[var(--ink-secondary)]">
                        hash: {shortHash(entry.entryHash)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Exported Audit Bundle Preview */}
            {exportedBundle && (
              <div className="mt-4 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-well)] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-medium text-[var(--ink-primary)]">
                    Exported bundle digest
                  </span>
                  <span className="font-mono text-[11px] text-[var(--gate-pass)]">
                    {shortHash(exportedBundle.bundleDigest)}
                  </span>
                </div>
                <pre className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--hairline)] bg-white p-2.5 font-mono text-[11px] leading-4 text-[var(--ink-secondary)]">
                  {JSON.stringify(exportedBundle, null, 2)}
                </pre>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
