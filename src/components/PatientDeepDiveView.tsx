import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  ClinicalNoteRecord,
  NoteCategory,
  PatientRecord,
  PatientStatus,
  RiskAssessmentResult,
} from '../types/clinical';
import { ShapDriversChart, TrajectoryChart, VitalsSparkline } from './RiskVisuals';

interface PatientDeepDiveViewProps {
  patient: PatientRecord;
  notes: ClinicalNoteRecord[];
  isSignedIn: boolean;
  onBack: () => void;
  onOpenSimulator: () => void;
  onRerunAssessment: (patient: PatientRecord) => Promise<RiskAssessmentResult>;
  onChangeStatus: (patientId: string, status: PatientStatus) => Promise<void>;
  onAddNote: (patientId: string, category: NoteCategory, content: string) => Promise<void>;
  onCompleteNote: (patientId: string, noteId: string) => Promise<void>;
}

const VITAL_SPECS = [
  { key: 'hr', label: 'Heart Rate', unit: 'bpm', ref: '60 - 100', checkAbnormal: (v: number) => v > 105 || v < 50 },
  { key: 'spo2', label: 'SpO2', unit: '%', ref: '94 - 100', checkAbnormal: (v: number) => v < 92 },
  { key: 'sbp', label: 'Systolic BP', unit: 'mmHg', ref: '100 - 140', checkAbnormal: (v: number) => v < 95 || v > 170 },
  { key: 'dbp', label: 'Diastolic BP', unit: 'mmHg', ref: '60 - 90', checkAbnormal: (v: number) => v < 55 || v > 105 },
  { key: 'rr', label: 'Resp. Rate', unit: '/min', ref: '12 - 20', checkAbnormal: (v: number) => v > 22 || v < 10 },
  { key: 'tempC', label: 'Temperature', unit: '°C', ref: '36.5 - 37.5', checkAbnormal: (v: number) => v >= 38.0 || v < 36.0 },
] as const;

const LAB_SPECS = [
  { key: 'lactate', label: 'Serum Lactate', unit: 'mmol/L', ref: '0.5 - 2.0', checkAbnormal: (v: number) => v >= 2.0 },
  { key: 'wbc', label: 'WBC Count', unit: 'K/uL', ref: '4.5 - 11.0', checkAbnormal: (v: number) => v > 12.0 || v < 4.0 },
  { key: 'creatinine', label: 'Creatinine', unit: 'mg/dL', ref: '0.6 - 1.2', checkAbnormal: (v: number) => v >= 1.5 },
  { key: 'bnp', label: 'BNP', unit: 'pg/mL', ref: '< 100', checkAbnormal: (v: number) => v >= 400 },
  { key: 'hemoglobin', label: 'Hemoglobin', unit: 'g/dL', ref: '12.0 - 16.5', checkAbnormal: (v: number) => v < 10.5 },
  { key: 'crp', label: 'CRP', unit: 'mg/L', ref: '< 10', checkAbnormal: (v: number) => v >= 30 },
] as const;

export function PatientDeepDiveView({
  patient,
  notes,
  onBack,
  onOpenSimulator,
  onRerunAssessment,
  onChangeStatus,
  onAddNote,
  onCompleteNote,
}: PatientDeepDiveViewProps) {
  const [rerunning, setRerunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteCategory, setNoteCategory] = useState<NoteCategory>('Intervention');
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [loggedActions, setLoggedActions] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setError(null);
    setLoggedActions({});
  }, [patient.id]);

  const assessment = patient.latestAssessment;

  const handleRerun = async () => {
    setRerunning(true);
    setError(null);
    try {
      await onRerunAssessment(patient);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI risk evaluation failed.');
    } finally {
      setRerunning(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setSavingNote(true);
    setError(null);
    try {
      await onAddNote(patient.id, noteCategory, noteContent.trim());
      setNoteContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save clinical note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleLogIntervention = async (idx: number, text: string) => {
    setSavingNote(true);
    setError(null);
    try {
      await onAddNote(patient.id, 'Intervention', text);
      setLoggedActions((prev) => ({ ...prev, [idx]: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log intervention.');
    } finally {
      setSavingNote(false);
    }
  };

  const tierTextClass =
    patient.riskTier === 'Critical'
      ? 'text-red-700'
      : patient.riskTier === 'High'
      ? 'text-amber-700'
      : patient.riskTier === 'Moderate'
      ? 'text-sky-700'
      : 'text-emerald-700';

  return (
    <div className="space-y-6">
      {/* Patient Top Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-3 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Cohort Triage
            </button>
            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="text-xl font-semibold text-slate-900">{patient.fullName}</h1>
              <span className={`text-sm font-mono font-semibold tabular-nums ${tierTextClass}`}>
                {patient.riskTier} Risk · {patient.overallRiskScore}/100
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              <span className="font-mono">{patient.mrn}</span> · {patient.age}y {patient.sex} ·{' '}
              {patient.ward} · {patient.bed} · {patient.primaryDiagnosis}
            </div>
            {patient.comorbidities.length > 0 && (
              <div className="mt-1.5 text-xs text-slate-500">
                Comorbidities: {patient.comorbidities.join(' · ')}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={patient.status}
              disabled={patient.status === 'Discharged'}
              onChange={(e) => onChangeStatus(patient.id, e.target.value as PatientStatus)}
              aria-label="Patient surveillance status"
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-teal-600 disabled:opacity-60"
            >
              <option value="Active Surveillance">Active Surveillance</option>
              <option value="Escalated">Escalated</option>
              <option value="Stabilized">Stabilized</option>
              <option value="Discharged">Discharged</option>
            </select>

            <button
              type="button"
              onClick={onOpenSimulator}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Simulate Interventions
            </button>

            <button
              type="button"
              onClick={handleRerun}
              disabled={rerunning}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {rerunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {rerunning ? 'Running AI Evaluation...' : 'Re-run AI Assessment'}
            </button>
          </div>
        </div>

        {/* 4-Metric Predictive Sub-Row */}
        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-500">24h Deterioration Prob.</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              {patient.deterioration24hProb}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Early Sepsis Risk</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              {patient.sepsisRiskProb}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">30-Day Readmission</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              {patient.readmission30dProb}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Lead Time · Confidence</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-teal-700 mt-0.5">
              {patient.estimatedLeadTimeHours}h
              <span className="text-xs font-normal text-slate-500 ml-2">
                ({patient.confidenceInterval})
              </span>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main 2-Column Clinical Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (5 cols): Telemetry + Labs + 24h Sparklines */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">Current Vitals & Biomarkers</h2>
              <span className="text-xs text-slate-500">Ref. intervals</span>
            </div>

            <div className="divide-y divide-slate-100">
              {VITAL_SPECS.map((spec) => {
                const val = patient.vitals[spec.key];
                const abnormal = spec.checkAbnormal(val);
                return (
                  <div key={spec.key} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-slate-700 font-medium">{spec.label}</span>
                      <span className="text-slate-400 ml-2 font-mono">({spec.ref})</span>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        abnormal ? 'text-red-700' : 'text-slate-900'
                      }`}
                    >
                      {val} {spec.unit}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 divide-y divide-slate-100">
              {LAB_SPECS.map((spec) => {
                const val = patient.labs[spec.key];
                const abnormal = spec.checkAbnormal(val);
                return (
                  <div key={spec.key} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-slate-700 font-medium">{spec.label}</span>
                      <span className="text-slate-400 ml-2 font-mono">({spec.ref})</span>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        abnormal ? 'text-amber-700' : 'text-slate-900'
                      }`}
                    >
                      {val} {spec.unit}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <Activity className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-semibold text-slate-900">20-Hour Physiological Trends</h2>
            </div>
            <div>
              <VitalsSparkline
                history={patient.vitalsHistory}
                metric="riskScore"
                label="Composite Risk Score"
                unit="/100"
                color="#DC2626"
              />
              <VitalsSparkline
                history={patient.vitalsHistory}
                metric="hr"
                label="Heart Rate"
                unit="bpm"
                color="#0F766E"
              />
              <VitalsSparkline
                history={patient.vitalsHistory}
                metric="spo2"
                label="Oxygen Saturation (SpO2)"
                unit="%"
                color="#0284C7"
              />
              <VitalsSparkline
                history={patient.vitalsHistory}
                metric="lactate"
                label="Serum Lactate"
                unit="mmol/L"
                color="#D97706"
              />
            </div>
          </section>
        </div>

        {/* Right Column (7 cols): AI Synthesis, SHAP Drivers, Trajectory, Interventions */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-2">
              AI Clinical Risk Synthesis
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed">{patient.clinicalSummary}</p>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-baseline justify-between mb-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Top Predictive Risk Drivers (Feature Attribution)
              </h2>
              <span className="text-xs text-slate-500">Click any driver for clinical rationale</span>
            </div>
            <ShapDriversChart drivers={assessment?.topRiskDrivers || []} />
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              72-Hour Deterioration Trajectory Forecast
            </h2>
            <TrajectoryChart points={assessment?.trajectoryForecast || []} />
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Recommended Early Interventions
            </h2>
            {!assessment?.recommendedInterventions ||
            assessment.recommendedInterventions.length === 0 ? (
              <p className="text-xs text-slate-500">
                Click "Re-run AI Assessment" above to generate prioritized clinical interventions.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {assessment.recommendedInterventions.map((item, idx) => (
                  <div key={idx} className="py-3 flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            item.priority === 'Immediate'
                              ? 'text-red-700'
                              : item.priority === 'Urgent'
                              ? 'text-amber-700'
                              : 'text-teal-700'
                          }`}
                        >
                          {item.priority}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono tabular-nums text-emerald-700 font-medium">
                          Est. -{item.expectedRiskReduction} risk pts
                        </span>
                      </div>
                      <div className="text-sm font-medium text-slate-900 mt-1">{item.action}</div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.rationale}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLogIntervention(idx, item.action)}
                      disabled={savingNote || loggedActions[idx]}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {loggedActions[idx] ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          Logged
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Log Action
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Care Team Escalation & Notes Log */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Care Team Escalations & Clinical Notes
            </h2>

            <form onSubmit={handleCreateNote} className="flex flex-col sm:flex-row gap-2.5 mb-4">
              <select
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value as NoteCategory)}
                aria-label="Note category"
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-teal-600 shrink-0"
              >
                <option value="Intervention">Intervention</option>
                <option value="Escalation">Escalation</option>
                <option value="Clinical Review">Clinical Review</option>
                <option value="Handoff">Handoff</option>
              </select>
              <input
                type="text"
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Document clinical escalation, fluid challenge, or consult..."
                maxLength={900}
                className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
              <button
                type="submit"
                disabled={savingNote || !noteContent.trim()}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {savingNote ? 'Saving...' : 'Save Note'}
              </button>
            </form>

            {notes.length === 0 ? (
              <p className="text-xs text-slate-500">No care-team notes logged for this patient yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {notes.map((note) => (
                  <div key={note.id} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{note.category}</span> ·{' '}
                        {note.authorName} ·{' '}
                        <span
                          className={
                            note.status === 'Completed' ? 'text-emerald-700' : 'text-amber-700'
                          }
                        >
                          {note.status}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800 mt-1">{note.content}</p>
                    </div>
                    {note.status === 'Open' && (
                      <button
                        type="button"
                        onClick={() => onCompleteNote(patient.id, note.id)}
                        className="px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        Mark Complete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
