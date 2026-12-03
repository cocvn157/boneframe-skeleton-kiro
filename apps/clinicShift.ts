import {
  createWorkflowInstance,
  defineWorkflowTemplate,
  type WorkflowInstance,
  type WorkflowTemplate,
} from '../shared/boneframeCore';

export type ClinicShiftState =
  | 'SHIFT_DRAFT'
  | 'CLINICAL_REVIEW'
  | 'MED_RECONCILE'
  | 'ESCALATION_HOLD'
  | 'HANDOVER_ACCEPTED';

export type ClinicShiftRole =
  | 'OUTGOING_RN'
  | 'INCOMING_RN'
  | 'CHARGE_RN'
  | 'ATTENDING_MD';

export interface ClinicShiftPayload extends Record<string, unknown> {
  bedCode: string;
  patientCode: string;
  shiftWindow: string;
  acuityScoreNews2: number;
  vitalsVerified: boolean;
  criticalLabAcknowledged: boolean;
  controlledMedDualCount: boolean;
  infusionPumpDeltaPct: number;
  allergyBannerConfirmed: boolean;
  handoffSummary: string;
}

export const clinicShiftTemplate: WorkflowTemplate<
  ClinicShiftState,
  ClinicShiftRole,
  ClinicShiftPayload
> = defineWorkflowTemplate<ClinicShiftState, ClinicShiftRole, ClinicShiftPayload>({
  templateId: 'clinic-shift-icu-handover',
  version: '2.1.0',
  name: 'ClinicShift ICU Handover Gate',
  summary:
    'Hospital ICU nurse-to-nurse shift transfer protocol enforcing patient acuity checks, critical lab acknowledgement, controlled-medication dual counts, and attending sign-off quorum.',
  initialState: 'SHIFT_DRAFT',
  terminalStates: ['HANDOVER_ACCEPTED'],
  states: [
    {
      id: 'SHIFT_DRAFT',
      label: 'Shift Draft',
      description: 'Outgoing RN compiles SBAR summary and baseline patient acuity.',
      kind: 'initial',
    },
    {
      id: 'CLINICAL_REVIEW',
      label: 'Clinical Review',
      description: 'Acuity baseline verified; pending critical lab & controlled-med dual count.',
      kind: 'intermediate',
    },
    {
      id: 'MED_RECONCILE',
      label: 'Med Reconcile',
      description: 'Dual medication count cleared; awaiting incoming RN & attending sign-off quorum.',
      kind: 'intermediate',
    },
    {
      id: 'ESCALATION_HOLD',
      label: 'Escalation Hold',
      description: 'Transfer paused due to unstable acuity or unacknowledged critical labs.',
      kind: 'hold',
    },
    {
      id: 'HANDOVER_ACCEPTED',
      label: 'Handover Accepted',
      description: 'Bed custody transferred with immutable dual-witness SHA-256 sign-off.',
      kind: 'terminal',
    },
  ],
  roles: [
    {
      id: 'OUTGOING_RN',
      label: 'Outgoing RN',
      description: 'Primary ICU bedside nurse concluding shift.',
    },
    {
      id: 'INCOMING_RN',
      label: 'Incoming RN',
      description: 'Receiving ICU bedside nurse assuming patient custody.',
    },
    {
      id: 'CHARGE_RN',
      label: 'Charge RN',
      description: 'ICU unit charge nurse supervising acuity & staffing.',
    },
    {
      id: 'ATTENDING_MD',
      label: 'Attending MD',
      description: 'Board-certified intensivist signing off high-acuity transfers.',
    },
  ],
  transitions: [
    {
      id: 'submit_clinical_review',
      label: 'Submit for Clinical Review',
      from: 'SHIFT_DRAFT',
      to: 'CLINICAL_REVIEW',
      requiredRoles: ['OUTGOING_RN', 'CHARGE_RN'],
      quorum: 1,
      constraints: [
        {
          id: 'acuity_vitals_verified',
          label: 'Patient acuity & vitals baseline check',
          kind: 'boolean_true',
          field: 'vitalsVerified',
          expectedBoolean: true,
          failureMessage: 'Patient acuity and hemodynamic vitals must be verified before handover.',
        },
        {
          id: 'news2_acuity_threshold',
          label: 'NEWS2 acuity ceiling (<= 14)',
          kind: 'numeric_max',
          field: 'acuityScoreNews2',
          max: 14,
          unit: 'pts',
          failureMessage: 'NEWS2 acuity score exceeds 14 pts; stabilize or escalate to Attending MD.',
        },
        {
          id: 'allergy_banner_confirmed',
          label: 'Allergy & isolation banner confirmed',
          kind: 'boolean_true',
          field: 'allergyBannerConfirmed',
          expectedBoolean: true,
          failureMessage: 'Allergy and isolation precaution banner must be confirmed.',
        },
        {
          id: 'sbar_summary_present',
          label: 'SBAR handover summary documented',
          kind: 'non_empty',
          field: 'handoffSummary',
          failureMessage: 'SBAR clinical handover summary cannot be empty.',
        },
      ],
    },
    {
      id: 'verify_med_and_labs',
      label: 'Verify Labs & Controlled-Med Dual Count',
      from: 'CLINICAL_REVIEW',
      to: 'MED_RECONCILE',
      requiredRoles: ['OUTGOING_RN', 'INCOMING_RN'],
      quorum: 2,
      distinctRolesRequired: 2,
      constraints: [
        {
          id: 'critical_lab_ack',
          label: 'Critical lab alert acknowledgement',
          kind: 'boolean_true',
          field: 'criticalLabAcknowledged',
          expectedBoolean: true,
          failureMessage: 'Critical lab values (K+/lactate/ABG) must be acknowledged.',
        },
        {
          id: 'controlled_med_dual_count',
          label: 'Controlled-medication dual witness count',
          kind: 'boolean_true',
          field: 'controlledMedDualCount',
          expectedBoolean: true,
          failureMessage: 'Controlled-medication dual witness count is incomplete.',
        },
        {
          id: 'infusion_pump_delta',
          label: 'Infusion pump rate delta (<= 0.5%)',
          kind: 'numeric_max',
          field: 'infusionPumpDeltaPct',
          max: 0.5,
          unit: '%',
          failureMessage: 'Infusion pump rate variance exceeds 0.5% tolerance.',
        },
      ],
    },
    {
      id: 'complete_handover',
      label: 'Execute Attending Sign-Off & Transfer Custody',
      from: 'MED_RECONCILE',
      to: 'HANDOVER_ACCEPTED',
      requiredRoles: ['INCOMING_RN', 'ATTENDING_MD', 'CHARGE_RN'],
      quorum: 2,
      distinctRolesRequired: 2,
      constraints: [
        {
          id: 'final_vitals_check',
          label: 'Patient acuity check still active',
          kind: 'boolean_true',
          field: 'vitalsVerified',
          expectedBoolean: true,
          failureMessage: 'Vitals check must remain verified for final transfer.',
        },
        {
          id: 'final_lab_ack',
          label: 'Critical labs acknowledged',
          kind: 'boolean_true',
          field: 'criticalLabAcknowledged',
          expectedBoolean: true,
          failureMessage: 'Critical labs must remain acknowledged for final transfer.',
        },
        {
          id: 'final_med_dual_count',
          label: 'Controlled-medication dual count verified',
          kind: 'boolean_true',
          field: 'controlledMedDualCount',
          expectedBoolean: true,
          failureMessage: 'Controlled-medication dual count must be verified.',
        },
        {
          id: 'final_acuity_ceiling',
          label: 'NEWS2 acuity ceiling (<= 14)',
          kind: 'numeric_max',
          field: 'acuityScoreNews2',
          max: 14,
          unit: 'pts',
          failureMessage: 'Acuity exceeded 14 pts prior to custody sign-off.',
        },
      ],
    },
    {
      id: 'place_escalation_hold',
      label: 'Place on Clinical Escalation Hold',
      from: 'CLINICAL_REVIEW',
      to: 'ESCALATION_HOLD',
      requiredRoles: ['INCOMING_RN', 'CHARGE_RN', 'ATTENDING_MD'],
      quorum: 1,
      constraints: [
        {
          id: 'escalation_sbar_note',
          label: 'Escalation SBAR reason documented',
          kind: 'non_empty',
          field: 'handoffSummary',
          failureMessage: 'Document reason in SBAR summary before placing escalation hold.',
        },
      ],
    },
    {
      id: 'resolve_escalation',
      label: 'Clear Escalation Hold & Resume Review',
      from: 'ESCALATION_HOLD',
      to: 'CLINICAL_REVIEW',
      requiredRoles: ['ATTENDING_MD', 'CHARGE_RN'],
      quorum: 1,
      constraints: [
        {
          id: 'resolved_vitals',
          label: 'Post-intervention acuity verified',
          kind: 'boolean_true',
          field: 'vitalsVerified',
          expectedBoolean: true,
          failureMessage: 'Post-intervention vitals must be verified to lift hold.',
        },
        {
          id: 'resolved_labs',
          label: 'Critical labs acknowledged',
          kind: 'boolean_true',
          field: 'criticalLabAcknowledged',
          expectedBoolean: true,
          failureMessage: 'Critical labs must be acknowledged before resuming handover.',
        },
      ],
    },
  ],
});

export interface ClinicCaseSeed {
  id: string;
  label: string;
  actorDefault: { actorId: string; role: ClinicShiftRole };
  payload: ClinicShiftPayload;
}

export const CLINIC_CASE_SEEDS: readonly ClinicCaseSeed[] = [
  {
    id: 'ICU-BED-04',
    label: 'MICU-B04 · Post-Op Craniotomy (PT-88412)',
    actorDefault: { actorId: 'rn.k.chen', role: 'OUTGOING_RN' },
    payload: {
      bedCode: 'MICU-B04',
      patientCode: 'PT-88412',
      shiftWindow: '07:00 → 19:00 Day Shift',
      acuityScoreNews2: 7,
      vitalsVerified: true,
      criticalLabAcknowledged: false,
      controlledMedDualCount: false,
      infusionPumpDeltaPct: 0.2,
      allergyBannerConfirmed: true,
      handoffSummary:
        'MAP 74 mmHg on norepinephrine 4 mcg/min; 06:15 K+ 5.4 mmol/L alert pending incoming RN acknowledgement; fentanyl 50 mcg/hr pump cartridge at 28 mL.',
    },
  },
  {
    id: 'ICU-BED-11',
    label: 'CICU-B11 · Septic Shock Wean (PT-41907)',
    actorDefault: { actorId: 'rn.m.alvarez', role: 'OUTGOING_RN' },
    payload: {
      bedCode: 'CICU-B11',
      patientCode: 'PT-41907',
      shiftWindow: '19:00 → 07:00 Night Shift',
      acuityScoreNews2: 11,
      vitalsVerified: true,
      criticalLabAcknowledged: true,
      controlledMedDualCount: true,
      infusionPumpDeltaPct: 0.1,
      allergyBannerConfirmed: true,
      handoffSummary:
        'Lactate cleared 3.8 → 1.9 mmol/L; propofol 20 mcg/kg/min dual-counted with charge RN; ready for receiving RN and attending MD quorum sign-off.',
    },
  },
];

export interface ClinicFieldDescriptor {
  key: keyof ClinicShiftPayload & string;
  label: string;
  kind: 'boolean' | 'number' | 'text';
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  help: string;
}

export const CLINIC_FIELD_DESCRIPTORS: readonly ClinicFieldDescriptor[] = [
  {
    key: 'vitalsVerified',
    label: 'Patient acuity & vitals verified',
    kind: 'boolean',
    help: 'Bedside hemodynamic trend and airway check signed by outgoing RN.',
  },
  {
    key: 'allergyBannerConfirmed',
    label: 'Allergy & isolation banner confirmed',
    kind: 'boolean',
    help: 'EMAR allergy banner and contact precaution status confirmed.',
  },
  {
    key: 'criticalLabAcknowledged',
    label: 'Critical lab acknowledgement',
    kind: 'boolean',
    help: 'Panic lab result (K+, lactate, ABG) acknowledged by receiving clinician.',
  },
  {
    key: 'controlledMedDualCount',
    label: 'Controlled-medication dual count',
    kind: 'boolean',
    help: 'Two-nurse opioid/sedative syringe count and waste log reconciled.',
  },
  {
    key: 'acuityScoreNews2',
    label: 'NEWS2 acuity score',
    kind: 'number',
    unit: 'pts',
    min: 0,
    max: 20,
    step: 1,
    help: 'Standard ICU handover ceiling is <= 14 pts.',
  },
  {
    key: 'infusionPumpDeltaPct',
    label: 'Infusion pump variance',
    kind: 'number',
    unit: '%',
    min: 0,
    max: 5,
    step: 0.1,
    help: 'Maximum tolerated variance between ordered and pump rate is <= 0.5%.',
  },
];

export async function createClinicShiftInstance(
  seed: ClinicCaseSeed = CLINIC_CASE_SEEDS[0],
  createdAt?: string,
): Promise<WorkflowInstance<ClinicShiftState, ClinicShiftRole, ClinicShiftPayload>> {
  return createWorkflowInstance(clinicShiftTemplate, {
    instanceId: seed.id,
    title: seed.label,
    payload: seed.payload,
    createdAt,
    actorId: seed.actorDefault.actorId,
  });
}
