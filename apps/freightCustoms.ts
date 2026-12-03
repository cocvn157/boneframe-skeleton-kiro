import {
  createWorkflowInstance,
  defineWorkflowTemplate,
  type WorkflowInstance,
  type WorkflowTemplate,
} from '../shared/boneframeCore';

export type FreightCustomsState =
  | 'MANIFEST_FILED'
  | 'COLD_CHAIN_AUDIT'
  | 'CUSTOMS_EXAM'
  | 'BOND_HOLD'
  | 'RELEASED_TO_DRAYAGE';

export type FreightCustomsRole =
  | 'CARRIER_OPS'
  | 'BROKER_AGENT'
  | 'PHYTO_INSPECTOR'
  | 'CUSTOMS_OFFICER';

export interface FreightCustomsPayload extends Record<string, unknown> {
  containerId: string;
  vesselVoyage: string;
  portOfEntry: string;
  coreProbeTempC: number;
  maxExcursionMinutes: number;
  phytoCertVerified: boolean;
  customsBondCleared: boolean;
  tamperSealIntact: boolean;
  sealNumber: string;
  hsCommodityCode: string;
}

export const freightCustomsTemplate: WorkflowTemplate<
  FreightCustomsState,
  FreightCustomsRole,
  FreightCustomsPayload
> = defineWorkflowTemplate<FreightCustomsState, FreightCustomsRole, FreightCustomsPayload>({
  templateId: 'freight-gate-cold-chain-customs',
  version: '1.4.0',
  name: 'FreightGate Cold-Chain Customs Release',
  summary:
    'Maritime reefer container customs release gate enforcing continuous -20°C thermal excursion bounds, phytosanitary ePhyto verification, customs surety bond clearance, and ISO 17712 tamper seal validation.',
  initialState: 'MANIFEST_FILED',
  terminalStates: ['RELEASED_TO_DRAYAGE'],
  states: [
    {
      id: 'MANIFEST_FILED',
      label: 'Manifest Filed',
      description: 'Reefer telemetry log and bill of lading ingested at port arrival.',
      kind: 'initial',
    },
    {
      id: 'COLD_CHAIN_AUDIT',
      label: 'Cold-Chain Audit',
      description: 'Thermal envelope verified; awaiting ePhyto inspection and seal validation.',
      kind: 'intermediate',
    },
    {
      id: 'CUSTOMS_EXAM',
      label: 'Customs Exam',
      description: 'Phytosanitary and bolt seal cleared; awaiting customs bond release quorum.',
      kind: 'intermediate',
    },
    {
      id: 'BOND_HOLD',
      label: 'Bond Hold',
      description: 'Container held pending surety bond settlement or thermal inspection.',
      kind: 'hold',
    },
    {
      id: 'RELEASED_TO_DRAYAGE',
      label: 'Released to Drayage',
      description: 'Port terminal gate-out unlocked with verifiable SHA-256 customs chain.',
      kind: 'terminal',
    },
  ],
  roles: [
    {
      id: 'CARRIER_OPS',
      label: 'Carrier Ops',
      description: 'Ocean carrier cold-chain telemetry operations.',
    },
    {
      id: 'BROKER_AGENT',
      label: 'Customs Broker',
      description: 'Licensed customs broker filing entry and bond clearance.',
    },
    {
      id: 'PHYTO_INSPECTOR',
      label: 'Phyto Inspector',
      description: 'Port agricultural & phytosanitary inspection authority.',
    },
    {
      id: 'CUSTOMS_OFFICER',
      label: 'Customs Officer',
      description: 'Port customs authority issuing final drayage release.',
    },
  ],
  transitions: [
    {
      id: 'verify_cold_chain',
      label: 'Verify -20°C Cold-Chain Telemetry',
      from: 'MANIFEST_FILED',
      to: 'COLD_CHAIN_AUDIT',
      requiredRoles: ['CARRIER_OPS', 'BROKER_AGENT'],
      quorum: 1,
      constraints: [
        {
          id: 'core_probe_temp_limit',
          label: 'Core probe temp <= -18.0 °C (-20 °C setpoint)',
          kind: 'numeric_max',
          field: 'coreProbeTempC',
          max: -18.0,
          unit: '°C',
          failureMessage: 'Core reefer probe exceeds -18.0 °C cold-chain threshold.',
        },
        {
          id: 'excursion_window_limit',
          label: 'Continuous excursion duration <= 15 min',
          kind: 'numeric_max',
          field: 'maxExcursionMinutes',
          max: 15,
          unit: 'min',
          failureMessage: 'Continuous thermal excursion exceeded 15-minute maritime limit.',
        },
        {
          id: 'hs_code_present',
          label: 'HS commodity tariff code filed',
          kind: 'non_empty',
          field: 'hsCommodityCode',
          failureMessage: 'HS commodity tariff code must be filed on manifest.',
        },
      ],
    },
    {
      id: 'clear_phyto_and_seal',
      label: 'Verify ePhyto Cert & ISO Tamper Seal',
      from: 'COLD_CHAIN_AUDIT',
      to: 'CUSTOMS_EXAM',
      requiredRoles: ['PHYTO_INSPECTOR', 'BROKER_AGENT'],
      quorum: 2,
      distinctRolesRequired: 2,
      constraints: [
        {
          id: 'phyto_cert_verified',
          label: 'Phytosanitary ePhyto cert verified',
          kind: 'boolean_true',
          field: 'phytoCertVerified',
          expectedBoolean: true,
          failureMessage: 'Phytosanitary ePhyto certificate is unverified or missing.',
        },
        {
          id: 'tamper_seal_intact',
          label: 'ISO 17712 tamper bolt seal intact',
          kind: 'boolean_true',
          field: 'tamperSealIntact',
          expectedBoolean: true,
          failureMessage: 'ISO 17712 container tamper seal validation failed.',
        },
        {
          id: 'seal_number_logged',
          label: 'Container seal ID recorded',
          kind: 'non_empty',
          field: 'sealNumber',
          failureMessage: 'Container bolt seal serial number must be recorded.',
        },
      ],
    },
    {
      id: 'authorize_port_release',
      label: 'Clear Customs Bond & Release Container',
      from: 'CUSTOMS_EXAM',
      to: 'RELEASED_TO_DRAYAGE',
      requiredRoles: ['CUSTOMS_OFFICER', 'BROKER_AGENT'],
      quorum: 2,
      distinctRolesRequired: 2,
      constraints: [
        {
          id: 'customs_bond_cleared',
          label: 'Customs surety bond & tariff hold cleared',
          kind: 'boolean_true',
          field: 'customsBondCleared',
          expectedBoolean: true,
          failureMessage: 'Customs surety bond hold is still active.',
        },
        {
          id: 'release_temp_bound',
          label: 'Core probe remains <= -18.0 °C',
          kind: 'numeric_max',
          field: 'coreProbeTempC',
          max: -18.0,
          unit: '°C',
          failureMessage: 'Reefer temperature drifted above -18.0 °C prior to gate release.',
        },
        {
          id: 'release_phyto_check',
          label: 'ePhyto clearance active',
          kind: 'boolean_true',
          field: 'phytoCertVerified',
          expectedBoolean: true,
          failureMessage: 'Phytosanitary clearance must remain active.',
        },
        {
          id: 'release_seal_check',
          label: 'Tamper seal intact at port gate',
          kind: 'boolean_true',
          field: 'tamperSealIntact',
          expectedBoolean: true,
          failureMessage: 'Tamper seal must remain unbroken for port gate release.',
        },
      ],
    },
    {
      id: 'trigger_bond_hold',
      label: 'Place Container on Customs Bond Hold',
      from: 'COLD_CHAIN_AUDIT',
      to: 'BOND_HOLD',
      requiredRoles: ['CUSTOMS_OFFICER', 'PHYTO_INSPECTOR'],
      quorum: 1,
      constraints: [
        {
          id: 'hold_seal_logged',
          label: 'Seal serial documented for hold',
          kind: 'non_empty',
          field: 'sealNumber',
          failureMessage: 'Record container seal number before placing bond hold.',
        },
      ],
    },
    {
      id: 'lift_bond_hold',
      label: 'Lift Bond Hold & Return to Audit',
      from: 'BOND_HOLD',
      to: 'COLD_CHAIN_AUDIT',
      requiredRoles: ['CUSTOMS_OFFICER'],
      quorum: 1,
      constraints: [
        {
          id: 'hold_bond_settled',
          label: 'Surety bond hold cleared',
          kind: 'boolean_true',
          field: 'customsBondCleared',
          expectedBoolean: true,
          failureMessage: 'Customs surety bond must be cleared before lifting hold.',
        },
        {
          id: 'hold_temp_restored',
          label: 'Core probe temp <= -18.0 °C',
          kind: 'numeric_max',
          field: 'coreProbeTempC',
          max: -18.0,
          unit: '°C',
          failureMessage: 'Reefer must stabilize <= -18.0 °C before lifting hold.',
        },
      ],
    },
  ],
});

export interface FreightCaseSeed {
  id: string;
  label: string;
  actorDefault: { actorId: string; role: FreightCustomsRole };
  payload: FreightCustomsPayload;
}

export const FREIGHT_CASE_SEEDS: readonly FreightCaseSeed[] = [
  {
    id: 'MSCU-482910-4',
    label: 'MSCU-482910-4 · Frozen Yellowfin (-20°C Reefer)',
    actorDefault: { actorId: 'ops.t.nguyen', role: 'CARRIER_OPS' },
    payload: {
      containerId: 'MSCU-482910-4',
      vesselVoyage: 'MV PACIFIC MERIDIAN / V.241E',
      portOfEntry: 'USLAX · Pier 300',
      coreProbeTempC: -16.4,
      maxExcursionMinutes: 22,
      phytoCertVerified: true,
      customsBondCleared: false,
      tamperSealIntact: false,
      sealNumber: 'ISO-BOLT-994128',
      hsCommodityCode: '0303.42.00',
    },
  },
  {
    id: 'MAEU-910442-8',
    label: 'MAEU-910442-8 · Biologic Cryo-Plasma (-20°C Reefer)',
    actorDefault: { actorId: 'brk.e.hartman', role: 'BROKER_AGENT' },
    payload: {
      containerId: 'MAEU-910442-8',
      vesselVoyage: 'MV NORDIC FJORD / V.109W',
      portOfEntry: 'NLRTM · Maasvlakte II',
      coreProbeTempC: -20.6,
      maxExcursionMinutes: 4,
      phytoCertVerified: true,
      customsBondCleared: true,
      tamperSealIntact: true,
      sealNumber: 'ISO-BOLT-773019',
      hsCommodityCode: '3002.12.00',
    },
  },
];

export interface FreightFieldDescriptor {
  key: keyof FreightCustomsPayload & string;
  label: string;
  kind: 'boolean' | 'number' | 'text';
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  help: string;
}

export const FREIGHT_FIELD_DESCRIPTORS: readonly FreightFieldDescriptor[] = [
  {
    key: 'phytoCertVerified',
    label: 'Phytosanitary ePhyto cert verified',
    kind: 'boolean',
    help: 'Origin health & phytosanitary ePhyto XML verified against HS code.',
  },
  {
    key: 'customsBondCleared',
    label: 'Customs surety bond cleared',
    kind: 'boolean',
    help: 'Continuous customs bond active with zero unpaid duty holds.',
  },
  {
    key: 'tamperSealIntact',
    label: 'ISO 17712 tamper seal intact',
    kind: 'boolean',
    help: 'High-security bolt seal matches manifest serial with no breach.',
  },
  {
    key: 'coreProbeTempC',
    label: 'Core probe temperature',
    kind: 'number',
    unit: '°C',
    min: -30,
    max: 10,
    step: 0.2,
    help: 'Continuous -20 °C cold chain requires core probe <= -18.0 °C.',
  },
  {
    key: 'maxExcursionMinutes',
    label: 'Max excursion window',
    kind: 'number',
    unit: 'min',
    min: 0,
    max: 120,
    step: 1,
    help: 'Maximum continuous excursion above -18.0 °C is <= 15 min.',
  },
];

export async function createFreightCustomsInstance(
  seed: FreightCaseSeed = FREIGHT_CASE_SEEDS[0],
  createdAt?: string,
): Promise<WorkflowInstance<FreightCustomsState, FreightCustomsRole, FreightCustomsPayload>> {
  return createWorkflowInstance(freightCustomsTemplate, {
    instanceId: seed.id,
    title: seed.label,
    payload: seed.payload,
    createdAt,
    actorId: seed.actorDefault.actorId,
  });
}
