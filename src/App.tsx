import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Plus,
  SlidersHorizontal,
  Stethoscope,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  completeClinicalNote,
  createClinicalNote,
  ensureClinicianProfile,
  fetchPatientAssessments,
  fetchPatientNotes,
  fetchPatientsForClinician,
  saveNewPatientWithAssessment,
  updatePatientRiskSnapshot,
  updatePatientStatusInDb,
} from './lib/firestoreService';
import { predictPatientRisk } from './lib/aiClient';
import { SAMPLE_COHORT, SAMPLE_NOTES } from './data/sampleCohort';
import type {
  ClinicalNoteRecord,
  NoteCategory,
  PatientRecord,
  PatientStatus,
  RiskAssessmentResult,
} from './types/clinical';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CohortTriageView } from './components/CohortTriageView';
import { PatientDeepDiveView } from './components/PatientDeepDiveView';
import { RiskSimulatorView } from './components/RiskSimulatorView';
import { ModelPerformanceView } from './components/ModelPerformanceView';

type ActiveTab = 'triage' | 'deep-dive' | 'simulator' | 'intake' | 'performance';

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [patients, setPatients] = useState<PatientRecord[]>(SAMPLE_COHORT);
  const [notesByPatient, setNotesByPatient] =
    useState<Record<string, ClinicalNoteRecord[]>>(SAMPLE_NOTES);
  const [loadingCohort, setLoadingCohort] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('triage');
  const [selectedPatientId, setSelectedPatientId] = useState<string>(SAMPLE_COHORT[0].id);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setLoadingCohort(true);
        setAuthError(null);
        try {
          await ensureClinicianProfile(nextUser);
          const dbPatients = await fetchPatientsForClinician(nextUser.uid);
          setPatients(dbPatients);
          setNotesByPatient({});
          if (dbPatients.length > 0) {
            setSelectedPatientId(dbPatients[0].id);
          }
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Unable to load workspace.');
        } finally {
          setLoadingCohort(false);
        }
      } else {
        setPatients(SAMPLE_COHORT);
        setNotesByPatient(SAMPLE_NOTES);
        setSelectedPatientId(SAMPLE_COHORT[0].id);
      }
    });
    return unsub;
  }, []);

  // Load subcollection details (latest assessment + notes) when viewing Patient Deep-Dive
  useEffect(() => {
    if (!authReady || !user || !selectedPatientId) return;
    if (activeTab !== 'deep-dive') return;

    const target = patients.find((p) => p.id === selectedPatientId);
    if (!target || target.ownerId === 'preview') return;

    let cancelled = false;
    (async () => {
      try {
        const [assessments, notes] = await Promise.all([
          target.latestAssessment
            ? Promise.resolve([])
            : fetchPatientAssessments(user.uid, selectedPatientId),
          fetchPatientNotes(user.uid, selectedPatientId),
        ]);
        if (cancelled) return;

        if (assessments.length > 0) {
          setPatients((prev) =>
            prev.map((p) =>
              p.id === selectedPatientId ? { ...p, latestAssessment: assessments[0] } : p
            )
          );
        }
        setNotesByPatient((prev) => ({ ...prev, [selectedPatientId]: notes }));
      } catch (err) {
        console.error('Error loading patient details:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, selectedPatientId, activeTab]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSeedSampleCohort = async () => {
    if (!user) return;
    setSeeding(true);
    setAuthError(null);
    try {
      for (const sample of SAMPLE_COHORT) {
        if (sample.latestAssessment) {
          await saveNewPatientWithAssessment(user.uid, sample, sample.latestAssessment);
        } else {
          const fallbackAssessment: RiskAssessmentResult = {
            overallRiskScore: sample.overallRiskScore,
            riskTier: sample.riskTier,
            readmission30dProb: sample.readmission30dProb,
            deterioration24hProb: sample.deterioration24hProb,
            sepsisRiskProb: sample.sepsisRiskProb,
            estimatedLeadTimeHours: sample.estimatedLeadTimeHours,
            confidenceInterval: sample.confidenceInterval,
            clinicalSummary: sample.clinicalSummary,
            topRiskDrivers: [],
            recommendedInterventions: [],
            trajectoryForecast: [],
          };
          await saveNewPatientWithAssessment(user.uid, sample, fallbackAssessment);
        }
      }
      const refreshed = await fetchPatientsForClinician(user.uid);
      setPatients(refreshed);
      if (refreshed.length > 0) {
        setSelectedPatientId(refreshed[0].id);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to load sample cohort.');
    } finally {
      setSeeding(false);
    }
  };

  const handleRerunAssessment = async (
    patient: PatientRecord
  ): Promise<RiskAssessmentResult> => {
    const assessment = await predictPatientRisk({
      age: patient.age,
      sex: patient.sex,
      ward: patient.ward,
      primaryDiagnosis: patient.primaryDiagnosis,
      comorbidities: patient.comorbidities,
      vitals: patient.vitals,
      labs: patient.labs,
    });

    if (user && patient.ownerId !== 'preview') {
      await updatePatientRiskSnapshot(user.uid, patient, assessment);
    }

    setPatients((prev) =>
      prev.map((p) =>
        p.id === patient.id
          ? {
              ...p,
              overallRiskScore: assessment.overallRiskScore,
              riskTier: assessment.riskTier,
              readmission30dProb: assessment.readmission30dProb,
              deterioration24hProb: assessment.deterioration24hProb,
              sepsisRiskProb: assessment.sepsisRiskProb,
              estimatedLeadTimeHours: assessment.estimatedLeadTimeHours,
              confidenceInterval: assessment.confidenceInterval,
              clinicalSummary: assessment.clinicalSummary,
              latestAssessment: assessment,
            }
          : p
      )
    );

    return assessment;
  };

  const handleChangeStatus = async (patientId: string, status: PatientStatus) => {
    if (user) {
      await updatePatientStatusInDb(patientId, status);
    }
    setPatients((prev) =>
      prev.map((p) => (p.id === patientId ? { ...p, status } : p))
    );
  };

  const handleAddNote = async (
    patientId: string,
    category: NoteCategory,
    content: string
  ) => {
    const authorName = user?.displayName || 'Attending Clinician';
    if (user) {
      await createClinicalNote(user.uid, patientId, authorName, category, content);
      const refreshedNotes = await fetchPatientNotes(user.uid, patientId);
      setNotesByPatient((prev) => ({ ...prev, [patientId]: refreshedNotes }));
    } else {
      const localNote: ClinicalNoteRecord = {
        id: `local-note-${Date.now()}`,
        ownerId: 'preview',
        patientId,
        authorName,
        category,
        content,
        status: 'Open',
      };
      setNotesByPatient((prev) => ({
        ...prev,
        [patientId]: [localNote, ...(prev[patientId] || [])],
      }));
    }
  };

  const handleCompleteNote = async (patientId: string, noteId: string) => {
    if (user) {
      await completeClinicalNote(patientId, noteId);
    }
    setNotesByPatient((prev) => ({
      ...prev,
      [patientId]: (prev[patientId] || []).map((n) =>
        n.id === noteId ? { ...n, status: 'Completed' } : n
      ),
    }));
  };

  const handleEnrollPatient = async (
    patientInput: Omit<
      PatientRecord,
      'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'latestAssessment'
    >,
    assessment: RiskAssessmentResult
  ) => {
    if (user) {
      const newId = await saveNewPatientWithAssessment(user.uid, patientInput, assessment);
      const refreshed = await fetchPatientsForClinician(user.uid);
      setPatients(refreshed);
      setSelectedPatientId(newId);
    } else {
      const newId = `local-pt-${Date.now()}`;
      const newRecord: PatientRecord = {
        ...patientInput,
        id: newId,
        ownerId: 'preview',
        latestAssessment: assessment,
      };
      setPatients((prev) => [newRecord, ...prev]);
      setSelectedPatientId(newId);
    }
    setActiveTab('deep-dive');
  };

  const selectedPatient =
    patients.find((p) => p.id === selectedPatientId) || patients[0] || null;

  const breadcrumbLabel =
    activeTab === 'triage'
      ? 'Ward Surveillance / Cohort Triage'
      : activeTab === 'deep-dive'
      ? `Ward Surveillance / ${selectedPatient?.fullName || 'Patient Deep-Dive'}`
      : activeTab === 'simulator'
      ? 'Predictive Modeling / What-If Simulator'
      : activeTab === 'intake'
      ? 'Predictive Modeling / New Patient Intake'
      : 'Validation / Model Performance';

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'triage', label: 'Cohort Triage', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'deep-dive', label: 'Patient Deep-Dive', icon: <Stethoscope className="w-4 h-4" /> },
    { id: 'simulator', label: 'Risk Simulator', icon: <SlidersHorizontal className="w-4 h-4" /> },
    { id: 'performance', label: 'Model Performance', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Sidebar (Desktop) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200">
          <Activity className="w-5 h-5 text-teal-700 shrink-0" />
          <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">
            ClarityWard
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active =
              activeTab === item.id || (item.id === 'simulator' && activeTab === 'intake');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          {user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Clinician'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {(user.displayName || 'C')[0]}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {user.displayName || 'Attending Clinician'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-500 leading-relaxed">
                Previewing sample ward data. Sign in to save patient cohorts and clinical notes.
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 w-64 bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display font-bold text-base text-slate-900">ClarityWard</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg ${
                    activeTab === item.id ? 'bg-teal-50 text-teal-800' : 'text-slate-600'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-200">
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in with Google
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-slate-700 truncate">
              {breadcrumbLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('intake')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Assess New Patient
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto">
          {authError && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
              {authError}
            </div>
          )}

          {!user && authReady && (
            <div className="mb-6 bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">Sample Clinical Preview</span> ·{' '}
                AI predictions and counterfactual simulations run live; sign in to persist cohorts and escalation logs.
              </div>
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google
              </button>
            </div>
          )}

          {activeTab === 'triage' && (
            <CohortTriageView
              patients={patients}
              loading={loadingCohort}
              isSignedIn={Boolean(user)}
              onSelectPatient={(id) => {
                setSelectedPatientId(id);
                setActiveTab('deep-dive');
              }}
              onOpenNewAssessment={() => setActiveTab('intake')}
              onOpenSimulator={(id) => {
                setSelectedPatientId(id);
                setActiveTab('simulator');
              }}
              onSeedSampleCohort={handleSeedSampleCohort}
              seeding={seeding}
            />
          )}

          {activeTab === 'deep-dive' && selectedPatient && (
            <PatientDeepDiveView
              patient={selectedPatient}
              notes={notesByPatient[selectedPatient.id] || []}
              isSignedIn={Boolean(user)}
              onBack={() => setActiveTab('triage')}
              onOpenSimulator={() => setActiveTab('simulator')}
              onRerunAssessment={handleRerunAssessment}
              onChangeStatus={handleChangeStatus}
              onAddNote={handleAddNote}
              onCompleteNote={handleCompleteNote}
            />
          )}

          {activeTab === 'deep-dive' && !selectedPatient && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm text-slate-600 mb-4">
                No patient selected. Enroll a patient or load the sample cohort from Triage.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('triage')}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg"
              >
                Go to Cohort Triage
              </button>
            </div>
          )}

          {(activeTab === 'simulator' || activeTab === 'intake') && (
            <RiskSimulatorView
              initialMode={activeTab === 'intake' ? 'intake' : 'simulate'}
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatientId={setSelectedPatientId}
              onEnrollPatient={handleEnrollPatient}
            />
          )}

          {activeTab === 'performance' && <ModelPerformanceView patients={patients} />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
