import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  ChevronRight,
  Database,
  FileText,
  Loader2,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type { CohortBriefingResponse, PatientRecord, RiskTier } from '../types/clinical';
import { generateCohortBriefing } from '../lib/aiClient';

interface CohortTriageViewProps {
  patients: PatientRecord[];
  loading: boolean;
  isSignedIn: boolean;
  onSelectPatient: (patientId: string) => void;
  onOpenNewAssessment: () => void;
  onOpenSimulator: (patientId: string) => void;
  onSeedSampleCohort: () => Promise<void>;
  seeding: boolean;
}

const TIER_STYLES: Record<RiskTier, { text: string; bar: string; indicator: string }> = {
  Critical: { text: 'text-red-700', bar: 'bg-red-600', indicator: 'bg-red-600' },
  High: { text: 'text-amber-700', bar: 'bg-amber-500', indicator: 'bg-amber-500' },
  Moderate: { text: 'text-sky-700', bar: 'bg-sky-600', indicator: 'bg-sky-600' },
  Low: { text: 'text-emerald-700', bar: 'bg-emerald-600', indicator: 'bg-emerald-600' },
};

export function CohortTriageView({
  patients,
  loading,
  isSignedIn,
  onSelectPatient,
  onOpenNewAssessment,
  onOpenSimulator,
  onSeedSampleCohort,
  seeding,
}: CohortTriageViewProps) {
  const [tierFilter, setTierFilter] = useState<'All' | RiskTier>('All');
  const [wardFilter, setWardFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [briefing, setBriefing] = useState<CohortBriefingResponse | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  const wards = useMemo(() => {
    const unique = Array.from(new Set(patients.map((p) => p.ward))).sort();
    return ['All', ...unique];
  }, [patients]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patients
      .filter((p) => (tierFilter === 'All' ? true : p.riskTier === tierFilter))
      .filter((p) => (wardFilter === 'All' ? true : p.ward === wardFilter))
      .filter((p) => {
        if (!q) return true;
        return (
          p.fullName.toLowerCase().includes(q) ||
          p.mrn.toLowerCase().includes(q) ||
          p.primaryDiagnosis.toLowerCase().includes(q) ||
          p.ward.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.overallRiskScore - a.overallRiskScore);
  }, [patients, tierFilter, wardFilter, searchQuery]);

  const metrics = useMemo(() => {
    const total = patients.length;
    const criticalCount = patients.filter((p) => p.riskTier === 'Critical').length;
    const highCount = patients.filter((p) => p.riskTier === 'High').length;
    const moderateCount = patients.filter((p) => p.riskTier === 'Moderate').length;
    const lowCount = patients.filter((p) => p.riskTier === 'Low').length;
    const escalated = patients.filter((p) => p.status === 'Escalated').length;
    const avgLead =
      total > 0
        ? Math.round(
            patients.reduce((acc, p) => acc + p.estimatedLeadTimeHours, 0) / total
          )
        : 0;
    return { total, criticalCount, highCount, moderateCount, lowCount, escalated, avgLead };
  }, [patients]);

  const handleGenerateBriefing = async () => {
    if (patients.length === 0) return;
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const res = await generateCohortBriefing(patients);
      setBriefing(res);
    } catch (err) {
      setBriefingError(err instanceof Error ? err.message : 'Unable to generate shift briefing.');
    } finally {
      setBriefingLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-24 animate-pulse" />
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Monitored Cohort</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {metrics.total}
            </span>
            <span className="text-xs text-slate-500">Active inpatients</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">High-Risk Watchlist</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-red-700">
              {metrics.criticalCount + metrics.highCount}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {metrics.criticalCount} Critical · {metrics.highCount} High
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Mean Early Warning Window</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-teal-700">
              {metrics.avgLead}h
            </span>
            <span className="text-xs text-slate-500">Prior to clinical crisis</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Active Escalations</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {metrics.escalated}
            </span>
            <span className="text-xs text-slate-500">Care team alerted</span>
          </div>
        </div>
      </section>

      {/* Empty State when signed in with zero records */}
      {patients.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto">
          <Database className="w-8 h-8 text-teal-700 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-slate-900">
            No Patient Records in Your Clinical Workspace
          </h2>
          <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            Enroll a new patient to run an AI predictive risk evaluation, or load a 6-patient clinical cohort across ICU and Telemetry wards.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenNewAssessment}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Assess New Patient
            </button>
            {isSignedIn && (
              <button
                type="button"
                onClick={onSeedSampleCohort}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {seeding && <Loader2 className="w-4 h-4 animate-spin" />}
                Load Sample Ward Cohort (6 Patients)
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Cohort Risk Distribution + Shift Briefing Trigger */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Cohort Risk Stratification
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real-time triage ordered by composite 24h deterioration and sepsis probability
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleGenerateBriefing}
                  disabled={briefingLoading}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {briefingLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-teal-700" />
                  )}
                  {briefingLoading ? 'Synthesizing Shift Handoff...' : 'Generate Shift Handoff Briefing'}
                </button>
              </div>
            </div>

            {/* Proportional Bar */}
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
              {metrics.criticalCount > 0 && (
                <div
                  className="bg-red-600 h-full"
                  style={{ width: `${(metrics.criticalCount / metrics.total) * 100}%` }}
                  title={`Critical: ${metrics.criticalCount}`}
                />
              )}
              {metrics.highCount > 0 && (
                <div
                  className="bg-amber-500 h-full"
                  style={{ width: `${(metrics.highCount / metrics.total) * 100}%` }}
                  title={`High: ${metrics.highCount}`}
                />
              )}
              {metrics.moderateCount > 0 && (
                <div
                  className="bg-sky-600 h-full"
                  style={{ width: `${(metrics.moderateCount / metrics.total) * 100}%` }}
                  title={`Moderate: ${metrics.moderateCount}`}
                />
              )}
              {metrics.lowCount > 0 && (
                <div
                  className="bg-emerald-600 h-full"
                  style={{ width: `${(metrics.lowCount / metrics.total) * 100}%` }}
                  title={`Low: ${metrics.lowCount}`}
                />
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-slate-600 font-mono tabular-nums">
              <span>Critical (75-100): {metrics.criticalCount}</span>
              <span>High (55-74): {metrics.highCount}</span>
              <span>Moderate (30-54): {metrics.moderateCount}</span>
              <span>Low (0-29): {metrics.lowCount}</span>
            </div>

            {briefingError && (
              <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{briefingError}</span>
              </div>
            )}

            {briefing && (
              <div className="mt-5 pt-5 border-t border-slate-200 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      AI Shift Handoff Clinical Briefing
                    </h3>
                    <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                      {briefing.shiftSummary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBriefing(null)}
                    className="text-xs text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0"
                  >
                    Dismiss
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {briefing.topPriorities.map((item) => (
                    <div
                      key={item.mrn}
                      className="bg-slate-50 border border-slate-200 rounded-lg p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-500">
                        <span>{item.mrn}</span>
                        <span className="font-semibold text-red-700">{item.urgency}</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-1">
                        {item.patientName}
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        {item.recommendedAction}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Unit Readiness: </span>
                  {briefing.resourceReadinessNote}
                </p>
              </div>
            )}
          </section>

          {/* Filter Bar & Surveillance Data Grid */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              {/* Segmented Tier Filter */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {(['All', 'Critical', 'High', 'Moderate', 'Low'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setTierFilter(tier)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      tierFilter === tier
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search MRN, name, diagnosis..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 w-56"
                  />
                </div>

                <select
                  value={wardFilter}
                  onChange={(e) => setWardFilter(e.target.value)}
                  aria-label="Filter by clinical ward"
                  className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 text-slate-700"
                >
                  {wards.map((w) => (
                    <option key={w} value={w}>
                      {w === 'All' ? 'All Units' : w}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredPatients.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No patients match the selected risk tier or search criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">Patient & Unit</th>
                      <th className="py-2.5 px-3 text-right">Risk Score</th>
                      <th className="py-2.5 px-3 text-right">24h Det.</th>
                      <th className="py-2.5 px-3 text-right">Sepsis</th>
                      <th className="py-2.5 px-3 text-right">HR / SpO2</th>
                      <th className="py-2.5 px-3 text-right">BP / Lac</th>
                      <th className="py-2.5 px-3 text-right">Lead Time</th>
                      <th className="py-2.5 px-3">Workflow State</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredPatients.map((patient) => {
                      const style = TIER_STYLES[patient.riskTier];
                      return (
                        <tr
                          key={patient.id}
                          onClick={() => onSelectPatient(patient.id)}
                          className="hover:bg-slate-50/90 transition-colors cursor-pointer group"
                        >
                          <td className="py-3 px-4 min-w-[240px]">
                            <div className="font-medium text-slate-900 group-hover:text-teal-700 transition-colors">
                              {patient.fullName}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 truncate max-w-[300px]">
                              <span className="font-mono">{patient.mrn}</span> · {patient.age}y {patient.sex} · {patient.ward} · {patient.bed}
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              <span className={`text-xs font-medium ${style.text}`}>
                                {patient.riskTier}
                              </span>
                              <span className={`font-mono font-semibold tabular-nums text-sm ${style.text}`}>
                                {patient.overallRiskScore}
                              </span>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                            {patient.deterioration24hProb}%
                          </td>

                          <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                            {patient.sepsisRiskProb}%
                          </td>

                          <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            <span className={patient.vitals.hr > 105 ? 'text-red-700 font-medium' : ''}>
                              {patient.vitals.hr}
                            </span>
                            {' / '}
                            <span className={patient.vitals.spo2 < 92 ? 'text-red-700 font-medium' : ''}>
                              {patient.vitals.spo2}%
                            </span>
                          </td>

                          <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {patient.vitals.sbp}/{patient.vitals.dbp} ·{' '}
                            <span className={patient.labs.lactate >= 2.0 ? 'text-amber-700 font-medium' : ''}>
                              {patient.labs.lactate}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {patient.estimatedLeadTimeHours}h
                          </td>

                          <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                            {patient.status}
                          </td>

                          <td
                            className="py-3 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenSimulator(patient.id)}
                                title="Simulate What-If Interventions"
                                className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-colors"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectPatient(patient.id)}
                                title="Inspect Patient Deep-Dive"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                              >
                                Inspect
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
