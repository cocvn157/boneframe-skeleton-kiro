import { describe, expect, it } from 'vitest';
import {
  applySignedTransition,
  evaluateGateConstraints,
  exportAuditBundle,
  recordApproval,
  verifyAuditChain,
} from '../shared/boneframeCore';
import {
  CLINIC_CASE_SEEDS,
  clinicShiftTemplate,
  createClinicShiftInstance,
} from '../apps/clinicShift';

describe('App 1: ClinicShift ICU Handover Gate', () => {
  it('defines 5 clinical states, 4 roles, and 5 transitions', () => {
    expect(clinicShiftTemplate.states).toHaveLength(5);
    expect(clinicShiftTemplate.roles).toHaveLength(4);
    expect(clinicShiftTemplate.transitions).toHaveLength(5);
    expect(clinicShiftTemplate.initialState).toBe('SHIFT_DRAFT');
    expect(clinicShiftTemplate.terminalStates).toEqual(['HANDOVER_ACCEPTED']);
  });

  it('initializes ICU-BED-04 seed with valid genesis chain', async () => {
    const inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[0], '2026-12-03T07:00:00Z');
    expect(inst.currentState).toBe('SHIFT_DRAFT');
    const ver = await verifyAuditChain(inst.auditChain);
    expect(ver.valid).toBe(true);
    expect(ver.checkedCount).toBe(1);
  });

  it('blocks submit_clinical_review when NEWS2 acuity exceeds 14 pts', async () => {
    const inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[0]);
    const outcome = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'submit_clinical_review',
      actorId: 'rn.k.chen',
      role: 'OUTGOING_RN',
      signatureNote: 'high acuity check',
      payloadPatch: { acuityScoreNews2: 17 },
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.instance.currentState).toBe('SHIFT_DRAFT');
    expect(outcome.evaluation.blockingReasons.some((r) => r.includes('14'))).toBe(true);
  });

  it('blocks submit_clinical_review when vitals or SBAR summary missing', async () => {
    const inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[0]);
    const outcome = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'submit_clinical_review',
      actorId: 'rn.k.chen',
      role: 'OUTGOING_RN',
      signatureNote: 'missing vitals',
      payloadPatch: { vitalsVerified: false, handoffSummary: '' },
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.evaluation.constraintResults.filter((c) => !c.passed)).toHaveLength(2);
  });

  it('blocks verify_med_and_labs when critical lab ack or dual med count is false', async () => {
    const base = await createClinicShiftInstance(CLINIC_CASE_SEEDS[0]);
    const s1 = await applySignedTransition(clinicShiftTemplate, base, {
      transitionId: 'submit_clinical_review',
      actorId: 'rn.k.chen',
      role: 'OUTGOING_RN',
      signatureNote: 'draft ready',
    });
    expect(s1.ok).toBe(true);

    const evalGate = evaluateGateConstraints(
      clinicShiftTemplate,
      s1.instance,
      'verify_med_and_labs',
    );
    expect(evalGate.allowed).toBe(false);
    expect(evalGate.blockingReasons.length).toBeGreaterThanOrEqual(2);
  });

  it('blocks verify_med_and_labs when infusion pump delta > 0.5%', async () => {
    const base = await createClinicShiftInstance(CLINIC_CASE_SEEDS[1]);
    const s1 = await applySignedTransition(clinicShiftTemplate, base, {
      transitionId: 'submit_clinical_review',
      actorId: 'rn.m.alvarez',
      role: 'OUTGOING_RN',
      signatureNote: 'night shift submit',
    });
    const co = await recordApproval(clinicShiftTemplate, s1.instance, {
      transitionId: 'verify_med_and_labs',
      actorId: 'rn.m.alvarez',
      role: 'OUTGOING_RN',
      note: 'outgoing pump check',
    });
    const blocked = await applySignedTransition(clinicShiftTemplate, co.instance, {
      transitionId: 'verify_med_and_labs',
      actorId: 'rn.d.okafor',
      role: 'INCOMING_RN',
      signatureNote: 'pump variance check',
      payloadPatch: { infusionPumpDeltaPct: 1.4 },
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.evaluation.blockingReasons[0]).toContain('0.5%');
  });

  it('completes full ICU handover through MED_RECONCILE to HANDOVER_ACCEPTED with quorum', async () => {
    let inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[1]);
    const t1 = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'submit_clinical_review',
      actorId: 'rn.m.alvarez',
      role: 'OUTGOING_RN',
      signatureNote: 'SBAR finalized',
    });
    expect(t1.ok).toBe(true);
    inst = t1.instance;

    const co1 = await recordApproval(clinicShiftTemplate, inst, {
      transitionId: 'verify_med_and_labs',
      actorId: 'rn.m.alvarez',
      role: 'OUTGOING_RN',
      note: 'Fentanyl & propofol dual count verified',
    });
    expect(co1.ok).toBe(true);
    inst = co1.instance;

    const t2 = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'verify_med_and_labs',
      actorId: 'rn.d.okafor',
      role: 'INCOMING_RN',
      signatureNote: 'Lab & pump counter-signed',
    });
    expect(t2.ok).toBe(true);
    expect(t2.instance.currentState).toBe('MED_RECONCILE');
    inst = t2.instance;

    const co2 = await recordApproval(clinicShiftTemplate, inst, {
      transitionId: 'complete_handover',
      actorId: 'rn.d.okafor',
      role: 'INCOMING_RN',
      note: 'Receiving RN accepts bed custody',
    });
    expect(co2.ok).toBe(true);
    inst = co2.instance;

    const t3 = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'complete_handover',
      actorId: 'md.r.sato',
      role: 'ATTENDING_MD',
      signatureNote: 'Attending intensivist final sign-off',
    });
    expect(t3.ok).toBe(true);
    expect(t3.instance.currentState).toBe('HANDOVER_ACCEPTED');

    const ver = await verifyAuditChain(t3.instance.auditChain);
    expect(ver.valid).toBe(true);
    expect(ver.checkedCount).toBe(6);

    const bundle = await exportAuditBundle(clinicShiftTemplate, t3.instance);
    expect(bundle.chainVerification.valid).toBe(true);
  });

  it('supports ESCALATION_HOLD and resolution back to CLINICAL_REVIEW', async () => {
    let inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[0]);
    const t1 = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'submit_clinical_review',
      actorId: 'rn.k.chen',
      role: 'OUTGOING_RN',
      signatureNote: 'Initial review',
    });
    inst = t1.instance;

    const hold = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'place_escalation_hold',
      actorId: 'rn.d.okafor',
      role: 'INCOMING_RN',
      signatureNote: 'Unacknowledged K+ 5.4 panic value',
    });
    expect(hold.ok).toBe(true);
    expect(hold.instance.currentState).toBe('ESCALATION_HOLD');

    const resolve = await applySignedTransition(clinicShiftTemplate, hold.instance, {
      transitionId: 'resolve_escalation',
      actorId: 'md.r.sato',
      role: 'ATTENDING_MD',
      signatureNote: 'K+ re-checked & insulin protocol ordered',
      payloadPatch: { criticalLabAcknowledged: true },
    });
    expect(resolve.ok).toBe(true);
    expect(resolve.instance.currentState).toBe('CLINICAL_REVIEW');
  });

  it('detects tampering on ClinicShift audit ledger', async () => {
    const inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[0]);
    const t1 = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'submit_clinical_review',
      actorId: 'rn.k.chen',
      role: 'OUTGOING_RN',
      signatureNote: 'Legitimate note',
    });
    const forged = t1.instance.auditChain.map((e, i) =>
      i === 1 ? { ...e, actorId: 'rn.spoofed' } : e,
    );
    const ver = await verifyAuditChain(forged);
    expect(ver.valid).toBe(false);
    expect(ver.brokenAtIndex).toBe(1);
  });

  it('rejects OUTGOING_RN attempting final complete_handover custody transfer', async () => {
    let inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[1]);
    inst = (
      await applySignedTransition(clinicShiftTemplate, inst, {
        transitionId: 'submit_clinical_review',
        actorId: 'rn.m.alvarez',
        role: 'OUTGOING_RN',
        signatureNote: 'submit',
      })
    ).instance;
    inst = (
      await recordApproval(clinicShiftTemplate, inst, {
        transitionId: 'verify_med_and_labs',
        actorId: 'rn.m.alvarez',
        role: 'OUTGOING_RN',
        note: 'co-sign',
      })
    ).instance;
    inst = (
      await applySignedTransition(clinicShiftTemplate, inst, {
        transitionId: 'verify_med_and_labs',
        actorId: 'rn.d.okafor',
        role: 'INCOMING_RN',
        signatureNote: 'verify',
      })
    ).instance;

    const unauthorized = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'complete_handover',
      actorId: 'rn.m.alvarez',
      role: 'OUTGOING_RN',
      signatureNote: 'cannot self-accept',
    });
    expect(unauthorized.ok).toBe(false);
    expect(unauthorized.error).toContain('OUTGOING_RN');
  });

  it('blocks place_escalation_hold if SBAR handoffSummary is cleared', async () => {
    let inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[0]);
    inst = (
      await applySignedTransition(clinicShiftTemplate, inst, {
        transitionId: 'submit_clinical_review',
        actorId: 'rn.k.chen',
        role: 'OUTGOING_RN',
        signatureNote: 'submit',
      })
    ).instance;

    const blockedHold = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'place_escalation_hold',
      actorId: 'rn.s.patel',
      role: 'CHARGE_RN',
      signatureNote: 'hold without note',
      payloadPatch: { handoffSummary: '   ' },
    });
    expect(blockedHold.ok).toBe(false);
    expect(blockedHold.instance.currentState).toBe('CLINICAL_REVIEW');
  });

  it('blocks complete_handover when only 1 of 2 required quorum signers signs', async () => {
    let inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[1]);
    inst = (
      await applySignedTransition(clinicShiftTemplate, inst, {
        transitionId: 'submit_clinical_review',
        actorId: 'rn.m.alvarez',
        role: 'OUTGOING_RN',
        signatureNote: 'submit',
      })
    ).instance;
    inst = (
      await recordApproval(clinicShiftTemplate, inst, {
        transitionId: 'verify_med_and_labs',
        actorId: 'rn.m.alvarez',
        role: 'OUTGOING_RN',
        note: 'co-sign',
      })
    ).instance;
    inst = (
      await applySignedTransition(clinicShiftTemplate, inst, {
        transitionId: 'verify_med_and_labs',
        actorId: 'rn.d.okafor',
        role: 'INCOMING_RN',
        signatureNote: 'verify',
      })
    ).instance;

    const soloFinal = await applySignedTransition(clinicShiftTemplate, inst, {
      transitionId: 'complete_handover',
      actorId: 'md.r.sato',
      role: 'ATTENDING_MD',
      signatureNote: 'missing incoming RN quorum',
    });
    expect(soloFinal.ok).toBe(false);
    expect(soloFinal.evaluation.quorumMet).toBe(false);
  });

  it('exports self-contained ClinicShift audit bundle with valid digest', async () => {
    const inst = await createClinicShiftInstance(CLINIC_CASE_SEEDS[0], '2026-12-03T08:00:00Z');
    const bundle = await exportAuditBundle(clinicShiftTemplate, inst, '2026-12-03T08:05:00Z');
    expect(bundle.templateMeta.templateId).toBe('clinic-shift-icu-handover');
    expect(bundle.bundleDigest).toMatch(/^[0-9a-f]{64}$/);
  });
});
