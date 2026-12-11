import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MODEL_ID = 'gemini-4-hydrogen';

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('400')) {
    return { status: 400, message: `Gemini API configuration error: ${raw}` };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return { status: 403, message: 'Gemini API permission denied. Please verify GEMINI_API_KEY in Settings > Secrets.' };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return { status: 429, message: 'AI model quota exceeded. Please try again shortly or verify billing in Settings > Secrets.' };
  }
  return { status: 500, message: raw || 'Unexpected error during AI risk evaluation.' };
}

const riskAssessmentSchema = {
  type: Type.OBJECT,
  properties: {
    overallRiskScore: { type: Type.NUMBER, description: 'Composite clinical risk score from 0 to 100.' },
    riskTier: { type: Type.STRING, enum: ['Critical', 'High', 'Moderate', 'Low'] },
    readmission30dProb: { type: Type.NUMBER, description: '30-day unplanned readmission probability 0-100.' },
    deterioration24hProb: { type: Type.NUMBER, description: '24-hour acute deterioration probability 0-100.' },
    sepsisRiskProb: { type: Type.NUMBER, description: 'Early sepsis onset probability 0-100.' },
    estimatedLeadTimeHours: { type: Type.NUMBER, description: 'Estimated early warning lead time in hours before clinical crisis (1-72).' },
    confidenceInterval: { type: Type.STRING, description: 'Confidence range string such as "84% - 92%".' },
    clinicalSummary: { type: Type.STRING, description: 'Concise, evidence-grounded 2-3 sentence clinical risk synthesis.' },
    topRiskDrivers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          factor: { type: Type.STRING },
          currentValue: { type: Type.STRING },
          normalRange: { type: Type.STRING },
          impactWeight: { type: Type.NUMBER, description: 'Positive points increase risk (+1 to +35), negative points are protective (-1 to -20).' },
          direction: { type: Type.STRING, enum: ['increasing', 'protective'] },
          clinicalRationale: { type: Type.STRING },
        },
        required: ['factor', 'currentValue', 'normalRange', 'impactWeight', 'direction', 'clinicalRationale'],
      },
    },
    recommendedInterventions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          priority: { type: Type.STRING, enum: ['Immediate', 'Urgent', 'Routine'] },
          action: { type: Type.STRING },
          expectedRiskReduction: { type: Type.NUMBER, description: 'Expected reduction in overall risk score points (2 to 35).' },
          rationale: { type: Type.STRING },
        },
        required: ['priority', 'action', 'expectedRiskReduction', 'rationale'],
      },
    },
    trajectoryForecast: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          horizon: { type: Type.STRING, description: 'Time label: Now, +6h, +12h, +24h, +48h, +72h' },
          baselineRisk: { type: Type.NUMBER },
          withInterventionRisk: { type: Type.NUMBER },
        },
        required: ['horizon', 'baselineRisk', 'withInterventionRisk'],
      },
    },
  },
  required: [
    'overallRiskScore',
    'riskTier',
    'readmission30dProb',
    'deterioration24hProb',
    'sepsisRiskProb',
    'estimatedLeadTimeHours',
    'confidenceInterval',
    'clinicalSummary',
    'topRiskDrivers',
    'recommendedInterventions',
    'trajectoryForecast',
  ],
};

const simulationSchema = {
  type: Type.OBJECT,
  properties: {
    simulatedRiskScore: { type: Type.NUMBER },
    simulatedTier: { type: Type.STRING, enum: ['Critical', 'High', 'Moderate', 'Low'] },
    riskDelta: { type: Type.NUMBER, description: 'Change relative to current risk score (negative means improvement).' },
    deterioration24hProb: { type: Type.NUMBER },
    sepsisRiskProb: { type: Type.NUMBER },
    readmission30dProb: { type: Type.NUMBER },
    impactNarrative: { type: Type.STRING, description: 'Concise 2-sentence explanation of how the intervention alters physiological risk.' },
    trajectoryForecast: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          horizon: { type: Type.STRING },
          baselineRisk: { type: Type.NUMBER },
          withInterventionRisk: { type: Type.NUMBER },
        },
        required: ['horizon', 'baselineRisk', 'withInterventionRisk'],
      },
    },
  },
  required: [
    'simulatedRiskScore',
    'simulatedTier',
    'riskDelta',
    'deterioration24hProb',
    'sepsisRiskProb',
    'readmission30dProb',
    'impactNarrative',
    'trajectoryForecast',
  ],
};

const cohortBriefingSchema = {
  type: Type.OBJECT,
  properties: {
    shiftSummary: { type: Type.STRING },
    topPriorities: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          mrn: { type: Type.STRING },
          patientName: { type: Type.STRING },
          urgency: { type: Type.STRING },
          recommendedAction: { type: Type.STRING },
        },
        required: ['mrn', 'patientName', 'urgency', 'recommendedAction'],
      },
    },
    resourceReadinessNote: { type: Type.STRING },
  },
  required: ['shiftSummary', 'topPriorities', 'resourceReadinessNote'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/predict-risk', async (req: Request, res: Response) => {
    try {
      const { patient } = req.body ?? {};
      if (!patient || !patient.vitals || !patient.labs) {
        res.status(400).json({ error: 'Patient vitals and laboratory biomarkers are required.' });
        return;
      }

      const ai = getAiClient();
      const prompt = `Evaluate this patient's acute deterioration, sepsis, and 30-day readmission risk using clinical scoring principles (NEWS2, qSOFA, LACE, and biomarker interactions).

Patient Profile:
- Age: ${Number(patient.age)} | Sex: ${String(patient.sex)}
- Ward: ${String(patient.ward || 'General Telemetry')}
- Primary Diagnosis: ${String(patient.primaryDiagnosis)}
- Comorbidities: ${Array.isArray(patient.comorbidities) && patient.comorbidities.length > 0 ? patient.comorbidities.join(', ') : 'None documented'}

Current Vitals:
- Heart Rate: ${Number(patient.vitals.hr)} bpm
- Blood Pressure: ${Number(patient.vitals.sbp)}/${Number(patient.vitals.dbp)} mmHg
- SpO2: ${Number(patient.vitals.spo2)}%
- Respiratory Rate: ${Number(patient.vitals.rr)} /min
- Temperature: ${Number(patient.vitals.tempC)} °C

Laboratory Biomarkers:
- Serum Lactate: ${Number(patient.labs.lactate)} mmol/L
- WBC: ${Number(patient.labs.wbc)} K/uL
- Creatinine: ${Number(patient.labs.creatinine)} mg/dL
- BNP: ${Number(patient.labs.bnp)} pg/mL
- Hemoglobin: ${Number(patient.labs.hemoglobin)} g/dL
- CRP: ${Number(patient.labs.crp)} mg/L

Requirements:
- Return exactly 5 to 6 topRiskDrivers ranked by absolute impactWeight.
- Return 3 to 4 actionable recommendedInterventions.
- Return exactly 6 trajectoryForecast points for horizons: "Now", "+6h", "+12h", "+24h", "+48h", "+72h".
- Keep overallRiskScore calibrated strictly: Critical >= 75, High 55-74, Moderate 30-54, Low < 30.
- Keep clinicalSummary under 900 characters, objective, and clinician-ready.`;

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a clinical predictive analytics engine assisting hospitalist physicians and critical care nurses with early identification of high-risk patients. Provide calibrated, physiologically grounded risk stratification in strict JSON.',
          responseMimeType: 'application/json',
          responseSchema: riskAssessmentSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/simulate-intervention', async (req: Request, res: Response) => {
    try {
      const { patient, simulatedVitals, simulatedLabs, selectedInterventions } = req.body ?? {};
      if (!patient || !simulatedVitals || !simulatedLabs) {
        res.status(400).json({ error: 'Baseline patient profile and simulated parameters are required.' });
        return;
      }

      const ai = getAiClient();
      const prompt = `Perform a clinical counterfactual "What-If" risk simulation comparing the patient's current baseline against proposed physiological targets and interventions.

Patient: ${String(patient.fullName)} (${Number(patient.age)}y ${String(patient.sex)}), Diagnosis: ${String(patient.primaryDiagnosis)}
Current Baseline Risk Score: ${Number(patient.overallRiskScore)} (${String(patient.riskTier)})

Baseline Vitals & Labs:
- HR ${patient.vitals.hr} bpm, BP ${patient.vitals.sbp}/${patient.vitals.dbp} mmHg, SpO2 ${patient.vitals.spo2}%, RR ${patient.vitals.rr}/min, Temp ${patient.vitals.tempC}°C
- Lactate ${patient.labs.lactate} mmol/L, WBC ${patient.labs.wbc} K/uL, Creatinine ${patient.labs.creatinine} mg/dL, BNP ${patient.labs.bnp} pg/mL, Hgb ${patient.labs.hemoglobin} g/dL, CRP ${patient.labs.crp} mg/L

Proposed Simulated Targets:
- HR ${simulatedVitals.hr} bpm, BP ${simulatedVitals.sbp}/${simulatedVitals.dbp} mmHg, SpO2 ${simulatedVitals.spo2}%, RR ${simulatedVitals.rr}/min, Temp ${simulatedVitals.tempC}°C
- Lactate ${simulatedLabs.lactate} mmol/L, WBC ${simulatedLabs.wbc} K/uL, Creatinine ${simulatedLabs.creatinine} mg/dL, BNP ${simulatedLabs.bnp} pg/mL, Hgb ${simulatedLabs.hemoglobin} g/dL, CRP ${simulatedLabs.crp} mg/L
- Selected Interventions: ${Array.isArray(selectedInterventions) && selectedInterventions.length > 0 ? selectedInterventions.join('; ') : 'Parameter target adjustment'}

Return calibrated simulatedRiskScore (0-100), riskDelta (simulatedRiskScore - baselineRiskScore), updated probabilities, concise impactNarrative, and 6 trajectoryForecast points ("Now", "+6h", "+12h", "+24h", "+48h", "+72h") comparing baselineRisk vs withInterventionRisk.`;

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a clinical decision-support counterfactual simulator. Calculate realistic risk score shifts when vitals, biomarkers, and clinical interventions change.',
          responseMimeType: 'application/json',
          responseSchema: simulationSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/cohort-briefing', async (req: Request, res: Response) => {
    try {
      const { patients } = req.body ?? {};
      if (!Array.isArray(patients) || patients.length === 0) {
        res.status(400).json({ error: 'At least one patient record is required for a shift briefing.' });
        return;
      }

      const ai = getAiClient();
      const summaryLines = patients.slice(0, 12).map((p: Record<string, unknown>) => {
        const vitals = (p.vitals as Record<string, number>) || {};
        const labs = (p.labs as Record<string, number>) || {};
        return `- ${p.mrn} | ${p.fullName} (${p.age}y ${p.sex}, ${p.ward} ${p.bed}): Risk ${p.overallRiskScore}/100 (${p.riskTier}), Dx: ${p.primaryDiagnosis}, HR ${vitals.hr}, SpO2 ${vitals.spo2}%, SBP ${vitals.sbp}, Lactate ${labs.lactate}, Status: ${p.status}`;
      });

      const prompt = `Generate a concise clinical shift-handoff risk briefing for the following monitored inpatient cohort:\n\n${summaryLines.join('\n')}\n\nHighlight the top 3 highest-priority patients needing early intervention and note ward-level ICU/telemetry readiness.`;

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a Chief Medical Information Officer AI assistant summarizing inpatient deterioration risk for rapid clinical shift handoffs.',
          responseMimeType: 'application/json',
          responseSchema: cohortBriefingSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClarityWard server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
