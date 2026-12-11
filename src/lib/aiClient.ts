import type {
  CohortBriefingResponse,
  Labs,
  PatientRecord,
  RiskAssessmentResult,
  SimulationResponse,
  Vitals,
} from '../types/clinical';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data?.error === 'string' && data.error.length > 0
        ? data.error
        : `Request failed with status ${response.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function predictPatientRisk(patientInput: {
  age: number;
  sex: string;
  ward: string;
  primaryDiagnosis: string;
  comorbidities: string[];
  vitals: Vitals;
  labs: Labs;
}): Promise<RiskAssessmentResult> {
  return postJson<RiskAssessmentResult>('/api/predict-risk', { patient: patientInput });
}

export async function simulatePatientIntervention(params: {
  patient: PatientRecord;
  simulatedVitals: Vitals;
  simulatedLabs: Labs;
  selectedInterventions: string[];
}): Promise<SimulationResponse> {
  return postJson<SimulationResponse>('/api/simulate-intervention', params);
}

export async function generateCohortBriefing(
  patients: PatientRecord[]
): Promise<CohortBriefingResponse> {
  return postJson<CohortBriefingResponse>('/api/cohort-briefing', { patients });
}
