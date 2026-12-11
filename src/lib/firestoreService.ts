import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db } from './firebase';
import type {
  ClinicalNoteRecord,
  PatientRecord,
  PatientStatus,
  RiskAssessmentResult,
} from '../types/clinical';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || `id_${Date.now()}`;
}

export async function ensureClinicianProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || 'Attending Clinician').slice(0, 100),
        email: (user.email || 'clinician@hospital.org').slice(0, 160),
        department: 'Acute Care & Telemetry',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPatientsForClinician(uid: string): Promise<PatientRecord[]> {
  const path = 'patients';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<PatientRecord, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => b.overallRiskScore - a.overallRiskScore);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveNewPatientWithAssessment(
  uid: string,
  patientData: Omit<PatientRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'latestAssessment'>,
  assessment: RiskAssessmentResult
): Promise<string> {
  const patientId = sanitizeId(`pt_${patientData.mrn}_${Date.now()}`);
  const patientPath = `patients/${patientId}`;

  const payload = {
    ownerId: uid,
    mrn: patientData.mrn.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32),
    fullName: patientData.fullName.trim().slice(0, 100),
    age: clamp(patientData.age, 0, 125),
    sex: patientData.sex,
    ward: patientData.ward.trim().slice(0, 64),
    bed: patientData.bed.trim().slice(0, 24),
    primaryDiagnosis: patientData.primaryDiagnosis.trim().slice(0, 160),
    comorbidities: patientData.comorbidities.slice(0, 12).map((c) => c.slice(0, 80)),
    vitals: {
      hr: clamp(patientData.vitals.hr, 20, 260),
      sbp: clamp(patientData.vitals.sbp, 40, 280),
      dbp: clamp(patientData.vitals.dbp, 20, 180),
      spo2: clamp(patientData.vitals.spo2, 50, 100),
      rr: clamp(patientData.vitals.rr, 4, 70),
      tempC: clamp(patientData.vitals.tempC, 30, 43),
    },
    labs: {
      lactate: clamp(patientData.labs.lactate, 0, 30),
      wbc: clamp(patientData.labs.wbc, 0, 150),
      creatinine: clamp(patientData.labs.creatinine, 0, 25),
      bnp: clamp(patientData.labs.bnp, 0, 50000),
      hemoglobin: clamp(patientData.labs.hemoglobin, 2, 25),
      crp: clamp(patientData.labs.crp, 0, 600),
    },
    vitalsHistory: patientData.vitalsHistory.slice(0, 24),
    overallRiskScore: clamp(assessment.overallRiskScore, 0, 100),
    riskTier: assessment.riskTier,
    readmission30dProb: clamp(assessment.readmission30dProb, 0, 100),
    deterioration24hProb: clamp(assessment.deterioration24hProb, 0, 100),
    sepsisRiskProb: clamp(assessment.sepsisRiskProb, 0, 100),
    estimatedLeadTimeHours: clamp(assessment.estimatedLeadTimeHours, 0, 168),
    confidenceInterval: assessment.confidenceInterval.slice(0, 40),
    clinicalSummary: assessment.clinicalSummary.slice(0, 1200),
    status: patientData.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'patients', patientId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, patientPath);
  }

  await saveAssessmentSnapshot(uid, patientId, assessment);
  return patientId;
}

export async function saveAssessmentSnapshot(
  uid: string,
  patientId: string,
  assessment: RiskAssessmentResult
): Promise<string> {
  const assessmentId = sanitizeId(`asmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `patients/${patientId}/assessments/${assessmentId}`;

  try {
    await setDoc(doc(db, 'patients', patientId, 'assessments', assessmentId), {
      ownerId: uid,
      patientId,
      overallRiskScore: clamp(assessment.overallRiskScore, 0, 100),
      riskTier: assessment.riskTier,
      readmission30dProb: clamp(assessment.readmission30dProb, 0, 100),
      deterioration24hProb: clamp(assessment.deterioration24hProb, 0, 100),
      sepsisRiskProb: clamp(assessment.sepsisRiskProb, 0, 100),
      estimatedLeadTimeHours: clamp(assessment.estimatedLeadTimeHours, 0, 168),
      confidenceInterval: assessment.confidenceInterval.slice(0, 40),
      clinicalSummary: assessment.clinicalSummary.slice(0, 1200),
      topRiskDrivers: assessment.topRiskDrivers.slice(0, 8),
      recommendedInterventions: assessment.recommendedInterventions.slice(0, 8),
      trajectoryForecast: assessment.trajectoryForecast.slice(0, 8),
      createdAt: serverTimestamp(),
    });
    return assessmentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePatientRiskSnapshot(
  uid: string,
  patient: PatientRecord,
  assessment: RiskAssessmentResult
): Promise<void> {
  const path = `patients/${patient.id}`;
  const updatedHistory = [
    ...patient.vitalsHistory.slice(-23),
    {
      timeLabel: 'Now',
      hr: patient.vitals.hr,
      sbp: patient.vitals.sbp,
      spo2: patient.vitals.spo2,
      lactate: patient.labs.lactate,
      riskScore: clamp(assessment.overallRiskScore, 0, 100),
    },
  ];

  try {
    await updateDoc(doc(db, 'patients', patient.id), {
      vitals: patient.vitals,
      labs: patient.labs,
      vitalsHistory: updatedHistory,
      overallRiskScore: clamp(assessment.overallRiskScore, 0, 100),
      riskTier: assessment.riskTier,
      readmission30dProb: clamp(assessment.readmission30dProb, 0, 100),
      deterioration24hProb: clamp(assessment.deterioration24hProb, 0, 100),
      sepsisRiskProb: clamp(assessment.sepsisRiskProb, 0, 100),
      estimatedLeadTimeHours: clamp(assessment.estimatedLeadTimeHours, 0, 168),
      confidenceInterval: assessment.confidenceInterval.slice(0, 40),
      clinicalSummary: assessment.clinicalSummary.slice(0, 1200),
      status: patient.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await saveAssessmentSnapshot(uid, patient.id, assessment);
}

export async function updatePatientStatusInDb(
  patientId: string,
  status: PatientStatus
): Promise<void> {
  const path = `patients/${patientId}`;
  try {
    await updateDoc(doc(db, 'patients', patientId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function getTimestampMillis(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export async function fetchPatientAssessments(
  uid: string,
  patientId: string
): Promise<(RiskAssessmentResult & { id: string })[]> {
  const path = `patients/${patientId}/assessments`;
  try {
    const q = query(
      collection(db, 'patients', patientId, 'assessments'),
      where('ownerId', '==', uid),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as RiskAssessmentResult & { createdAt?: unknown }),
        id: d.id,
      }))
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPatientNotes(
  uid: string,
  patientId: string
): Promise<ClinicalNoteRecord[]> {
  const path = `patients/${patientId}/notes`;
  try {
    const q = query(
      collection(db, 'patients', patientId, 'notes'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<ClinicalNoteRecord, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createClinicalNote(
  uid: string,
  patientId: string,
  authorName: string,
  category: ClinicalNoteRecord['category'],
  content: string
): Promise<string> {
  const noteId = sanitizeId(`note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `patients/${patientId}/notes/${noteId}`;
  try {
    await setDoc(doc(db, 'patients', patientId, 'notes', noteId), {
      ownerId: uid,
      patientId,
      authorName: authorName.slice(0, 100),
      category,
      content: content.trim().slice(0, 1000),
      status: 'Open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return noteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function completeClinicalNote(patientId: string, noteId: string): Promise<void> {
  const path = `patients/${patientId}/notes/${noteId}`;
  try {
    await updateDoc(doc(db, 'patients', patientId, 'notes', noteId), {
      status: 'Completed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePatientRecord(patientId: string): Promise<void> {
  const path = `patients/${patientId}`;
  try {
    await deleteDoc(doc(db, 'patients', patientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
