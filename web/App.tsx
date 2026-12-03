import { useState } from 'react';
import { Activity, Container, FileCode2, GitCompare } from 'lucide-react';
import {
  CLINIC_CASE_SEEDS,
  CLINIC_FIELD_DESCRIPTORS,
  clinicShiftTemplate,
  type ClinicShiftPayload,
  type ClinicShiftRole,
} from '@apps/clinicShift';
import {
  FREIGHT_CASE_SEEDS,
  FREIGHT_FIELD_DESCRIPTORS,
  freightCustomsTemplate,
  type FreightCustomsPayload,
  type FreightCustomsRole,
} from '@apps/freightCustoms';
import { GateStudioView } from './GateStudioView';
import { ReuseProofView } from './ReuseProofView';
import { SpecView, type StudioTab } from './SpecView';

const CLINIC_DEFAULT_ACTORS: Record<ClinicShiftRole, string> = {
  OUTGOING_RN: 'rn.k.chen',
  INCOMING_RN: 'rn.d.okafor',
  CHARGE_RN: 'rn.s.patel',
  ATTENDING_MD: 'md.r.sato',
};

const FREIGHT_DEFAULT_ACTORS: Record<FreightCustomsRole, string> = {
  CARRIER_OPS: 'ops.t.nguyen',
  BROKER_AGENT: 'brk.e.hartman',
  PHYTO_INSPECTOR: 'phy.l.morales',
  CUSTOMS_OFFICER: 'cbp.j.wallace',
};

const TABS: readonly {
  id: StudioTab;
  label: string;
  icon: typeof FileCode2;
}[] = [
  { id: 'spec', label: 'Skeleton Contract Spec', icon: FileCode2 },
  { id: 'clinic', label: 'App 1: ClinicShift ICU', icon: Activity },
  { id: 'freight', label: 'App 2: FreightGate Customs', icon: Container },
  { id: 'reuse', label: 'Side-by-Side Core Reuse Proof', icon: GitCompare },
];

export function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('spec');

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Quiet Architectural Top Navigation */}
      <header className="sticky top-0 z-20 border-b border-[var(--hairline)] bg-[var(--bg-card)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <svg
                width="24"
                height="24"
                viewBox="0 0 32 32"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect width="32" height="32" rx="6" fill="#18181B" />
                <rect
                  x="3.5"
                  y="3.5"
                  width="25"
                  height="25"
                  rx="4"
                  fill="none"
                  stroke="#4F46E5"
                  strokeWidth="1.5"
                />
                <path
                  d="M9 11h14M9 16h10M9 21h14"
                  stroke="#F7F7F5"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="23" cy="16" r="2.5" fill="#059669" />
              </svg>
              <div>
                <div className="text-sm font-semibold tracking-tight text-[var(--ink-primary)]">
                  BoneFrame Starter
                </div>
                <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                  Skeleton Crew · 1 Core → 2 Live Apps
                </div>
              </div>
            </div>
          </div>

          <nav
            aria-label="Workspace mode switcher"
            className="flex flex-wrap items-center gap-1.5"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`blueprint-transition inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium ${
                    active
                      ? 'border-[var(--accent-indigo)] bg-[#EEF2FF] text-[var(--accent-indigo-ink)]'
                      : 'border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-well)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {activeTab === 'spec' && <SpecView onNavigate={setActiveTab} />}

        {activeTab === 'clinic' && (
          <GateStudioView
            appBadge="App 1 · Healthcare"
            template={clinicShiftTemplate}
            seeds={CLINIC_CASE_SEEDS}
            fieldDescriptors={CLINIC_FIELD_DESCRIPTORS}
            defaultActorByRole={CLINIC_DEFAULT_ACTORS}
            summaryFieldKey="handoffSummary"
            summaryFieldLabel="Clinical SBAR handover summary"
            metaChips={(p: ClinicShiftPayload) => [
              { label: 'Bed', value: p.bedCode },
              { label: 'Patient', value: p.patientCode },
              { label: 'Shift', value: p.shiftWindow },
              { label: 'NEWS2', value: `${p.acuityScoreNews2} pts` },
            ]}
          />
        )}

        {activeTab === 'freight' && (
          <GateStudioView
            appBadge="App 2 · Maritime Logistics"
            template={freightCustomsTemplate}
            seeds={FREIGHT_CASE_SEEDS}
            fieldDescriptors={FREIGHT_FIELD_DESCRIPTORS}
            defaultActorByRole={FREIGHT_DEFAULT_ACTORS}
            summaryFieldKey="sealNumber"
            summaryFieldLabel="ISO 17712 bolt seal serial"
            metaChips={(p: FreightCustomsPayload) => [
              { label: 'Container', value: p.containerId },
              { label: 'Vessel', value: p.vesselVoyage },
              { label: 'Port', value: p.portOfEntry },
              { label: 'HS Code', value: p.hsCommodityCode },
            ]}
          />
        )}

        {activeTab === 'reuse' && <ReuseProofView onNavigate={setActiveTab} />}
      </main>
    </div>
  );
}
