# ClarityWard — Clinical & Technical Evaluation Q&A

**Application:** ClarityWard (Predictive Analytics Using AI for Early Identification of High-Risk Patients)  
**Date:** December 11, 2026

---

## Question 1
**Does Clarity Ward correctly interpret patient health information (age, BMI, blood pressure, glucose, cholesterol, and medical history) and provide accurate, medically relevant explanations for its high-risk and low-risk predictions?**

### Answer
**Partially (Inpatient Acute Care Scope).**
- **What is currently supported:** ClarityWard's server-side AI engine (`gemini-4-hydrogen` via `/api/predict-risk`) interprets **age, biological sex, systolic and diastolic blood pressure, heart rate, SpO2, respiratory rate, temperature, primary diagnosis, comorbidities/medical history**, and **acute inpatient lab biomarkers** (serum lactate, WBC, creatinine, BNP, hemoglobin, and CRP) using NEWS2, qSOFA, and LACE scoring principles.
- **Medical explanations:** Every prediction generates a structured clinical synthesis (`clinicalSummary`), 5–6 SHAP-style risk drivers (`topRiskDrivers`) showing current values, normal reference intervals, directional impact weights (`increasing` vs. `protective`), and clinical rationales, plus prioritized `recommendedInterventions`.
- **Current gap:** Because ClarityWard is modeled for acute inpatient and telemetry deterioration surveillance rather than outpatient metabolic screening, **BMI, blood glucose, and cholesterol** are not yet structured numeric fields in the patient schema or intake form (conditions such as Diabetes or Hyperlipidemia can currently only be entered as text under comorbidities).

---

## Question 2
**Can Clarity Ward process patient records, generate risk predictions, and display results within a reasonable time without crashes, errors, or data loss, even when handling multiple patient records?**

### Answer
**Yes, for single-clinician inpatient cohorts (up to 50 records per view), with minor scaling limits.**
- **Multi-record handling & responsiveness:** `fetchPatientsForClinician` loads up to 50 patient records per clinician using a single-field Firestore query (`where('ownerId', '==', uid)`) and sorts/filters client-side in real time without composite-index failures. AI endpoints tune `ThinkingLevel` (`MEDIUM` for full assessments, `LOW` for counterfactual simulations and shift briefings) to maintain responsive latency.
- **Crash & error protection:** An application-wide React `ErrorBoundary` catches rendering or Firestore errors, and `server.ts` classifies upstream API errors (`400`, `403`, `429`, `500`) and displays clear inline messages without crashing.
- **Data persistence:** When signed in with Google, patient records, assessment snapshots, and care-team notes persist in Firebase Firestore using server-validated timestamps (`serverTimestamp()`).
- **Current gaps:** AI risk scoring runs one patient per API call (there is no bulk CSV batch prediction queue yet), cohort reads are capped at `limit(50)` without cursor pagination, and unauthenticated Sample Preview Mode holds edits in browser memory only until sign-in.

---

## Question 3
**Can Clarity Ward correctly clean, validate, organize, and analyze patient data, identify missing or abnormal values, detect patterns, and generate meaningful patient-risk summaries?**

### Answer
**Yes, for structured clinical inputs, though missing-value imputation is not yet supported.**
- **Cleaning & validation:** Client-side sanitization (`src/lib/firestoreService.ts`) normalizes MRNs (`A-Z0-9-`), trims and truncates strings to blueprint limits, clamps numeric vitals and labs to physiologically plausible bounds (e.g., `age 0–125`, `hr 20–260`, `spo2 50–100`, `lactate 0–30`), and caps array lengths (`comorbidities <= 12`, `vitalsHistory <= 24`). Server-side `firestore.rules` enforce strict schema blueprints rejecting invalid types, out-of-range values, shadow fields, and forged timestamps.
- **Abnormal value & pattern detection:** `PatientDeepDiveView.tsx` flags abnormal vitals and labs against reference intervals (e.g., `SpO2 < 92%`, `HR > 105`, `Lactate >= 2.0 mmol/L`, `Creatinine >= 1.5 mg/dL`, `CRP >= 30 mg/L`). `VitalsSparkline` charts 20-hour trends (`HR`, `SpO2`, `Lactate`, `Composite Risk Score`), and `TrajectoryChart` forecasts 72-hour baseline vs. post-intervention risk curves.
- **Patient-risk summaries:** Generates per-patient clinical summaries, SHAP-style driver explanations, and multi-patient shift-handoff briefings (`/api/cohort-briefing`).
- **Current gap:** Intake forms require all 6 vitals and 6 labs; there is no `"Not Measured / Missing"` state or statistical imputation for incomplete EHR records yet.

---

## Question 4
**Are the risk scores, calculations, probability values, model evaluation metrics (accuracy, precision, recall, and F1-score), and high-risk classifications mathematically correct and consistent with the underlying model?**

### Answer
**Cohort aggregations are mathematically accurate, but LLM scores lack deterministic post-validation and Model Performance metrics are currently static benchmarks.**
- **Live cohort math:** Cohort counts, tier breakdowns, mean risk scores, mean 24h deterioration probabilities, and mean early-warning lead times in `CohortTriageView.tsx` and `ModelPerformanceView.tsx` are computed deterministically from active patient records.
- **Score & classification consistency gap:** Risk predictions are generated by `gemini-4-hydrogen` with prompt rules aligning `riskTier` to `overallRiskScore` (`Critical >= 75`, `High 55–74`, `Moderate 30–54`, `Low < 30`). However, `server.ts` does not yet apply deterministic post-processing to force `riskTier` to match `overallRiskScore` or require `topRiskDrivers` weights to sum mathematically to the composite score.
- **Model evaluation metrics gap:** `ModelPerformanceView.tsx` currently displays **static reference benchmarks** (`AUROC 0.91`, `AUPRC 0.84`, `Sensitivity 88.4%`, `False Alarm Reduction -37%`, `Brier Score 0.082`, and fixed SVG ROC/Calibration curves). It does **not** yet calculate live **accuracy, precision, recall, or F1-score** because the database does not yet store ground-truth clinical outcome labels (e.g., confirmed ICU transfer or 30-day readmission events).

---

## Question 5
**Does Clarity Ward protect patient privacy, avoid discriminatory predictions based on sensitive characteristics, explain the limitations of AI-generated results, and clearly communicate that predictions are not medical diagnoses?**

### Answer
**Privacy isolation is strong; fairness guardrails and prominent non-diagnosis disclaimers need expansion.**
- **Patient privacy & security:** `firestore.rules` enforce a default-deny baseline, verified Google Auth (`email_verified == true`) for writes, strict single-owner isolation (`ownerId == request.auth.uid`) across all patient documents and subcollections, Master Gate parent checks, and terminal state locking (`Discharged` patients / `Completed` notes). `GEMINI_API_KEY` stays strictly server-side. (Note: production deployment with real PHI would additionally require institutional HIPAA controls such as a BAA, audit logging, and de-identification.)
- **Fairness & non-discrimination gap:** `age` and `sex` are included in risk prompts; `server.ts` does not yet include explicit anti-bias system instructions or subgroup disparity auditing in `ModelPerformanceView.tsx`.
- **AI limitations & non-diagnosis notice:** `ModelPerformanceView.tsx` includes a governance notice stating that predictions are *"decision-support aids requiring direct clinician verification and bedside evaluation before therapeutic action."* However, this notice is not yet prominently pinned across the `Cohort Triage`, `Patient Deep-Dive`, and `Risk Simulator` screens, nor does it explicitly detail AI limitations (probabilistic estimation, absence of physical exam/imaging context, and potential model drift).
