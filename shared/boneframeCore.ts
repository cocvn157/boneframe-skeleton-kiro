/**
 * BoneFrame Core Skeleton
 * Zero-dependency declarative approval-gate, state-machine, and SHA-256 hash-chained audit ledger.
 * Domain-agnostic by contract: contains zero domain-specific states, roles, or rules.
 */

export const BONEFRAME_SCHEMA_VERSION = 'boneframe.v1' as const;
export const GENESIS_HASH = '0'.repeat(64);

export const CORE_PRIMITIVES = [
  'defineWorkflowTemplate',
  'evaluateGateConstraints',
  'applySignedTransition',
  'verifyAuditChain',
  'diffTemplateUsage',
  'exportAuditBundle',
] as const;

export type StateKind = 'initial' | 'intermediate' | 'hold' | 'terminal';

export interface StateDefinition<TState extends string = string> {
  id: TState;
  label: string;
  description: string;
  kind: StateKind;
}

export interface RoleDefinition<TRole extends string = string> {
  id: TRole;
  label: string;
  description: string;
}

export type ConstraintKind =
  | 'boolean_true'
  | 'numeric_max'
  | 'numeric_min'
  | 'numeric_range'
  | 'equals'
  | 'non_empty'
  | 'predicate';

export interface GateConstraint<TPayload extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  label: string;
  kind: ConstraintKind;
  field?: keyof TPayload & string;
  expectedBoolean?: boolean;
  min?: number;
  max?: number;
  expectedValue?: string | number | boolean;
  unit?: string;
  evaluate?: (payload: TPayload) => boolean;
  failureMessage: string;
}

export interface TransitionDefinition<
  TState extends string = string,
  TRole extends string = string,
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> {
  id: string;
  label: string;
  from: TState;
  to: TState;
  requiredRoles: readonly TRole[];
  quorum: number;
  distinctRolesRequired?: number;
  constraints: readonly GateConstraint<TPayload>[];
}

export interface WorkflowTemplateInput<
  TState extends string = string,
  TRole extends string = string,
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> {
  templateId: string;
  version: string;
  name: string;
  summary: string;
  initialState: TState;
  terminalStates: readonly TState[];
  states: readonly StateDefinition<TState>[];
  roles: readonly RoleDefinition<TRole>[];
  transitions: readonly TransitionDefinition<TState, TRole, TPayload>[];
}

export interface WorkflowTemplate<
  TState extends string = string,
  TRole extends string = string,
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> extends WorkflowTemplateInput<TState, TRole, TPayload> {
  readonly schemaVersion: typeof BONEFRAME_SCHEMA_VERSION;
  readonly frozen: true;
}

export interface ApprovalRecord<TRole extends string = string> {
  transitionId: string;
  actorId: string;
  role: TRole;
  signedAt: string;
  note: string;
}

export type AuditEntryKind = 'INSTANCE_CREATED' | 'APPROVAL_RECORDED' | 'TRANSITION_COMMITTED';

export interface AuditChainEntry<
  TState extends string = string,
  TRole extends string = string,
> {
  index: number;
  kind: AuditEntryKind;
  templateId: string;
  instanceId: string;
  timestampIso: string;
  actorId: string;
  role: TRole | 'SYSTEM';
  transitionId: string | null;
  fromState: TState | null;
  toState: TState;
  note: string;
  payloadDigest: string;
  prevHash: string;
  entryHash: string;
}

export interface WorkflowInstance<
  TState extends string = string,
  TRole extends string = string,
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> {
  instanceId: string;
  title: string;
  templateId: string;
  templateVersion: string;
  currentState: TState;
  payload: TPayload;
  approvals: ApprovalRecord<TRole>[];
  auditChain: AuditChainEntry<TState, TRole>[];
  createdAt: string;
  updatedAt: string;
}

export interface ConstraintEvaluationResult {
  id: string;
  label: string;
  kind: ConstraintKind;
  field: string | null;
  passed: boolean;
  actualSummary: string;
  expectedSummary: string;
  blockingReason: string | null;
}

export interface GateEvaluationResult<
  TState extends string = string,
  TRole extends string = string,
> {
  transitionId: string;
  transitionLabel: string;
  fromState: TState;
  toState: TState;
  stateMatches: boolean;
  allowed: boolean;
  quorumRequired: number;
  approvalsCount: number;
  distinctRolesCount: number;
  distinctRolesRequired: number;
  quorumMet: boolean;
  missingRoles: TRole[];
  constraintResults: ConstraintEvaluationResult[];
  blockingReasons: string[];
}

export interface SignedTransitionRequest<
  TRole extends string = string,
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> {
  transitionId: string;
  actorId: string;
  role: TRole;
  signatureNote: string;
  timestampIso?: string;
  payloadPatch?: Partial<TPayload>;
}

export interface SignedTransitionOutcome<
  TState extends string = string,
  TRole extends string = string,
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> {
  ok: boolean;
  evaluation: GateEvaluationResult<TState, TRole>;
  instance: WorkflowInstance<TState, TRole, TPayload>;
  committedEntry: AuditChainEntry<TState, TRole> | null;
  error: string | null;
}

export interface ChainVerificationResult {
  valid: boolean;
  checkedCount: number;
  brokenAtIndex: number | null;
  reason: string | null;
  headHash: string;
}

export interface TemplateProfileSummary {
  templateId: string;
  version: string;
  name: string;
  stateCount: number;
  roleCount: number;
  transitionCount: number;
  constraintCount: number;
  constraintKinds: ConstraintKind[];
  minQuorum: number;
  maxQuorum: number;
}

export interface TemplateUsageDiff {
  schemaVersion: typeof BONEFRAME_SCHEMA_VERSION;
  sharedCorePrimitives: readonly string[];
  duplicatedCoreLoc: number;
  coreReuseRatio: number;
  left: TemplateProfileSummary;
  right: TemplateProfileSummary;
  sharedConstraintKinds: ConstraintKind[];
  leftOnlyConstraintKinds: ConstraintKind[];
  rightOnlyConstraintKinds: ConstraintKind[];
  stateDelta: number;
  transitionDelta: number;
  constraintDelta: number;
}

export interface AuditBundle<
  TState extends string = string,
  TRole extends string = string,
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> {
  schemaVersion: typeof BONEFRAME_SCHEMA_VERSION;
  exportedAt: string;
  templateMeta: {
    templateId: string;
    version: string;
    name: string;
    initialState: TState;
    terminalStates: readonly TState[];
  };
  instanceSnapshot: {
    instanceId: string;
    title: string;
    currentState: TState;
    payload: TPayload;
    approvals: ApprovalRecord<TRole>[];
    createdAt: string;
    updatedAt: string;
  };
  chainVerification: ChainVerificationResult;
  auditChain: AuditChainEntry<TState, TRole>[];
  bundleDigest: string;
}

export class TemplateValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TemplateValidationError';
  }
}

export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  const pairs = keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`);
  return `{${pairs.join(',')}}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new Error('WebCrypto SubtleCrypto is required for SHA-256 hashing');
  }
  const bytes = new TextEncoder().encode(input);
  const digest = await cryptoObj.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function computeAuditEntryHash<TState extends string, TRole extends string>(
  entry: Omit<AuditChainEntry<TState, TRole>, 'entryHash'>,
): Promise<string> {
  return sha256Hex(canonicalStringify(entry));
}

export function defineWorkflowTemplate<
  TState extends string,
  TRole extends string,
  TPayload extends Record<string, unknown>,
>(input: WorkflowTemplateInput<TState, TRole, TPayload>): WorkflowTemplate<TState, TRole, TPayload> {
  if (!input.templateId.trim()) {
    throw new TemplateValidationError('templateId must be non-empty');
  }
  if (!input.version.trim()) {
    throw new TemplateValidationError('version must be non-empty');
  }
  if (input.states.length === 0) {
    throw new TemplateValidationError('states must define at least one state');
  }
  if (input.roles.length === 0) {
    throw new TemplateValidationError('roles must define at least one role');
  }
  if (input.transitions.length === 0) {
    throw new TemplateValidationError('transitions must define at least one transition');
  }

  const stateIds = new Set<string>();
  for (const state of input.states) {
    if (stateIds.has(state.id)) {
      throw new TemplateValidationError(`Duplicate state id: ${state.id}`);
    }
    stateIds.add(state.id);
  }

  if (!stateIds.has(input.initialState)) {
    throw new TemplateValidationError(`initialState "${input.initialState}" does not exist in states`);
  }

  if (input.terminalStates.length === 0) {
    throw new TemplateValidationError('terminalStates must include at least one state');
  }
  for (const term of input.terminalStates) {
    if (!stateIds.has(term)) {
      throw new TemplateValidationError(`terminalState "${term}" does not exist in states`);
    }
  }

  const roleIds = new Set<string>();
  for (const role of input.roles) {
    if (roleIds.has(role.id)) {
      throw new TemplateValidationError(`Duplicate role id: ${role.id}`);
    }
    roleIds.add(role.id);
  }

  const transitionIds = new Set<string>();
  for (const tr of input.transitions) {
    if (transitionIds.has(tr.id)) {
      throw new TemplateValidationError(`Duplicate transition id: ${tr.id}`);
    }
    transitionIds.add(tr.id);

    if (!stateIds.has(tr.from)) {
      throw new TemplateValidationError(`Transition "${tr.id}" references unknown from state "${tr.from}"`);
    }
    if (!stateIds.has(tr.to)) {
      throw new TemplateValidationError(`Transition "${tr.id}" references unknown to state "${tr.to}"`);
    }
    if (tr.requiredRoles.length === 0) {
      throw new TemplateValidationError(`Transition "${tr.id}" must require at least one role`);
    }
    for (const r of tr.requiredRoles) {
      if (!roleIds.has(r)) {
        throw new TemplateValidationError(`Transition "${tr.id}" references unknown role "${r}"`);
      }
    }
    if (!Number.isInteger(tr.quorum) || tr.quorum < 1) {
      throw new TemplateValidationError(`Transition "${tr.id}" quorum must be an integer >= 1`);
    }
    if (tr.distinctRolesRequired !== undefined && tr.distinctRolesRequired > tr.requiredRoles.length) {
      throw new TemplateValidationError(
        `Transition "${tr.id}" distinctRolesRequired cannot exceed requiredRoles length`,
      );
    }

    const constraintIds = new Set<string>();
    for (const c of tr.constraints) {
      if (constraintIds.has(c.id)) {
        throw new TemplateValidationError(`Duplicate constraint id "${c.id}" in transition "${tr.id}"`);
      }
      constraintIds.add(c.id);
    }
  }

  return {
    ...input,
    schemaVersion: BONEFRAME_SCHEMA_VERSION,
    frozen: true,
  };
}

export async function createWorkflowInstance<
  TState extends string,
  TRole extends string,
  TPayload extends Record<string, unknown>,
>(
  template: WorkflowTemplate<TState, TRole, TPayload>,
  params: {
    instanceId: string;
    title: string;
    payload: TPayload;
    createdAt?: string;
    actorId?: string;
  },
): Promise<WorkflowInstance<TState, TRole, TPayload>> {
  const timestampIso = params.createdAt ?? new Date().toISOString();
  const payloadCopy = structuredClone(params.payload);
  const payloadDigest = await sha256Hex(canonicalStringify(payloadCopy));

  const genesisBody: Omit<AuditChainEntry<TState, TRole>, 'entryHash'> = {
    index: 0,
    kind: 'INSTANCE_CREATED',
    templateId: template.templateId,
    instanceId: params.instanceId,
    timestampIso,
    actorId: params.actorId ?? 'system-init',
    role: 'SYSTEM',
    transitionId: null,
    fromState: null,
    toState: template.initialState,
    note: `Initialized ${template.templateId} (${template.version})`,
    payloadDigest,
    prevHash: GENESIS_HASH,
  };
  const entryHash = await computeAuditEntryHash(genesisBody);

  return {
    instanceId: params.instanceId,
    title: params.title,
    templateId: template.templateId,
    templateVersion: template.version,
    currentState: template.initialState,
    payload: payloadCopy,
    approvals: [],
    auditChain: [{ ...genesisBody, entryHash }],
    createdAt: timestampIso,
    updatedAt: timestampIso,
  };
}

function evaluateSingleConstraint<TPayload extends Record<string, unknown>>(
  constraint: GateConstraint<TPayload>,
  payload: TPayload,
): ConstraintEvaluationResult {
  const fieldKey = constraint.field ?? null;
  const rawValue = fieldKey ? payload[fieldKey] : undefined;
  const unitSuffix = constraint.unit ? ` ${constraint.unit}` : '';

  let passed = false;
  let actualSummary = String(rawValue ?? 'undefined');
  let expectedSummary = '';

  switch (constraint.kind) {
    case 'boolean_true': {
      const target = constraint.expectedBoolean ?? true;
      passed = rawValue === target;
      actualSummary = String(Boolean(rawValue));
      expectedSummary = String(target);
      break;
    }
    case 'numeric_max': {
      const max = constraint.max ?? 0;
      const num = typeof rawValue === 'number' ? rawValue : Number.NaN;
      passed = Number.isFinite(num) && num <= max;
      actualSummary = Number.isFinite(num) ? `${num}${unitSuffix}` : 'NaN';
      expectedSummary = `<= ${max}${unitSuffix}`;
      break;
    }
    case 'numeric_min': {
      const min = constraint.min ?? 0;
      const num = typeof rawValue === 'number' ? rawValue : Number.NaN;
      passed = Number.isFinite(num) && num >= min;
      actualSummary = Number.isFinite(num) ? `${num}${unitSuffix}` : 'NaN';
      expectedSummary = `>= ${min}${unitSuffix}`;
      break;
    }
    case 'numeric_range': {
      const min = constraint.min ?? -Infinity;
      const max = constraint.max ?? Infinity;
      const num = typeof rawValue === 'number' ? rawValue : Number.NaN;
      passed = Number.isFinite(num) && num >= min && num <= max;
      actualSummary = Number.isFinite(num) ? `${num}${unitSuffix}` : 'NaN';
      expectedSummary = `${min}..${max}${unitSuffix}`;
      break;
    }
    case 'equals': {
      passed = rawValue === constraint.expectedValue;
      actualSummary = String(rawValue ?? 'undefined');
      expectedSummary = String(constraint.expectedValue ?? '');
      break;
    }
    case 'non_empty': {
      const str = typeof rawValue === 'string' ? rawValue.trim() : '';
      passed = str.length > 0;
      actualSummary = str.length > 0 ? str : '(empty)';
      expectedSummary = 'non-empty string';
      break;
    }
    case 'predicate': {
      passed = constraint.evaluate ? Boolean(constraint.evaluate(payload)) : false;
      actualSummary = passed ? 'satisfied' : 'unsatisfied';
      expectedSummary = 'predicate == true';
      break;
    }
  }

  return {
    id: constraint.id,
    label: constraint.label,
    kind: constraint.kind,
    field: fieldKey,
    passed,
    actualSummary,
    expectedSummary,
    blockingReason: passed ? null : constraint.failureMessage,
  };
}

export function evaluateGateConstraints<
  TState extends string,
  TRole extends string,
  TPayload extends Record<string, unknown>,
>(
  template: WorkflowTemplate<TState, TRole, TPayload>,
  instance: WorkflowInstance<TState, TRole, TPayload>,
  transitionId: string,
  candidateApprovals: readonly ApprovalRecord<TRole>[] = [],
): GateEvaluationResult<TState, TRole> {
  const transition = template.transitions.find((t) => t.id === transitionId);
  if (!transition) {
    throw new Error(`Unknown transition "${transitionId}" for template "${template.templateId}"`);
  }

  const stateMatches = instance.currentState === transition.from;
  const constraintResults = transition.constraints.map((c) =>
    evaluateSingleConstraint(c, instance.payload),
  );

  const combinedApprovals = [
    ...instance.approvals.filter((a) => a.transitionId === transitionId),
    ...candidateApprovals.filter((a) => a.transitionId === transitionId),
  ];

  const uniqueSigners = new Map<string, ApprovalRecord<TRole>>();
  for (const approval of combinedApprovals) {
    if (transition.requiredRoles.includes(approval.role)) {
      uniqueSigners.set(`${approval.actorId}::${approval.role}`, approval);
    }
  }

  const validApprovals = Array.from(uniqueSigners.values());
  const signedRoles = new Set<TRole>(validApprovals.map((a) => a.role));
  const distinctRolesRequired = transition.distinctRolesRequired ?? 1;
  const approvalsCount = validApprovals.length;
  const distinctRolesCount = signedRoles.size;
  const quorumMet =
    approvalsCount >= transition.quorum && distinctRolesCount >= distinctRolesRequired;

  const missingRoles = transition.requiredRoles.filter((r) => !signedRoles.has(r));

  const blockingReasons: string[] = [];
  if (!stateMatches) {
    blockingReasons.push(
      `Current state "${instance.currentState}" does not match required source state "${transition.from}"`,
    );
  }
  for (const result of constraintResults) {
    if (!result.passed && result.blockingReason) {
      blockingReasons.push(result.blockingReason);
    }
  }
  if (!quorumMet) {
    blockingReasons.push(
      `Approval quorum unmet (${approvalsCount}/${transition.quorum} signatures, ${distinctRolesCount}/${distinctRolesRequired} distinct roles)`,
    );
  }

  const allConstraintsPass = constraintResults.every((r) => r.passed);
  const allowed = stateMatches && allConstraintsPass && quorumMet;

  return {
    transitionId: transition.id,
    transitionLabel: transition.label,
    fromState: transition.from,
    toState: transition.to,
    stateMatches,
    allowed,
    quorumRequired: transition.quorum,
    approvalsCount,
    distinctRolesCount,
    distinctRolesRequired,
    quorumMet,
    missingRoles: [...missingRoles],
    constraintResults,
    blockingReasons,
  };
}

export async function recordApproval<
  TState extends string,
  TRole extends string,
  TPayload extends Record<string, unknown>,
>(
  template: WorkflowTemplate<TState, TRole, TPayload>,
  instance: WorkflowInstance<TState, TRole, TPayload>,
  request: {
    transitionId: string;
    actorId: string;
    role: TRole;
    note: string;
    timestampIso?: string;
  },
): Promise<{
  ok: boolean;
  instance: WorkflowInstance<TState, TRole, TPayload>;
  entry: AuditChainEntry<TState, TRole> | null;
  error: string | null;
}> {
  const transition = template.transitions.find((t) => t.id === request.transitionId);
  if (!transition) {
    return {
      ok: false,
      instance,
      entry: null,
      error: `Unknown transition "${request.transitionId}"`,
    };
  }
  if (instance.currentState !== transition.from) {
    return {
      ok: false,
      instance,
      entry: null,
      error: `Cannot sign "${transition.id}" while state is "${instance.currentState}"`,
    };
  }
  if (!transition.requiredRoles.includes(request.role)) {
    return {
      ok: false,
      instance,
      entry: null,
      error: `Role "${request.role}" is not authorized to sign "${transition.id}"`,
    };
  }

  const duplicate = instance.approvals.some(
    (a) =>
      a.transitionId === request.transitionId &&
      a.actorId === request.actorId &&
      a.role === request.role,
  );
  if (duplicate) {
    return {
      ok: false,
      instance,
      entry: null,
      error: `Actor "${request.actorId}" (${request.role}) has already signed "${request.transitionId}"`,
    };
  }

  const timestampIso = request.timestampIso ?? new Date().toISOString();
  const nextApproval: ApprovalRecord<TRole> = {
    transitionId: request.transitionId,
    actorId: request.actorId,
    role: request.role,
    signedAt: timestampIso,
    note: request.note,
  };

  const payloadDigest = await sha256Hex(canonicalStringify(instance.payload));
  const prevEntry = instance.auditChain[instance.auditChain.length - 1];
  const prevHash = prevEntry ? prevEntry.entryHash : GENESIS_HASH;
  const entryBody: Omit<AuditChainEntry<TState, TRole>, 'entryHash'> = {
    index: instance.auditChain.length,
    kind: 'APPROVAL_RECORDED',
    templateId: template.templateId,
    instanceId: instance.instanceId,
    timestampIso,
    actorId: request.actorId,
    role: request.role,
    transitionId: request.transitionId,
    fromState: instance.currentState,
    toState: instance.currentState,
    note: request.note,
    payloadDigest,
    prevHash,
  };
  const entryHash = await computeAuditEntryHash(entryBody);
  const entry: AuditChainEntry<TState, TRole> = { ...entryBody, entryHash };

  const updated: WorkflowInstance<TState, TRole, TPayload> = {
    ...instance,
    approvals: [...instance.approvals, nextApproval],
    auditChain: [...instance.auditChain, entry],
    updatedAt: timestampIso,
  };

  return { ok: true, instance: updated, entry, error: null };
}

export async function applySignedTransition<
  TState extends string,
  TRole extends string,
  TPayload extends Record<string, unknown>,
>(
  template: WorkflowTemplate<TState, TRole, TPayload>,
  instance: WorkflowInstance<TState, TRole, TPayload>,
  request: SignedTransitionRequest<TRole, TPayload>,
): Promise<SignedTransitionOutcome<TState, TRole, TPayload>> {
  const transition = template.transitions.find((t) => t.id === request.transitionId);
  if (!transition) {
    throw new Error(`Unknown transition "${request.transitionId}" for template "${template.templateId}"`);
  }

  const timestampIso = request.timestampIso ?? new Date().toISOString();
  const nextPayload: TPayload = request.payloadPatch
    ? { ...structuredClone(instance.payload), ...structuredClone(request.payloadPatch) }
    : structuredClone(instance.payload);

  const previewInstance: WorkflowInstance<TState, TRole, TPayload> = {
    ...instance,
    payload: nextPayload,
  };

  const roleAuthorized = transition.requiredRoles.includes(request.role);
  const candidateApprovals: ApprovalRecord<TRole>[] = roleAuthorized
    ? [
        {
          transitionId: request.transitionId,
          actorId: request.actorId,
          role: request.role,
          signedAt: timestampIso,
          note: request.signatureNote,
        },
      ]
    : [];

  const evaluation = evaluateGateConstraints(
    template,
    previewInstance,
    request.transitionId,
    candidateApprovals,
  );

  if (!roleAuthorized) {
    const error = `Role "${request.role}" is not permitted for transition "${request.transitionId}"`;
    return {
      ok: false,
      evaluation: {
        ...evaluation,
        allowed: false,
        blockingReasons: [error, ...evaluation.blockingReasons],
      },
      instance,
      committedEntry: null,
      error,
    };
  }

  if (!evaluation.allowed) {
    return {
      ok: false,
      evaluation,
      instance,
      committedEntry: null,
      error: evaluation.blockingReasons[0] ?? 'Gate constraints blocked transition',
    };
  }

  const alreadySignedByCaller = instance.approvals.some(
    (a) =>
      a.transitionId === request.transitionId &&
      a.actorId === request.actorId &&
      a.role === request.role,
  );
  const nextApprovals = alreadySignedByCaller
    ? [...instance.approvals]
    : [...instance.approvals, ...candidateApprovals];

  const payloadDigest = await sha256Hex(canonicalStringify(nextPayload));
  const prevEntry = instance.auditChain[instance.auditChain.length - 1];
  const prevHash = prevEntry ? prevEntry.entryHash : GENESIS_HASH;

  const entryBody: Omit<AuditChainEntry<TState, TRole>, 'entryHash'> = {
    index: instance.auditChain.length,
    kind: 'TRANSITION_COMMITTED',
    templateId: template.templateId,
    instanceId: instance.instanceId,
    timestampIso,
    actorId: request.actorId,
    role: request.role,
    transitionId: transition.id,
    fromState: transition.from,
    toState: transition.to,
    note: request.signatureNote,
    payloadDigest,
    prevHash,
  };
  const entryHash = await computeAuditEntryHash(entryBody);
  const committedEntry: AuditChainEntry<TState, TRole> = { ...entryBody, entryHash };

  const updatedInstance: WorkflowInstance<TState, TRole, TPayload> = {
    ...instance,
    currentState: transition.to,
    payload: nextPayload,
    approvals: nextApprovals,
    auditChain: [...instance.auditChain, committedEntry],
    updatedAt: timestampIso,
  };

  return {
    ok: true,
    evaluation,
    instance: updatedInstance,
    committedEntry,
    error: null,
  };
}

export async function verifyAuditChain<TState extends string, TRole extends string>(
  chain: readonly AuditChainEntry<TState, TRole>[],
): Promise<ChainVerificationResult> {
  if (chain.length === 0) {
    return {
      valid: false,
      checkedCount: 0,
      brokenAtIndex: 0,
      reason: 'Audit chain is empty (missing genesis entry)',
      headHash: GENESIS_HASH,
    };
  }

  let expectedPrevHash = GENESIS_HASH;
  for (let i = 0; i < chain.length; i += 1) {
    const entry = chain[i];
    if (entry.index !== i) {
      return {
        valid: false,
        checkedCount: i,
        brokenAtIndex: i,
        reason: `Entry index mismatch at position ${i}: expected ${i}, got ${entry.index}`,
        headHash: expectedPrevHash,
      };
    }
    if (entry.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: i,
        brokenAtIndex: i,
        reason: `Broken prevHash link at index ${i}`,
        headHash: expectedPrevHash,
      };
    }
    const { entryHash, ...body } = entry;
    const recomputed = await computeAuditEntryHash(body);
    if (recomputed !== entryHash) {
      return {
        valid: false,
        checkedCount: i,
        brokenAtIndex: i,
        reason: `Tampered entryHash detected at index ${i}`,
        headHash: expectedPrevHash,
      };
    }
    expectedPrevHash = entryHash;
  }

  return {
    valid: true,
    checkedCount: chain.length,
    brokenAtIndex: null,
    reason: null,
    headHash: expectedPrevHash,
  };
}

function summarizeTemplate<
  TState extends string,
  TRole extends string,
  TPayload extends Record<string, unknown>,
>(template: WorkflowTemplate<TState, TRole, TPayload>): TemplateProfileSummary {
  const constraintKindsSet = new Set<ConstraintKind>();
  let constraintCount = 0;
  let minQuorum = Infinity;
  let maxQuorum = 0;

  for (const tr of template.transitions) {
    constraintCount += tr.constraints.length;
    if (tr.quorum < minQuorum) minQuorum = tr.quorum;
    if (tr.quorum > maxQuorum) maxQuorum = tr.quorum;
    for (const c of tr.constraints) {
      constraintKindsSet.add(c.kind);
    }
  }

  return {
    templateId: template.templateId,
    version: template.version,
    name: template.name,
    stateCount: template.states.length,
    roleCount: template.roles.length,
    transitionCount: template.transitions.length,
    constraintCount,
    constraintKinds: Array.from(constraintKindsSet).sort(),
    minQuorum: Number.isFinite(minQuorum) ? minQuorum : 0,
    maxQuorum,
  };
}

export function diffTemplateUsage<
  TStateA extends string,
  TRoleA extends string,
  TPayloadA extends Record<string, unknown>,
  TStateB extends string,
  TRoleB extends string,
  TPayloadB extends Record<string, unknown>,
>(
  templateA: WorkflowTemplate<TStateA, TRoleA, TPayloadA>,
  templateB: WorkflowTemplate<TStateB, TRoleB, TPayloadB>,
): TemplateUsageDiff {
  const left = summarizeTemplate(templateA);
  const right = summarizeTemplate(templateB);

  const leftSet = new Set(left.constraintKinds);
  const rightSet = new Set(right.constraintKinds);

  const sharedConstraintKinds = left.constraintKinds.filter((k) => rightSet.has(k));
  const leftOnlyConstraintKinds = left.constraintKinds.filter((k) => !rightSet.has(k));
  const rightOnlyConstraintKinds = right.constraintKinds.filter((k) => !leftSet.has(k));

  return {
    schemaVersion: BONEFRAME_SCHEMA_VERSION,
    sharedCorePrimitives: CORE_PRIMITIVES,
    duplicatedCoreLoc: 0,
    coreReuseRatio: 1,
    left,
    right,
    sharedConstraintKinds,
    leftOnlyConstraintKinds,
    rightOnlyConstraintKinds,
    stateDelta: left.stateCount - right.stateCount,
    transitionDelta: left.transitionCount - right.transitionCount,
    constraintDelta: left.constraintCount - right.constraintCount,
  };
}

export async function exportAuditBundle<
  TState extends string,
  TRole extends string,
  TPayload extends Record<string, unknown>,
>(
  template: WorkflowTemplate<TState, TRole, TPayload>,
  instance: WorkflowInstance<TState, TRole, TPayload>,
  exportedAt?: string,
): Promise<AuditBundle<TState, TRole, TPayload>> {
  const timestamp = exportedAt ?? new Date().toISOString();
  const chainVerification = await verifyAuditChain(instance.auditChain);

  const coreBundle = {
    schemaVersion: BONEFRAME_SCHEMA_VERSION,
    exportedAt: timestamp,
    templateMeta: {
      templateId: template.templateId,
      version: template.version,
      name: template.name,
      initialState: template.initialState,
      terminalStates: template.terminalStates,
    },
    instanceSnapshot: {
      instanceId: instance.instanceId,
      title: instance.title,
      currentState: instance.currentState,
      payload: structuredClone(instance.payload),
      approvals: structuredClone(instance.approvals),
      createdAt: instance.createdAt,
      updatedAt: instance.updatedAt,
    },
    chainVerification,
    auditChain: structuredClone(instance.auditChain),
  };

  const bundleDigest = await sha256Hex(canonicalStringify(coreBundle));
  return {
    ...coreBundle,
    bundleDigest,
  };
}
