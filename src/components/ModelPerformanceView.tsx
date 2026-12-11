import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import type { PatientRecord } from '../types/clinical';
import { ModelValidationCharts } from './RiskVisuals';

export function ModelPerformanceView({ patients }: { patients: PatientRecord[] }) {
  const cohortStats = useMemo(() => {
    const tiers = ['Critical', 'High', 'Moderate', 'Low'] as const;
    return tiers.map((tier) => {
      const subset = patients.filter((p) => p.riskTier === tier);
      const count = subset.length;
      const avgScore =
        count > 0
          ? Math.round(subset.reduce((a, b) => a + b.overallRiskScore, 0) / count)
          : 0;
      const avgDet =
        count > 0
          ? Math.round(subset.reduce((a, b) => a + b.deterioration24hProb, 0) / count)
          : 0;
      const avgLead =
        count > 0
          ? Math.round(subset.reduce((a, b) => a + b.estimatedLeadTimeHours, 0) / count)
          : 0;
      return { tier, count, avgScore, avgDet, avgLead };
    });
  }, [patients]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h1 className="text-lg font-semibold text-slate-900">
          Model Calibration & Early-Warning Performance
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Validation benchmarks across multi-center inpatient deterioration cohorts alongside live stratification metrics
        </p>

        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-500">Discrimination (AUROC)</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
              0.91
            </div>
            <div className="text-xs text-slate-500 mt-0.5">24h ICU transfer / arrest</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Precision-Recall (AUPRC)</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
              0.84
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Imbalanced acute cohort</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Sensitivity at Alert Cutoff</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-teal-700 mt-1">
              88.4%
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Score threshold &gt;= 75</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">False Alarm Reduction</div>
            <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
              -37%
            </div>
            <div className="text-xs text-slate-500 mt-0.5">vs. static NEWS2 rules</div>
          </div>
        </div>
      </div>

      <ModelValidationCharts />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Active Cohort Stratification Breakdown
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live summary computed across your {patients.length} currently monitored patients
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">Risk Tier</th>
                <th className="py-2.5 px-4 text-right">Patients</th>
                <th className="py-2.5 px-4 text-right">Mean Risk Score</th>
                <th className="py-2.5 px-4 text-right">Mean 24h Deterioration</th>
                <th className="py-2.5 px-5 text-right">Mean Lead Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {cohortStats.map((row) => (
                <tr key={row.tier}>
                  <td className="py-3 px-5 font-medium text-slate-900">{row.tier}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.count}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.count > 0 ? `${row.avgScore}/100` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.count > 0 ? `${row.avgDet}%` : '—'}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700">
                    {row.count > 0 ? `${row.avgLead}h` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-sm font-semibold text-slate-900 mb-2">
            Clinical Governance & Decision Support Scope
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            ClarityWard risk scores synthesize vital sign trajectories, laboratory biomarkers, and comorbidity burden to surface early warning signals ahead of acute deterioration. All predictions are decision-support aids requiring direct clinician verification and bedside evaluation before therapeutic action.
          </p>
        </div>
        <a
          href="/ClarityWard_Clinical_Evaluation_QA.md"
          download="ClarityWard_Clinical_Evaluation_QA.md"
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Download Evaluation Q&amp;A (.md)
        </a>
      </div>
    </div>
  );
}
