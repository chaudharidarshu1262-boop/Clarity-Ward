export type RiskTier = 'Critical' | 'High' | 'Moderate' | 'Low';
export type PatientStatus = 'Active Surveillance' | 'Escalated' | 'Stabilized' | 'Discharged';
export type BiologicalSex = 'M' | 'F' | 'Other';
export type NoteCategory = 'Intervention' | 'Escalation' | 'Clinical Review' | 'Handoff';

export interface Vitals {
  hr: number;     // bpm
  sbp: number;    // mmHg
  dbp: number;    // mmHg
  spo2: number;   // %
  rr: number;     // breaths/min
  tempC: number;  // °C
}

export interface Labs {
  lactate: number;     // mmol/L
  wbc: number;         // K/uL
  creatinine: number;  // mg/dL
  bnp: number;         // pg/mL
  hemoglobin: number;  // g/dL
  crp: number;         // mg/L
}

export interface VitalHistoryPoint {
  timeLabel: string;
  hr: number;
  sbp: number;
  spo2: number;
  lactate: number;
  riskScore: number;
}

export interface RiskDriver {
  factor: string;
  currentValue: string;
  normalRange: string;
  impactWeight: number; // -30 to +40 contribution points
  direction: 'increasing' | 'protective';
  clinicalRationale: string;
}

export interface RecommendedIntervention {
  priority: 'Immediate' | 'Urgent' | 'Routine';
  action: string;
  expectedRiskReduction: number; // percentage points
  rationale: string;
}

export interface TrajectoryPoint {
  horizon: string;
  baselineRisk: number;
  withInterventionRisk: number;
}

export interface RiskAssessmentResult {
  overallRiskScore: number;
  riskTier: RiskTier;
  readmission30dProb: number;
  deterioration24hProb: number;
  sepsisRiskProb: number;
  estimatedLeadTimeHours: number;
  confidenceInterval: string;
  clinicalSummary: string;
  topRiskDrivers: RiskDriver[];
  recommendedInterventions: RecommendedIntervention[];
  trajectoryForecast: TrajectoryPoint[];
}

export interface PatientRecord {
  id: string;
  ownerId: string;
  mrn: string;
  fullName: string;
  age: number;
  sex: BiologicalSex;
  ward: string;
  bed: string;
  primaryDiagnosis: string;
  comorbidities: string[];
  vitals: Vitals;
  labs: Labs;
  vitalsHistory: VitalHistoryPoint[];
  overallRiskScore: number;
  riskTier: RiskTier;
  readmission30dProb: number;
  deterioration24hProb: number;
  sepsisRiskProb: number;
  estimatedLeadTimeHours: number;
  confidenceInterval: string;
  clinicalSummary: string;
  status: PatientStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
  // Local/embedded latest assessment cache for fast UI rendering
  latestAssessment?: RiskAssessmentResult;
}

export interface ClinicalNoteRecord {
  id: string;
  ownerId: string;
  patientId: string;
  authorName: string;
  category: NoteCategory;
  content: string;
  status: 'Open' | 'Completed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SimulationResponse {
  simulatedRiskScore: number;
  simulatedTier: RiskTier;
  riskDelta: number;
  deterioration24hProb: number;
  sepsisRiskProb: number;
  readmission30dProb: number;
  impactNarrative: string;
  trajectoryForecast: TrajectoryPoint[];
}

export interface CohortBriefingResponse {
  shiftSummary: string;
  topPriorities: {
    mrn: string;
    patientName: string;
    urgency: string;
    recommendedAction: string;
  }[];
  resourceReadinessNote: string;
}
