import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  UserPlus,
} from 'lucide-react';
import type {
  BiologicalSex,
  Labs,
  PatientRecord,
  RiskAssessmentResult,
  SimulationResponse,
  Vitals,
} from '../types/clinical';
import { predictPatientRisk, simulatePatientIntervention } from '../lib/aiClient';
import { ShapDriversChart, TrajectoryChart } from './RiskVisuals';

interface RiskSimulatorViewProps {
  initialMode: 'simulate' | 'intake';
  patients: PatientRecord[];
  selectedPatientId: string | null;
  onSelectPatientId: (id: string) => void;
  onEnrollPatient: (
    patientInput: Omit<
      PatientRecord,
      'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'latestAssessment'
    >,
    assessment: RiskAssessmentResult
  ) => Promise<void>;
}

const INTERVENTION_BUNDLES = [
  {
    id: 'sepsis-bundle',
    label: 'Sepsis 1-Hour Bundle (Antibiotics + 30 mL/kg Fluid)',
    apply: (v: Vitals, l: Labs): { vitals: Vitals; labs: Labs } => ({
      vitals: { ...v, hr: Math.max(68, v.hr - 18), sbp: Math.min(130, v.sbp + 14), tempC: Math.max(36.8, Number((v.tempC - 0.9).toFixed(1))) },
      labs: { ...l, lactate: Math.max(1.0, Number((l.lactate - 1.2).toFixed(1))), crp: Math.max(10, Math.round(l.crp * 0.65)) },
    }),
  },
  {
    id: 'niv-o2',
    label: 'BiPAP / HFNC Respiratory Escalation',
    apply: (v: Vitals, l: Labs): { vitals: Vitals; labs: Labs } => ({
      vitals: { ...v, spo2: Math.min(98, v.spo2 + 6), rr: Math.max(14, v.rr - 6) },
      labs: l,
    }),
  },
  {
    id: 'diuresis',
    label: 'IV Loop Diuresis & Afterload Reduction',
    apply: (v: Vitals, l: Labs): { vitals: Vitals; labs: Labs } => ({
      vitals: { ...v, spo2: Math.min(97, v.spo2 + 4), sbp: Math.max(104, v.sbp + 8) },
      labs: { ...l, bnp: Math.max(150, Math.round(l.bnp * 0.62)), lactate: Math.max(1.1, Number((l.lactate - 0.7).toFixed(1))) },
    }),
  },
  {
    id: 'rate-control',
    label: 'Beta-Blocker / Rate Stabilization',
    apply: (v: Vitals, l: Labs): { vitals: Vitals; labs: Labs } => ({
      vitals: { ...v, hr: Math.max(66, v.hr - 22) },
      labs: l,
    }),
  },
];

const INTAKE_PRESETS = [
  {
    label: 'Cardiogenic Pulmonary Edema',
    mrn: 'MRN-91204',
    fullName: 'Robert Chen',
    age: 72,
    sex: 'M' as BiologicalSex,
    ward: 'Cardiac ICU',
    bed: 'CICU-07',
    primaryDiagnosis: 'Acute Systolic Heart Failure with Pulmonary Edema',
    comorbidities: 'Coronary Artery Disease, CKD Stage 3, Hypertension',
    vitals: { hr: 116, sbp: 94, dbp: 60, spo2: 88, rr: 27, tempC: 37.0 },
    labs: { lactate: 2.8, wbc: 10.6, creatinine: 2.0, bnp: 3100, hemoglobin: 10.9, crp: 28 },
  },
  {
    label: 'Early Post-Op Sepsis',
    mrn: 'MRN-94511',
    fullName: 'Sandra Alvarez',
    age: 66,
    sex: 'F' as BiologicalSex,
    ward: 'Surgical Telemetry',
    bed: 'ST-204',
    primaryDiagnosis: 'Post-Laparotomy Suspected Intra-Abdominal Sepsis',
    comorbidities: 'Type 2 Diabetes, Obesity',
    vitals: { hr: 121, sbp: 92, dbp: 56, spo2: 92, rr: 25, tempC: 39.0 },
    labs: { lactate: 3.4, wbc: 19.2, creatinine: 1.7, bnp: 180, hemoglobin: 10.4, crp: 174 },
  },
  {
    label: 'Stable Recovery Baseline',
    mrn: 'MRN-90188',
    fullName: 'Claire Bennett',
    age: 51,
    sex: 'F' as BiologicalSex,
    ward: 'Observation Unit',
    bed: 'OBS-14',
    primaryDiagnosis: 'Uncomplicated Community Pneumonia (Day 3)',
    comorbidities: 'Mild Asthma',
    vitals: { hr: 78, sbp: 120, dbp: 76, spo2: 97, rr: 16, tempC: 36.8 },
    labs: { lactate: 1.0, wbc: 7.8, creatinine: 0.8, bnp: 55, hemoglobin: 13.4, crp: 18 },
  },
];

export function RiskSimulatorView({
  initialMode,
  patients,
  selectedPatientId,
  onSelectPatientId,
  onEnrollPatient,
}: RiskSimulatorViewProps) {
  const [mode, setMode] = useState<'simulate' | 'intake'>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // --- Counterfactual Simulator State ---
  const activePatient =
    patients.find((p) => p.id === selectedPatientId) || patients[0] || null;

  const [simVitals, setSimVitals] = useState<Vitals>(
    activePatient?.vitals || { hr: 85, sbp: 118, dbp: 74, spo2: 96, rr: 18, tempC: 37.0 }
  );
  const [simLabs, setSimLabs] = useState<Labs>(
    activePatient?.labs || { lactate: 1.4, wbc: 8.5, creatinine: 1.0, bnp: 140, hemoglobin: 12.5, crp: 12 }
  );
  const [selectedBundles, setSelectedBundles] = useState<string[]>([]);
  const [simResult, setSimResult] = useState<SimulationResponse | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  useEffect(() => {
    if (activePatient) {
      setSimVitals({ ...activePatient.vitals });
      setSimLabs({ ...activePatient.labs });
      setSelectedBundles([]);
      setSimResult(null);
      setSimError(null);
    }
  }, [activePatient?.id]);

  const toggleBundle = (bundleId: string) => {
    if (!activePatient) return;
    const next = selectedBundles.includes(bundleId)
      ? selectedBundles.filter((id) => id !== bundleId)
      : [...selectedBundles, bundleId];

    setSelectedBundles(next);
    let nextVitals = { ...activePatient.vitals };
    let nextLabs = { ...activePatient.labs };
    for (const id of next) {
      const b = INTERVENTION_BUNDLES.find((item) => item.id === id);
      if (b) {
        const applied = b.apply(nextVitals, nextLabs);
        nextVitals = applied.vitals;
        nextLabs = applied.labs;
      }
    }
    setSimVitals(nextVitals);
    setSimLabs(nextLabs);
  };

  const handleRunSimulation = async () => {
    if (!activePatient) return;
    setSimLoading(true);
    setSimError(null);
    try {
      const labels = selectedBundles
        .map((id) => INTERVENTION_BUNDLES.find((b) => b.id === id)?.label)
        .filter((x): x is string => Boolean(x));

      const res = await simulatePatientIntervention({
        patient: activePatient,
        simulatedVitals: simVitals,
        simulatedLabs: simLabs,
        selectedInterventions: labels,
      });
      setSimResult(res);
    } catch (err) {
      setSimError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setSimLoading(false);
    }
  };

  // --- New Patient Intake State ---
  const [mrn, setMrn] = useState('MRN-91204');
  const [fullName, setFullName] = useState('Robert Chen');
  const [age, setAge] = useState(72);
  const [sex, setSex] = useState<BiologicalSex>('M');
  const [ward, setWard] = useState('Cardiac ICU');
  const [bed, setBed] = useState('CICU-07');
  const [primaryDiagnosis, setPrimaryDiagnosis] = useState(
    'Acute Systolic Heart Failure with Pulmonary Edema'
  );
  const [comorbiditiesText, setComorbiditiesText] = useState(
    'Coronary Artery Disease, CKD Stage 3, Hypertension'
  );
  const [intakeVitals, setIntakeVitals] = useState<Vitals>({
    hr: 116,
    sbp: 94,
    dbp: 60,
    spo2: 88,
    rr: 27,
    tempC: 37.0,
  });
  const [intakeLabs, setIntakeLabs] = useState<Labs>({
    lactate: 2.8,
    wbc: 10.6,
    creatinine: 2.0,
    bnp: 3100,
    hemoglobin: 10.9,
    crp: 28,
  });
  const [intakePrediction, setIntakePrediction] = useState<RiskAssessmentResult | null>(null);
  const [predictLoading, setPredictLoading] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState(false);

  const applyPreset = (idx: number) => {
    const p = INTAKE_PRESETS[idx];
    if (!p) return;
    setMrn(p.mrn);
    setFullName(p.fullName);
    setAge(p.age);
    setSex(p.sex);
    setWard(p.ward);
    setBed(p.bed);
    setPrimaryDiagnosis(p.primaryDiagnosis);
    setComorbiditiesText(p.comorbidities);
    setIntakeVitals({ ...p.vitals });
    setIntakeLabs({ ...p.labs });
    setIntakePrediction(null);
    setPredictError(null);
  };

  const handlePredictIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    setPredictLoading(true);
    setPredictError(null);
    try {
      const comorbidities = comorbiditiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await predictPatientRisk({
        age: Number(age),
        sex,
        ward,
        primaryDiagnosis,
        comorbidities,
        vitals: intakeVitals,
        labs: intakeLabs,
      });
      setIntakePrediction(res);
    } catch (err) {
      setPredictError(err instanceof Error ? err.message : 'AI risk prediction failed.');
    } finally {
      setPredictLoading(false);
    }
  };

  const handleEnroll = async () => {
    if (!intakePrediction) return;
    setEnrolling(true);
    setPredictError(null);
    try {
      const comorbidities = comorbiditiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const baselineScore = Math.max(10, intakePrediction.overallRiskScore - 10);
      await onEnrollPatient(
        {
          mrn,
          fullName,
          age: Number(age),
          sex,
          ward,
          bed,
          primaryDiagnosis,
          comorbidities,
          vitals: intakeVitals,
          labs: intakeLabs,
          vitalsHistory: [
            {
              timeLabel: '-4h',
              hr: Math.max(55, intakeVitals.hr - 6),
              sbp: intakeVitals.sbp + 5,
              spo2: Math.min(100, intakeVitals.spo2 + 2),
              lactate: Math.max(0.6, Number((intakeLabs.lactate - 0.3).toFixed(1))),
              riskScore: baselineScore,
            },
            {
              timeLabel: 'Now',
              hr: intakeVitals.hr,
              sbp: intakeVitals.sbp,
              spo2: intakeVitals.spo2,
              lactate: intakeLabs.lactate,
              riskScore: intakePrediction.overallRiskScore,
            },
          ],
          overallRiskScore: intakePrediction.overallRiskScore,
          riskTier: intakePrediction.riskTier,
          readmission30dProb: intakePrediction.readmission30dProb,
          deterioration24hProb: intakePrediction.deterioration24hProb,
          sepsisRiskProb: intakePrediction.sepsisRiskProb,
          estimatedLeadTimeHours: intakePrediction.estimatedLeadTimeHours,
          confidenceInterval: intakePrediction.confidenceInterval,
          clinicalSummary: intakePrediction.clinicalSummary,
          status:
            intakePrediction.riskTier === 'Critical'
              ? 'Escalated'
              : 'Active Surveillance',
        },
        intakePrediction
      );
    } catch (err) {
      setPredictError(err instanceof Error ? err.message : 'Failed to enroll patient.');
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">
            {mode === 'simulate'
              ? 'Counterfactual Intervention Simulator'
              : 'New Patient Risk Assessment & Enrollment'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {mode === 'simulate'
              ? 'Model how clinical bundles and physiological stabilization shift 72-hour deterioration risk'
              : 'Enter patient vitals and laboratory biomarkers for AI early-warning risk stratification'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('simulate')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'simulate'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            What-If Simulator
          </button>
          <button
            type="button"
            onClick={() => setMode('intake')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'intake'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            New Patient Intake
          </button>
        </div>
      </div>

      {mode === 'simulate' ? (
        !activePatient ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Select or enroll a patient first to simulate clinical interventions.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Controls (5 cols) */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Monitored Patient
                </label>
                <select
                  value={activePatient.id}
                  onChange={(e) => onSelectPatientId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-600"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.mrn}) · Score {p.overallRiskScore} ({p.riskTier})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-600 mb-2">
                  Clinical Intervention Bundles
                </div>
                <div className="space-y-2">
                  {INTERVENTION_BUNDLES.map((bundle) => {
                    const active = selectedBundles.includes(bundle.id);
                    return (
                      <button
                        key={bundle.id}
                        type="button"
                        onClick={() => toggleBundle(bundle.id)}
                        className={`w-full text-left px-3 py-2.5 text-xs rounded-lg border transition-colors ${
                          active
                            ? 'bg-teal-50/70 border-teal-600 text-teal-900 font-medium'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {bundle.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">
                    Target Physiological Parameters
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSimVitals({ ...activePatient.vitals });
                      setSimLabs({ ...activePatient.labs });
                      setSelectedBundles([]);
                      setSimResult(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset to Baseline
                  </button>
                </div>

                {[
                  { label: 'Heart Rate (bpm)', val: simVitals.hr, min: 45, max: 160, step: 1, onChange: (n: number) => setSimVitals({ ...simVitals, hr: n }) },
                  { label: 'Systolic BP (mmHg)', val: simVitals.sbp, min: 70, max: 180, step: 1, onChange: (n: number) => setSimVitals({ ...simVitals, sbp: n }) },
                  { label: 'SpO2 (%)', val: simVitals.spo2, min: 80, max: 100, step: 1, onChange: (n: number) => setSimVitals({ ...simVitals, spo2: n }) },
                  { label: 'Resp. Rate (/min)', val: simVitals.rr, min: 10, max: 40, step: 1, onChange: (n: number) => setSimVitals({ ...simVitals, rr: n }) },
                  { label: 'Serum Lactate (mmol/L)', val: simLabs.lactate, min: 0.5, max: 8.0, step: 0.1, onChange: (n: number) => setSimLabs({ ...simLabs, lactate: n }) },
                  { label: 'CRP (mg/L)', val: simLabs.crp, min: 1, max: 300, step: 2, onChange: (n: number) => setSimLabs({ ...simLabs, crp: n }) },
                ].map((ctrl) => (
                  <div key={ctrl.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-600">{ctrl.label}</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {ctrl.val}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={ctrl.val}
                      onChange={(e) => ctrl.onChange(Number(e.target.value))}
                      className="w-full accent-teal-700"
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleRunSimulation}
                disabled={simLoading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {simLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                {simLoading ? 'Simulating Trajectory...' : 'Run Counterfactual Simulation'}
              </button>

              {simError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{simError}</span>
                </div>
              )}
            </div>

            {/* Right Results (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <div className="text-xs text-slate-500">Current Baseline</div>
                    <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                      {activePatient.overallRiskScore}
                      <span className="text-xs font-sans font-medium text-slate-500 ml-1.5">
                        {activePatient.riskTier}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Simulated Score</div>
                    <div className="text-2xl font-mono font-semibold tabular-nums text-teal-700 mt-1">
                      {simResult ? simResult.simulatedRiskScore : '—'}
                      {simResult && (
                        <span className="text-xs font-sans font-medium text-slate-600 ml-1.5">
                          {simResult.simulatedTier}
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Projected Risk Delta</div>
                    <div
                      className={`text-2xl font-mono font-semibold tabular-nums mt-1 ${
                        simResult && simResult.riskDelta < 0
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {simResult
                        ? `${simResult.riskDelta > 0 ? '+' : ''}${simResult.riskDelta}`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Post-Intervention 24h Det.</div>
                    <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
                      {simResult ? `${simResult.deterioration24hProb}%` : '—'}
                    </div>
                  </div>
                </div>

                {simResult ? (
                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <h3 className="text-xs font-semibold text-slate-700 mb-1">
                      Counterfactual Physiological Impact
                    </h3>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {simResult.impactNarrative}
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500">
                    Select one or more intervention bundles or adjust target vital/lab sliders on the left, then click "Run Counterfactual Simulation" to quantify expected risk reduction.
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-sm font-semibold text-slate-900 mb-3">
                  Simulated 72-Hour Risk Trajectory
                </h2>
                <TrajectoryChart
                  points={
                    simResult?.trajectoryForecast ||
                    activePatient.latestAssessment?.trajectoryForecast ||
                    []
                  }
                />
              </div>
            </div>
          </div>
        )
      ) : (
        /* Mode 2: New Patient Intake & AI Risk Prediction */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handlePredictIntake}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">Clinical Vignette Presets</span>
              <div className="flex flex-wrap gap-1.5">
                {INTAKE_PRESETS.map((preset, idx) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(idx)}
                    className="px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">MRN</label>
                <input
                  type="text"
                  required
                  value={mrn}
                  onChange={(e) => setMrn(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Age</label>
                  <input
                    type="number"
                    min={0}
                    max={125}
                    required
                    value={age}
                    onChange={(e) => setAge(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Sex</label>
                  <select
                    value={sex}
                    onChange={(e) => setSex(e.target.value as BiologicalSex)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  >
                    <option value="M">M</option>
                    <option value="F">F</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Ward</label>
                  <input
                    type="text"
                    required
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Bed</label>
                  <input
                    type="text"
                    required
                    value={bed}
                    onChange={(e) => setBed(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Primary Diagnosis
              </label>
              <input
                type="text"
                required
                value={primaryDiagnosis}
                onChange={(e) => setPrimaryDiagnosis(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Comorbidities (comma-separated)
              </label>
              <input
                type="text"
                value={comorbiditiesText}
                onChange={(e) => setComorbiditiesText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700 mb-2.5">Vital Signs</div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'HR (bpm)', val: intakeVitals.hr, key: 'hr', min: 20, max: 250, step: 1 },
                  { label: 'SBP (mmHg)', val: intakeVitals.sbp, key: 'sbp', min: 40, max: 260, step: 1 },
                  { label: 'DBP (mmHg)', val: intakeVitals.dbp, key: 'dbp', min: 20, max: 160, step: 1 },
                  { label: 'SpO2 (%)', val: intakeVitals.spo2, key: 'spo2', min: 50, max: 100, step: 1 },
                  { label: 'RR (/min)', val: intakeVitals.rr, key: 'rr', min: 4, max: 65, step: 1 },
                  { label: 'Temp (°C)', val: intakeVitals.tempC, key: 'tempC', min: 32, max: 42, step: 0.1 },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-[11px] text-slate-500 mb-1">{f.label}</label>
                    <input
                      type="number"
                      min={f.min}
                      max={f.max}
                      step={f.step}
                      required
                      value={f.val}
                      onChange={(e) =>
                        setIntakeVitals((prev) => ({
                          ...prev,
                          [f.key]: Number(e.target.value),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700 mb-2.5">
                Laboratory Biomarkers
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Lactate (mmol/L)', val: intakeLabs.lactate, key: 'lactate', step: 0.1 },
                  { label: 'WBC (K/uL)', val: intakeLabs.wbc, key: 'wbc', step: 0.1 },
                  { label: 'Creatinine (mg/dL)', val: intakeLabs.creatinine, key: 'creatinine', step: 0.1 },
                  { label: 'BNP (pg/mL)', val: intakeLabs.bnp, key: 'bnp', step: 10 },
                  { label: 'Hgb (g/dL)', val: intakeLabs.hemoglobin, key: 'hemoglobin', step: 0.1 },
                  { label: 'CRP (mg/L)', val: intakeLabs.crp, key: 'crp', step: 1 },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-[11px] text-slate-500 mb-1">{f.label}</label>
                    <input
                      type="number"
                      min={0}
                      step={f.step}
                      required
                      value={f.val}
                      onChange={(e) =>
                        setIntakeLabs((prev) => ({
                          ...prev,
                          [f.key]: Number(e.target.value),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={predictLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {predictLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {predictLoading ? 'Evaluating Risk Profile...' : 'Predict Patient Risk with AI'}
            </button>

            {predictError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{predictError}</span>
              </div>
            )}
          </form>

          {/* Right Prediction Output (6 cols) */}
          <div className="lg:col-span-6 space-y-6">
            {!intakePrediction ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                <UserPlus className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Awaiting Clinical Parameters
                </h3>
                <p className="text-xs text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">
                  Adjust the vitals and lab biomarkers on the left or pick a clinical vignette, then run AI prediction to compute risk scores, SHAP drivers, and early-warning lead times.
                </p>
              </div>
            ) : (
              <>
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500">AI Predictive Risk Stratification</div>
                      <div className="flex items-baseline gap-2.5 mt-1">
                        <span className="text-3xl font-mono font-semibold tabular-nums text-slate-900">
                          {intakePrediction.overallRiskScore}/100
                        </span>
                        <span
                          className={`text-sm font-semibold ${
                            intakePrediction.riskTier === 'Critical'
                              ? 'text-red-700'
                              : intakePrediction.riskTier === 'High'
                              ? 'text-amber-700'
                              : intakePrediction.riskTier === 'Moderate'
                              ? 'text-sky-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {intakePrediction.riskTier} Risk
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleEnroll}
                      disabled={enrolling}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {enrolling ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      {enrolling ? 'Enrolling...' : 'Enroll Patient in Cohort'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-500 block">24h Deterioration</span>
                      <span className="font-mono font-semibold tabular-nums text-sm text-slate-900">
                        {intakePrediction.deterioration24hProb}%
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Sepsis Onset</span>
                      <span className="font-mono font-semibold tabular-nums text-sm text-slate-900">
                        {intakePrediction.sepsisRiskProb}%
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Early Lead Time</span>
                      <span className="font-mono font-semibold tabular-nums text-sm text-teal-700">
                        {intakePrediction.estimatedLeadTimeHours}h
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed pt-3 border-t border-slate-100">
                    {intakePrediction.clinicalSummary}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Feature Attribution Drivers
                  </h3>
                  <ShapDriversChart drivers={intakePrediction.topRiskDrivers} />
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">
                    72-Hour Forecast
                  </h3>
                  <TrajectoryChart points={intakePrediction.trajectoryForecast} />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
