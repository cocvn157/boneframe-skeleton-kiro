import { describe, expect, it } from 'vitest';
import {
  applySignedTransition,
  diffTemplateUsage,
  evaluateGateConstraints,
  exportAuditBundle,
  recordApproval,
  verifyAuditChain,
} from '../shared/boneframeCore';
import { clinicShiftTemplate } from '../apps/clinicShift';
import {
  FREIGHT_CASE_SEEDS,
  createFreightCustomsInstance,
  freightCustomsTemplate,
} from '../apps/freightCustoms';

describe('App 2: FreightGate Cold-Chain Customs Release', () => {
  it('defines 5 customs states, 4 maritime roles, and 5 transitions', () => {
    expect(freightCustomsTemplate.states).toHaveLength(5);
    expect(freightCustomsTemplate.roles).toHaveLength(4);
    expect(freightCustomsTemplate.transitions).toHaveLength(5);
    expect(freightCustomsTemplate.initialState).toBe('MANIFEST_FILED');
    expect(freightCustomsTemplate.terminalStates).toEqual(['RELEASED_TO_DRAYAGE']);
  });

  it('blocks MSCU-482910-4 verify_cold_chain due to -16.4 C and 22 min excursion', async () => {
    const inst = await createFreightCustomsInstance(FREIGHT_CASE_SEEDS[0]);
    const evalRes = evaluateGateConstraints(freightCustomsTemplate, inst, 'verify_cold_chain');
    expect(evalRes.allowed).toBe(false);
    expect(evalRes.blockingReasons).toHaveLength(3); // temp, excursion, and quorum=1

    const blocked = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'verify_cold_chain',
      actorId: 'ops.t.nguyen',
      role: 'CARRIER_OPS',
      signatureNote: 'Attempt release with warm core probe',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.instance.currentState).toBe('MANIFEST_FILED');
  });

  it('clears verify_cold_chain once probe <= -18.0 C and excursion <= 15 min', async () => {
    const inst = await createFreightCustomsInstance(FREIGHT_CASE_SEEDS[0]);
    const outcome = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'verify_cold_chain',
      actorId: 'ops.t.nguyen',
      role: 'CARRIER_OPS',
      signatureNote: 'Reefer stabilized at -20.1 C',
      payloadPatch: { coreProbeTempC: -20.1, maxExcursionMinutes: 6 },
    });
    expect(outcome.ok).toBe(true);
    expect(outcome.instance.currentState).toBe('COLD_CHAIN_AUDIT');
  });

  it('blocks clear_phyto_and_seal when tamper seal is broken or single-role quorum', async () => {
    const inst = await createFreightCustomsInstance(FREIGHT_CASE_SEEDS[0]);
    const t1 = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'verify_cold_chain',
      actorId: 'ops.t.nguyen',
      role: 'CARRIER_OPS',
      signatureNote: 'Cold chain verified',
      payloadPatch: { coreProbeTempC: -20.1, maxExcursionMinutes: 6 },
    });
    const blocked = await applySignedTransition(freightCustomsTemplate, t1.instance, {
      transitionId: 'clear_phyto_and_seal',
      actorId: 'phy.l.morales',
      role: 'PHYTO_INSPECTOR',
      signatureNote: 'Seal damaged',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.evaluation.blockingReasons.some((r) => r.includes('seal'))).toBe(true);
  });

  it('completes full MAEU-910442-8 customs release to RELEASED_TO_DRAYAGE', async () => {
    let inst = await createFreightCustomsInstance(FREIGHT_CASE_SEEDS[1]);
    const t1 = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'verify_cold_chain',
      actorId: 'ops.t.nguyen',
      role: 'CARRIER_OPS',
      signatureNote: 'Continuous -20.6 C telemetry verified',
    });
    expect(t1.ok).toBe(true);
    inst = t1.instance;

    const co1 = await recordApproval(freightCustomsTemplate, inst, {
      transitionId: 'clear_phyto_and_seal',
      actorId: 'phy.l.morales',
      role: 'PHYTO_INSPECTOR',
      note: 'ePhyto XML and bolt seal ISO-BOLT-773019 verified',
    });
    expect(co1.ok).toBe(true);
    inst = co1.instance;

    const t2 = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'clear_phyto_and_seal',
      actorId: 'brk.e.hartman',
      role: 'BROKER_AGENT',
      signatureNote: 'Broker countersigned entry packet',
    });
    expect(t2.ok).toBe(true);
    expect(t2.instance.currentState).toBe('CUSTOMS_EXAM');
    inst = t2.instance;

    const co2 = await recordApproval(freightCustomsTemplate, inst, {
      transitionId: 'authorize_port_release',
      actorId: 'brk.e.hartman',
      role: 'BROKER_AGENT',
      note: 'Surety bond cleared',
    });
    expect(co2.ok).toBe(true);
    inst = co2.instance;

    const t3 = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'authorize_port_release',
      actorId: 'cbp.j.wallace',
      role: 'CUSTOMS_OFFICER',
      signatureNote: 'Port gate-out authorized',
    });
    expect(t3.ok).toBe(true);
    expect(t3.instance.currentState).toBe('RELEASED_TO_DRAYAGE');

    const ver = await verifyAuditChain(t3.instance.auditChain);
    expect(ver.valid).toBe(true);
    expect(ver.checkedCount).toBe(6);

    const bundle = await exportAuditBundle(freightCustomsTemplate, t3.instance);
    expect(bundle.chainVerification.valid).toBe(true);
    expect(bundle.templateMeta.templateId).toBe('freight-gate-cold-chain-customs');
  });

  it('supports BOND_HOLD and customs officer release back to COLD_CHAIN_AUDIT', async () => {
    const base = await createFreightCustomsInstance(FREIGHT_CASE_SEEDS[0]);
    const t1 = await applySignedTransition(freightCustomsTemplate, base, {
      transitionId: 'verify_cold_chain',
      actorId: 'ops.t.nguyen',
      role: 'CARRIER_OPS',
      signatureNote: 'Cold chain ok',
      payloadPatch: { coreProbeTempC: -19.5, maxExcursionMinutes: 5 },
    });
    const hold = await applySignedTransition(freightCustomsTemplate, t1.instance, {
      transitionId: 'trigger_bond_hold',
      actorId: 'cbp.j.wallace',
      role: 'CUSTOMS_OFFICER',
      signatureNote: 'Unpaid surety bond',
    });
    expect(hold.ok).toBe(true);
    expect(hold.instance.currentState).toBe('BOND_HOLD');

    // Cannot lift hold while customsBondCleared === false
    const stillBlocked = await applySignedTransition(freightCustomsTemplate, hold.instance, {
      transitionId: 'lift_bond_hold',
      actorId: 'cbp.j.wallace',
      role: 'CUSTOMS_OFFICER',
      signatureNote: 'Attempt lift without bond',
    });
    expect(stillBlocked.ok).toBe(false);

    const lifted = await applySignedTransition(freightCustomsTemplate, hold.instance, {
      transitionId: 'lift_bond_hold',
      actorId: 'cbp.j.wallace',
      role: 'CUSTOMS_OFFICER',
      signatureNote: 'Surety bond settled',
      payloadPatch: { customsBondCleared: true },
    });
    expect(lifted.ok).toBe(true);
    expect(lifted.instance.currentState).toBe('COLD_CHAIN_AUDIT');
  });

  it('detects tampering on FreightGate audit ledger', async () => {
    const inst = await createFreightCustomsInstance(FREIGHT_CASE_SEEDS[1]);
    const t1 = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'verify_cold_chain',
      actorId: 'ops.t.nguyen',
      role: 'CARRIER_OPS',
      signatureNote: 'Verified -20.6 C',
    });
    const tampered = t1.instance.auditChain.map((e, i) =>
      i === 1 ? { ...e, note: 'Tampered -10.0 C' } : e,
    );
    const ver = await verifyAuditChain(tampered);
    expect(ver.valid).toBe(false);
    expect(ver.brokenAtIndex).toBe(1);
  });

  it('proves 100% core reuse across ClinicShift ICU and FreightGate Customs via diffTemplateUsage', () => {
    const diff = diffTemplateUsage(clinicShiftTemplate, freightCustomsTemplate);
    expect(diff.duplicatedCoreLoc).toBe(0);
    expect(diff.coreReuseRatio).toBe(1);
    expect(diff.left.stateCount).toBe(5);
    expect(diff.right.stateCount).toBe(5);
    expect(diff.left.constraintCount).toBe(14);
    expect(diff.right.constraintCount).toBe(13);
    expect(diff.stateDelta).toBe(0);
    expect(diff.transitionDelta).toBe(0);
    expect(diff.constraintDelta).toBe(1);
    expect(diff.sharedConstraintKinds).toEqual(['boolean_true', 'non_empty', 'numeric_max']);
  });

  it('blocks verify_cold_chain when hsCommodityCode is empty', async () => {
    const inst = await createFreightCustomsInstance(FREIGHT_CASE_SEEDS[1]);
    const blocked = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'verify_cold_chain',
      actorId: 'ops.t.nguyen',
      role: 'CARRIER_OPS',
      signatureNote: 'missing HS code',
      payloadPatch: { hsCommodityCode: '' },
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.evaluation.blockingReasons.some((r) => r.includes('HS'))).toBe(true);
  });

  it('rejects CARRIER_OPS attempting final authorize_port_release', async () => {
    let inst = await createFreightCustomsInstance(FREIGHT_CASE_SEEDS[1]);
    inst = (
      await applySignedTransition(freightCustomsTemplate, inst, {
        transitionId: 'verify_cold_chain',
        actorId: 'ops.t.nguyen',
        role: 'CARRIER_OPS',
        signatureNote: 'cold chain ok',
      })
    ).instance;
    inst = (
      await recordApproval(freightCustomsTemplate, inst, {
        transitionId: 'clear_phyto_and_seal',
        actorId: 'phy.l.morales',
        role: 'PHYTO_INSPECTOR',
        note: 'phyto ok',
      })
    ).instance;
    inst = (
      await applySignedTransition(freightCustomsTemplate, inst, {
        transitionId: 'clear_phyto_and_seal',
        actorId: 'brk.e.hartman',
        role: 'BROKER_AGENT',
        signatureNote: 'seal ok',
      })
    ).instance;

    const unauthorized = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'authorize_port_release',
      actorId: 'ops.t.nguyen',
      role: 'CARRIER_OPS',
      signatureNote: 'carrier cannot self-release',
    });
    expect(unauthorized.ok).toBe(false);
    expect(unauthorized.error).toContain('CARRIER_OPS');
  });

  it('blocks authorize_port_release if reefer temp drifts to -15.0 C at port gate', async () => {
    let inst = await createFreightCustomsInstance(FREIGHT_CASE_SEEDS[1]);
    inst = (
      await applySignedTransition(freightCustomsTemplate, inst, {
        transitionId: 'verify_cold_chain',
        actorId: 'ops.t.nguyen',
        role: 'CARRIER_OPS',
        signatureNote: 'cold chain ok',
      })
    ).instance;
    inst = (
      await recordApproval(freightCustomsTemplate, inst, {
        transitionId: 'clear_phyto_and_seal',
        actorId: 'phy.l.morales',
        role: 'PHYTO_INSPECTOR',
        note: 'phyto ok',
      })
    ).instance;
    inst = (
      await applySignedTransition(freightCustomsTemplate, inst, {
        transitionId: 'clear_phyto_and_seal',
        actorId: 'brk.e.hartman',
        role: 'BROKER_AGENT',
        signatureNote: 'seal ok',
      })
    ).instance;
    inst = (
      await recordApproval(freightCustomsTemplate, inst, {
        transitionId: 'authorize_port_release',
        actorId: 'brk.e.hartman',
        role: 'BROKER_AGENT',
        note: 'broker ok',
      })
    ).instance;

    const drifted = await applySignedTransition(freightCustomsTemplate, inst, {
      transitionId: 'authorize_port_release',
      actorId: 'cbp.j.wallace',
      role: 'CUSTOMS_OFFICER',
      signatureNote: 'warm probe at gate',
      payloadPatch: { coreProbeTempC: -15.0 },
    });
    expect(drifted.ok).toBe(false);
    expect(drifted.instance.currentState).toBe('CUSTOMS_EXAM');
  });
});
