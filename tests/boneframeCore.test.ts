import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  GENESIS_HASH,
  TemplateValidationError,
  applySignedTransition,
  canonicalStringify,
  createWorkflowInstance,
  defineWorkflowTemplate,
  diffTemplateUsage,
  evaluateGateConstraints,
  exportAuditBundle,
  recordApproval,
  sha256Hex,
  verifyAuditChain,
} from '../shared/boneframeCore';

type TestState = 'DRAFT' | 'REVIEW' | 'HOLD' | 'DONE';
type TestRole = 'AUTHOR' | 'REVIEWER' | 'AUDITOR';
interface TestPayload extends Record<string, unknown> {
  flag: boolean;
  score: number;
  floor: number;
  band: number;
  code: string;
  tag: string;
  items: string[];
}

function makeSampleTemplate() {
  return defineWorkflowTemplate<TestState, TestRole, TestPayload>({
    templateId: 'generic-sample-gate',
    version: '1.0.0',
    name: 'Generic Sample Gate',
    summary: 'Pure generic gate for invariant verification',
    initialState: 'DRAFT',
    terminalStates: ['DONE'],
    states: [
      { id: 'DRAFT', label: 'Draft', description: 'Initial', kind: 'initial' },
      { id: 'REVIEW', label: 'Review', description: 'Mid', kind: 'intermediate' },
      { id: 'HOLD', label: 'Hold', description: 'Paused', kind: 'hold' },
      { id: 'DONE', label: 'Done', description: 'Terminal', kind: 'terminal' },
    ],
    roles: [
      { id: 'AUTHOR', label: 'Author', description: 'Submits' },
      { id: 'REVIEWER', label: 'Reviewer', description: 'Checks' },
      { id: 'AUDITOR', label: 'Auditor', description: 'Approves' },
    ],
    transitions: [
      {
        id: 'submit',
        label: 'Submit',
        from: 'DRAFT',
        to: 'REVIEW',
        requiredRoles: ['AUTHOR'],
        quorum: 1,
        constraints: [
          {
            id: 'c_bool',
            label: 'Flag true',
            kind: 'boolean_true',
            field: 'flag',
            failureMessage: 'flag must be true',
          },
          {
            id: 'c_max',
            label: 'Score <= 10',
            kind: 'numeric_max',
            field: 'score',
            max: 10,
            failureMessage: 'score exceeds 10',
          },
          {
            id: 'c_min',
            label: 'Floor >= 5',
            kind: 'numeric_min',
            field: 'floor',
            min: 5,
            failureMessage: 'floor below 5',
          },
          {
            id: 'c_range',
            label: 'Band 1..3',
            kind: 'numeric_range',
            field: 'band',
            min: 1,
            max: 3,
            failureMessage: 'band out of 1..3',
          },
          {
            id: 'c_eq',
            label: 'Code == OK',
            kind: 'equals',
            field: 'code',
            expectedValue: 'OK',
            failureMessage: 'code must equal OK',
          },
          {
            id: 'c_nonempty',
            label: 'Tag non-empty',
            kind: 'non_empty',
            field: 'tag',
            failureMessage: 'tag is empty',
          },
          {
            id: 'c_pred',
            label: 'Items non-empty',
            kind: 'predicate',
            evaluate: (p) => p.items.length > 0,
            failureMessage: 'items required',
          },
        ],
      },
      {
        id: 'approve',
        label: 'Approve',
        from: 'REVIEW',
        to: 'DONE',
        requiredRoles: ['REVIEWER', 'AUDITOR'],
        quorum: 2,
        distinctRolesRequired: 2,
        constraints: [],
      },
      {
        id: 'hold',
        label: 'Hold',
        from: 'REVIEW',
        to: 'HOLD',
        requiredRoles: ['AUDITOR'],
        quorum: 1,
        constraints: [],
      },
    ],
  });
}

const VALID_PAYLOAD: TestPayload = {
  flag: true,
  score: 8,
  floor: 6,
  band: 2,
  code: 'OK',
  tag: 'batch-01',
  items: ['a'],
};

describe('boneframeCore zero-dependency & purity invariants', () => {
  it('contains zero external imports and zero domain-specific keywords', () => {
    const coreSrc = readFileSync(
      path.resolve(__dirname, '../shared/boneframeCore.ts'),
      'utf8',
    ).toLowerCase();
    expect(coreSrc).not.toMatch(/^\s*import\s+/m);
    const forbiddenDomainTerms = [
      'icu',
      'nurse',
      'patient',
      'medication',
      'clinic',
      'customs',
      'container',
      'reefer',
      'phyto',
      'freight',
    ];
    for (const term of forbiddenDomainTerms) {
      expect(coreSrc).not.toContain(term);
    }
  });

  it('produces identical canonical JSON regardless of key insertion order', async () => {
    const a = canonicalStringify({ z: 1, a: { d: 4, c: 3 }, skip: undefined });
    const b = canonicalStringify({ a: { c: 3, d: 4 }, z: 1 });
    expect(a).toBe(b);
    expect(await sha256Hex(a)).toBe(await sha256Hex(b));
  });
});

describe('defineWorkflowTemplate validation invariants', () => {
  it('rejects empty templateId or version', () => {
    expect(() =>
      defineWorkflowTemplate({
        templateId: '  ',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['A'],
        states: [{ id: 'A', label: 'A', description: '', kind: 'initial' }],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          { id: 't', label: 't', from: 'A', to: 'A', requiredRoles: ['R'], quorum: 1, constraints: [] },
        ],
      }),
    ).toThrow(TemplateValidationError);
  });

  it('rejects duplicate state ids', () => {
    expect(() =>
      defineWorkflowTemplate({
        templateId: 'dup-state',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['A'],
        states: [
          { id: 'A', label: 'A', description: '', kind: 'initial' },
          { id: 'A', label: 'A2', description: '', kind: 'terminal' },
        ],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          { id: 't', label: 't', from: 'A', to: 'A', requiredRoles: ['R'], quorum: 1, constraints: [] },
        ],
      }),
    ).toThrow(/Duplicate state id/);
  });

  it('rejects unknown initialState or terminalState', () => {
    expect(() =>
      defineWorkflowTemplate({
        templateId: 'bad-init',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'MISSING' as 'A',
        terminalStates: ['A'],
        states: [{ id: 'A', label: 'A', description: '', kind: 'initial' }],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          { id: 't', label: 't', from: 'A', to: 'A', requiredRoles: ['R'], quorum: 1, constraints: [] },
        ],
      }),
    ).toThrow(/initialState/);
  });

  it('rejects unknown transition role or quorum < 1', () => {
    expect(() =>
      defineWorkflowTemplate({
        templateId: 'bad-role',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['B'],
        states: [
          { id: 'A', label: 'A', description: '', kind: 'initial' },
          { id: 'B', label: 'B', description: '', kind: 'terminal' },
        ],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          {
            id: 't',
            label: 't',
            from: 'A',
            to: 'B',
            requiredRoles: ['NOPE' as 'R'],
            quorum: 1,
            constraints: [],
          },
        ],
      }),
    ).toThrow(/unknown role/);

    expect(() =>
      defineWorkflowTemplate({
        templateId: 'bad-quorum',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['B'],
        states: [
          { id: 'A', label: 'A', description: '', kind: 'initial' },
          { id: 'B', label: 'B', description: '', kind: 'terminal' },
        ],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          {
            id: 't',
            label: 't',
            from: 'A',
            to: 'B',
            requiredRoles: ['R'],
            quorum: 0,
            constraints: [],
          },
        ],
      }),
    ).toThrow(/quorum/);
  });

  it('rejects duplicate constraint ids within a transition', () => {
    expect(() =>
      defineWorkflowTemplate({
        templateId: 'dup-c',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['B'],
        states: [
          { id: 'A', label: 'A', description: '', kind: 'initial' },
          { id: 'B', label: 'B', description: '', kind: 'terminal' },
        ],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          {
            id: 't',
            label: 't',
            from: 'A',
            to: 'B',
            requiredRoles: ['R'],
            quorum: 1,
            constraints: [
              { id: 'same', label: '1', kind: 'boolean_true', field: 'x', failureMessage: '1' },
              { id: 'same', label: '2', kind: 'boolean_true', field: 'y', failureMessage: '2' },
            ],
          },
        ],
      }),
    ).toThrow(/Duplicate constraint id/);
  });
});

describe('evaluateGateConstraints & applySignedTransition', () => {
  it('evaluates all 7 constraint kinds deterministically', async () => {
    const tpl = makeSampleTemplate();
    const inst = await createWorkflowInstance(tpl, {
      instanceId: 'sample-1',
      title: 'Sample 1',
      payload: VALID_PAYLOAD,
      createdAt: '2026-12-03T00:00:00.000Z',
    });

    const passEval = evaluateGateConstraints(tpl, inst, 'submit', [
      { transitionId: 'submit', actorId: 'u1', role: 'AUTHOR', signedAt: '2026-12-03T00:01:00.000Z', note: 'ok' },
    ]);
    expect(passEval.allowed).toBe(true);
    expect(passEval.constraintResults).toHaveLength(7);
    expect(passEval.constraintResults.every((r) => r.passed)).toBe(true);

    const brokenInst = {
      ...inst,
      payload: { flag: false, score: 15, floor: 2, band: 9, code: 'NO', tag: ' ', items: [] },
    };
    const failEval = evaluateGateConstraints(tpl, brokenInst, 'submit');
    expect(failEval.allowed).toBe(false);
    expect(failEval.constraintResults.filter((r) => !r.passed)).toHaveLength(7);
  });

  it('blocks unauthorized role without mutating instance or chain', async () => {
    const tpl = makeSampleTemplate();
    const inst = await createWorkflowInstance(tpl, {
      instanceId: 'sample-2',
      title: 'Sample 2',
      payload: VALID_PAYLOAD,
      createdAt: '2026-12-03T00:00:00.000Z',
    });

    const outcome = await applySignedTransition(tpl, inst, {
      transitionId: 'submit',
      actorId: 'aud-1',
      role: 'AUDITOR',
      signatureNote: 'unauthorized attempt',
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.committedEntry).toBeNull();
    expect(outcome.instance.currentState).toBe('DRAFT');
    expect(outcome.instance.auditChain).toHaveLength(1);
  });

  it('enforces multi-signer distinct-role quorum via recordApproval + applySignedTransition', async () => {
    const tpl = makeSampleTemplate();
    let inst = await createWorkflowInstance(tpl, {
      instanceId: 'sample-3',
      title: 'Sample 3',
      payload: VALID_PAYLOAD,
      createdAt: '2026-12-03T00:00:00.000Z',
    });

    const step1 = await applySignedTransition(tpl, inst, {
      transitionId: 'submit',
      actorId: 'author-1',
      role: 'AUTHOR',
      signatureNote: 'submitted',
    });
    expect(step1.ok).toBe(true);
    inst = step1.instance;

    // Single reviewer cannot satisfy quorum 2
    const blockedQuorum = await applySignedTransition(tpl, inst, {
      transitionId: 'approve',
      actorId: 'rev-1',
      role: 'REVIEWER',
      signatureNote: 'solo sign attempt',
    });
    expect(blockedQuorum.ok).toBe(false);
    expect(blockedQuorum.evaluation.quorumMet).toBe(false);

    // Record co-signature from REVIEWER
    const coSign = await recordApproval(tpl, inst, {
      transitionId: 'approve',
      actorId: 'rev-1',
      role: 'REVIEWER',
      note: 'reviewer checked',
    });
    expect(coSign.ok).toBe(true);
    inst = coSign.instance;

    // Duplicate same role from another reviewer still fails distinctRolesRequired=2
    const sameRoleFail = await applySignedTransition(tpl, inst, {
      transitionId: 'approve',
      actorId: 'rev-2',
      role: 'REVIEWER',
      signatureNote: 'same role attempt',
    });
    expect(sameRoleFail.ok).toBe(false);

    // AUDITOR completes distinct role quorum 2
    const finalOk = await applySignedTransition(tpl, inst, {
      transitionId: 'approve',
      actorId: 'aud-1',
      role: 'AUDITOR',
      signatureNote: 'final sign',
    });
    expect(finalOk.ok).toBe(true);
    expect(finalOk.instance.currentState).toBe('DONE');
    expect(finalOk.instance.auditChain).toHaveLength(4);
  });
});

describe('verifyAuditChain, exportAuditBundle & diffTemplateUsage', () => {
  it('detects empty chain, tampered entry note, broken prevHash, and index drift', async () => {
    const emptyRes = await verifyAuditChain([]);
    expect(emptyRes.valid).toBe(false);
    expect(emptyRes.brokenAtIndex).toBe(0);

    const tpl = makeSampleTemplate();
    const inst0 = await createWorkflowInstance(tpl, {
      instanceId: 'sample-4',
      title: 'Sample 4',
      payload: VALID_PAYLOAD,
      createdAt: '2026-12-03T00:00:00.000Z',
    });
    expect(inst0.auditChain[0].prevHash).toBe(GENESIS_HASH);

    const step1 = await applySignedTransition(tpl, inst0, {
      transitionId: 'submit',
      actorId: 'author-1',
      role: 'AUTHOR',
      signatureNote: 'clean submit',
      timestampIso: '2026-12-03T00:05:00.000Z',
    });
    const chain = step1.instance.auditChain;
    expect((await verifyAuditChain(chain)).valid).toBe(true);

    // Tamper entry #1 note
    const tamperedNote = chain.map((e, i) => (i === 1 ? { ...e, note: 'forged' } : e));
    const resNote = await verifyAuditChain(tamperedNote);
    expect(resNote.valid).toBe(false);
    expect(resNote.brokenAtIndex).toBe(1);

    // Tamper entry #1 prevHash
    const tamperedPrev = chain.map((e, i) => (i === 1 ? { ...e, prevHash: GENESIS_HASH } : e));
    const resPrev = await verifyAuditChain(tamperedPrev);
    expect(resPrev.valid).toBe(false);
    expect(resPrev.brokenAtIndex).toBe(1);

    // Tamper entry #0 index
    const tamperedIdx = chain.map((e, i) => (i === 0 ? { ...e, index: 99 } : e));
    const resIdx = await verifyAuditChain(tamperedIdx);
    expect(resIdx.valid).toBe(false);
    expect(resIdx.brokenAtIndex).toBe(0);
  });

  it('exports verifiable audit bundle with deterministic bundleDigest', async () => {
    const tpl = makeSampleTemplate();
    const inst = await createWorkflowInstance(tpl, {
      instanceId: 'sample-5',
      title: 'Sample 5',
      payload: VALID_PAYLOAD,
      createdAt: '2026-12-03T00:00:00.000Z',
    });
    const b1 = await exportAuditBundle(tpl, inst, '2026-12-03T01:00:00.000Z');
    const b2 = await exportAuditBundle(tpl, inst, '2026-12-03T01:00:00.000Z');
    expect(b1.chainVerification.valid).toBe(true);
    expect(b1.bundleDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(b1.bundleDigest).toBe(b2.bundleDigest);
  });

  it('diffTemplateUsage proves 0 duplicated core LOC and 100% reuse ratio', () => {
    const tplA = makeSampleTemplate();
    const tplB = defineWorkflowTemplate({
      templateId: 'second-tpl',
      version: '2.0.0',
      name: 'Second',
      summary: 'Second',
      initialState: 'S1',
      terminalStates: ['S2'],
      states: [
        { id: 'S1', label: 'S1', description: '', kind: 'initial' },
        { id: 'S2', label: 'S2', description: '', kind: 'terminal' },
      ],
      roles: [{ id: 'R1', label: 'R1', description: '' }],
      transitions: [
        {
          id: 'go',
          label: 'Go',
          from: 'S1',
          to: 'S2',
          requiredRoles: ['R1'],
          quorum: 1,
          constraints: [{ id: 'c1', label: 'c1', kind: 'boolean_true', field: 'ok', failureMessage: 'no' }],
        },
      ],
    });
    const diff = diffTemplateUsage(tplA, tplB);
    expect(diff.duplicatedCoreLoc).toBe(0);
    expect(diff.coreReuseRatio).toBe(1);
    expect(diff.sharedConstraintKinds).toEqual(['boolean_true']);
  });
});

describe('boneframeCore extended edge-case invariants', () => {
  it('rejects empty states, roles, transitions, or terminalStates', () => {
    expect(() =>
      defineWorkflowTemplate({
        templateId: 'no-states',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['A'],
        states: [],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          { id: 't', label: 't', from: 'A', to: 'A', requiredRoles: ['R'], quorum: 1, constraints: [] },
        ],
      }),
    ).toThrow(/states/);

    expect(() =>
      defineWorkflowTemplate({
        templateId: 'no-roles',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['A'],
        states: [{ id: 'A', label: 'A', description: '', kind: 'initial' }],
        roles: [],
        transitions: [
          { id: 't', label: 't', from: 'A', to: 'A', requiredRoles: ['R'], quorum: 1, constraints: [] },
        ],
      }),
    ).toThrow(/roles/);

    expect(() =>
      defineWorkflowTemplate({
        templateId: 'no-transitions',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['A'],
        states: [{ id: 'A', label: 'A', description: '', kind: 'initial' }],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [],
      }),
    ).toThrow(/transitions/);
  });

  it('rejects duplicate role ids, duplicate transition ids, and unknown to/from states', () => {
    expect(() =>
      defineWorkflowTemplate({
        templateId: 'dup-role',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['A'],
        states: [{ id: 'A', label: 'A', description: '', kind: 'initial' }],
        roles: [
          { id: 'R', label: 'R1', description: '' },
          { id: 'R', label: 'R2', description: '' },
        ],
        transitions: [
          { id: 't', label: 't', from: 'A', to: 'A', requiredRoles: ['R'], quorum: 1, constraints: [] },
        ],
      }),
    ).toThrow(/Duplicate role id/);

    expect(() =>
      defineWorkflowTemplate({
        templateId: 'dup-tr',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['A'],
        states: [{ id: 'A', label: 'A', description: '', kind: 'initial' }],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          { id: 't', label: 't1', from: 'A', to: 'A', requiredRoles: ['R'], quorum: 1, constraints: [] },
          { id: 't', label: 't2', from: 'A', to: 'A', requiredRoles: ['R'], quorum: 1, constraints: [] },
        ],
      }),
    ).toThrow(/Duplicate transition id/);

    expect(() =>
      defineWorkflowTemplate({
        templateId: 'bad-to',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['A'],
        states: [{ id: 'A', label: 'A', description: '', kind: 'initial' }],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          { id: 't', label: 't', from: 'A', to: 'GHOST' as 'A', requiredRoles: ['R'], quorum: 1, constraints: [] },
        ],
      }),
    ).toThrow(/unknown to state/);
  });

  it('rejects distinctRolesRequired exceeding requiredRoles length', () => {
    expect(() =>
      defineWorkflowTemplate({
        templateId: 'bad-distinct',
        version: '1.0',
        name: 'x',
        summary: 'x',
        initialState: 'A',
        terminalStates: ['B'],
        states: [
          { id: 'A', label: 'A', description: '', kind: 'initial' },
          { id: 'B', label: 'B', description: '', kind: 'terminal' },
        ],
        roles: [{ id: 'R', label: 'R', description: '' }],
        transitions: [
          {
            id: 't',
            label: 't',
            from: 'A',
            to: 'B',
            requiredRoles: ['R'],
            quorum: 1,
            distinctRolesRequired: 2,
            constraints: [],
          },
        ],
      }),
    ).toThrow(/distinctRolesRequired/);
  });

  it('rejects recordApproval for wrong state, unauthorized role, or duplicate signer', async () => {
    const tpl = makeSampleTemplate();
    const inst = await createWorkflowInstance(tpl, {
      instanceId: 'edge-1',
      title: 'Edge 1',
      payload: VALID_PAYLOAD,
    });

    const wrongState = await recordApproval(tpl, inst, {
      transitionId: 'approve',
      actorId: 'rev-1',
      role: 'REVIEWER',
      note: 'too early',
    });
    expect(wrongState.ok).toBe(false);

    const badRole = await recordApproval(tpl, inst, {
      transitionId: 'submit',
      actorId: 'aud-1',
      role: 'AUDITOR',
      note: 'wrong role',
    });
    expect(badRole.ok).toBe(false);

    const first = await recordApproval(tpl, inst, {
      transitionId: 'submit',
      actorId: 'auth-1',
      role: 'AUTHOR',
      note: 'signed once',
    });
    expect(first.ok).toBe(true);

    const dup = await recordApproval(tpl, first.instance, {
      transitionId: 'submit',
      actorId: 'auth-1',
      role: 'AUTHOR',
      note: 'signed twice',
    });
    expect(dup.ok).toBe(false);
  });

  it('rejects applySignedTransition when instance currentState does not match fromState', async () => {
    const tpl = makeSampleTemplate();
    const inst = await createWorkflowInstance(tpl, {
      instanceId: 'edge-2',
      title: 'Edge 2',
      payload: VALID_PAYLOAD,
    });
    const wrongState = await applySignedTransition(tpl, inst, {
      transitionId: 'approve',
      actorId: 'aud-1',
      role: 'AUDITOR',
      signatureNote: 'skip draft',
    });
    expect(wrongState.ok).toBe(false);
    expect(wrongState.evaluation.stateMatches).toBe(false);
  });

  it('detects payloadDigest tampering at genesis entry #0', async () => {
    const tpl = makeSampleTemplate();
    const inst = await createWorkflowInstance(tpl, {
      instanceId: 'edge-3',
      title: 'Edge 3',
      payload: VALID_PAYLOAD,
    });
    const tampered = inst.auditChain.map((e, i) =>
      i === 0 ? { ...e, payloadDigest: 'f'.repeat(64) } : e,
    );
    const ver = await verifyAuditChain(tampered);
    expect(ver.valid).toBe(false);
    expect(ver.brokenAtIndex).toBe(0);
  });

  it('captures updated payloadPatch and approvals in exportAuditBundle', async () => {
    const tpl = makeSampleTemplate();
    const inst = await createWorkflowInstance(tpl, {
      instanceId: 'edge-4',
      title: 'Edge 4',
      payload: VALID_PAYLOAD,
    });
    const t1 = await applySignedTransition(tpl, inst, {
      transitionId: 'submit',
      actorId: 'auth-1',
      role: 'AUTHOR',
      signatureNote: 'patched tag',
      payloadPatch: { tag: 'batch-02' },
    });
    const bundle = await exportAuditBundle(tpl, t1.instance);
    expect(bundle.instanceSnapshot.payload.tag).toBe('batch-02');
    expect(bundle.instanceSnapshot.approvals).toHaveLength(1);
    expect(bundle.auditChain).toHaveLength(2);
  });
});
