import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CircleHelp, ExternalLink, Upload, X } from '../icons';
import { importData } from '../utils/storage';
import { useToast } from './Toast';

const steps = [
  {
    title: 'Welcome to eSIMS',
    description: 'Before you can use the workspace, you must complete this short setup guide for your classes and grading workflow.',
    action: 'Required setup: academic year, course, section, then grading criteria.',
  },
  {
    title: 'Set up your workspace',
    description: 'Create an academic year first, then add your courses and sections. These records are required before you can manage students or grades.',
    action: 'Required order: Academic Years → Courses → Sections → Students.',
  },
  {
    title: 'Record and review grades',
    description: 'After the workspace structure is ready, configure your grading criteria and then record assessments and attendance.',
    action: 'Required before grading: confirm categories and weights in Grading Setup.',
  },
  {
    title: 'Monitor your classes',
    description: 'Use the dashboard, analytics, leaderboard, class records, and schedule to review progress and plan your work.',
    action: 'You can reopen this guide anytime with the help button in the top bar.',
  },
];

function getStorageKey(user) {
  const id = typeof user === 'string' ? user : (user?.id || user?.email || 'default');
  return `esims-onboarding-complete:${id}`;
}

function checkIsOnboardingCompleted(user) {
  try {
    const key = getStorageKey(user);
    if (localStorage.getItem(key) === 'true') return true;
    if (localStorage.getItem('esims-onboarding-complete:global') === 'true') return true;
    return false;
  } catch {
    return false;
  }
}

function saveOnboardingCompleted(user) {
  try {
    const key = getStorageKey(user);
    localStorage.setItem(key, 'true');
    localStorage.setItem('esims-onboarding-complete:global', 'true');
  } catch (e) {
    console.error('Failed to save onboarding completion', e);
  }
}

export default function OnboardingWalkthrough({ user }) {
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [hasCompleted, setHasCompleted] = useState(() => checkIsOnboardingCompleted(user));
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);
  const { data, gradingSystems, replaceAllData, serverDataLoaded } = useData();
  const { addToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const setupItems = useMemo(() => [
    { label: 'Academic year and semester', ready: (data.academicYears || []).length > 0 && (data.semesters || []).length > 0, path: '/academic-years' },
    { label: 'Course', ready: (data.courses || []).length > 0, path: '/courses' },
    { label: 'Section', ready: (data.sections || []).length > 0, path: '/courses' },
    { label: 'Grading setup', ready: (gradingSystems || []).length > 0, path: '/grading-settings' },
  ], [data.academicYears, data.courses, data.sections, data.semesters, gradingSystems]);

  const setupComplete = setupItems.every((item) => item.ready);
  const nextSetup = setupItems.find((item) => !item.ready);
  const isSetupRoute = ['/academic-years', '/courses', '/grading-settings'].some((path) => location.pathname.startsWith(path));

  // Sync completion and handle opening
  useEffect(() => {
    // 1. If already marked complete in storage, keep closed
    if (checkIsOnboardingCompleted(user)) {
      setHasCompleted(true);
      setOpen(false);
      return;
    }

    // 2. Wait until server data has finished loading before evaluating setup
    if (!serverDataLoaded) {
      return;
    }

    // 3. If server data loaded and all setup items already exist in database,
    // mark complete automatically and do not open
    if (setupComplete) {
      saveOnboardingCompleted(user);
      setHasCompleted(true);
      setOpen(false);
      return;
    }

    // 4. Truly empty workspace and not already on setup route -> open guide
    if (!isSetupRoute) {
      setOpen(true);
    } else {
      setOpen(false);
    }
  }, [serverDataLoaded, setupComplete, isSetupRoute, user]);

  // Listener for manual opening via the top-bar help button
  useEffect(() => {
    const openGuide = () => {
      setStepIndex(0);
      setOpen(true);
    };
    document.addEventListener('open-onboarding', openGuide);
    return () => document.removeEventListener('open-onboarding', openGuide);
  }, []);

  const handleClose = () => {
    saveOnboardingCompleted(user);
    setHasCompleted(true);
    setOpen(false);
    setStepIndex(0);
  };

  const openSetupPage = (path) => {
    setOpen(false);
    navigate(path);
  };

  const handleBackupImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const importedData = await importData(file);
      await replaceAllData(importedData);
      const backupComplete = (importedData.academicYears || []).length > 0
        && (importedData.semesters || []).length > 0
        && (importedData.courses || []).length > 0
        && (importedData.sections || []).length > 0
        && (importedData.gradingSystems || []).length > 0;
      if (backupComplete) {
        handleClose();
      }
      addToast(backupComplete ? 'Backup restored. Your workspace setup is complete.' : 'Backup restored, but it does not contain all required setup records.', backupComplete ? 'success' : 'warning');
    } catch (error) {
      addToast(`Backup import failed: ${error.message}`, 'error');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const currentStep = steps[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;

  return (
    <>
      {open && createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
          <div className="modal-backdrop fixed inset-0 animate-backdrop-in" onClick={handleClose} />
          <div className="modal-surface relative z-10 my-4 max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-[20px] animate-scale-in">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <CircleHelp className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                Quick setup guide
              </div>
              <button type="button" onClick={handleClose} className="btn-icon-sm" aria-label="Close setup guide" title="Close setup guide">
                <X className="h-4 w-4" />
              </button>
            </div>

            {hasCompleted && setupComplete ? (
              <div className="p-8 text-center sm:p-10">
                <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
                <h2 id="onboarding-title" className="mt-4 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">Setup completed</h2>
                <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-300">Your workspace is ready to use. You can now manage courses, sections, students, grading, schedules, and reports.</p>
                <button type="button" onClick={handleClose} className="btn-primary mt-6">Continue to workspace</button>
              </div>
            ) : (
              <div className="p-5 sm:p-6">
                <div className="mb-5 flex items-center gap-1.5" aria-label={`Step ${stepIndex + 1} of ${steps.length}`}>
                  {steps.map((item, index) => <span key={item.title} className={`h-1.5 flex-1 rounded-full ${index <= stepIndex ? 'bg-teal-600 dark:bg-teal-400' : 'bg-slate-200 dark:bg-slate-700'}`} />)}
                </div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal-700 dark:text-teal-400">Step {stepIndex + 1} of {steps.length}</p>
                <h2 id="onboarding-title" className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">{currentStep.title}</h2>
                <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{currentStep.description}</p>
                <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm font-medium leading-5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">{currentStep.action}</div>

                {!hasCompleted && nextSetup && nextSetup.label !== 'Grading setup' && (
                  <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Choose an item below to open its detailed setup page.</p>
                )}

                {!hasCompleted && stepIndex === 0 && (
                  <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/70 p-3 dark:border-teal-900/60 dark:bg-teal-950/20">
                    <div className="flex items-start gap-3">
                      <Upload className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-teal-900 dark:text-teal-200">Returning user?</p>
                        <p className="mt-1 text-xs leading-5 text-teal-800/80 dark:text-teal-300/80">Restore an exported JSON backup to skip the manual setup steps.</p>
                        <label className={`mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-teal-800 hover:underline dark:text-teal-300 ${importing ? 'pointer-events-none opacity-60' : ''}`}>
                          <Upload className="h-3.5 w-3.5" />
                          {importing ? 'Restoring backup...' : 'Import backup'}
                          <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleBackupImport} className="sr-only" disabled={importing} />
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {!hasCompleted && (
                  <div className="mt-4 space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Required before access</p>
                    {setupItems.map((item) => (
                      <div key={item.label} className="flex items-center justify-between gap-3 text-sm">
                        <span className={item.ready ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}>{item.ready ? '✓' : '○'} {item.label}</span>
                        {!item.ready && <button type="button" onClick={() => openSetupPage(item.path)} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">Open <ExternalLink className="h-3 w-3" /></button>}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-6 flex items-center justify-between gap-3">
                  <button type="button" onClick={handleClose} className="text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                    Dismiss guide
                  </button>
                  <div className="ml-auto flex items-center gap-2">
                    {stepIndex > 0 && <button type="button" onClick={() => setStepIndex((index) => index - 1)} className="btn-secondary inline-flex items-center gap-2"><ArrowLeft className="h-4 w-4" /> Back</button>}
                    <button type="button" disabled={isLastStep && !setupComplete} onClick={() => isLastStep ? handleClose() : setStepIndex((index) => index + 1)} className="btn-primary inline-flex items-center gap-2">
                      {isLastStep ? <><Check className="h-4 w-4" /> {setupComplete ? 'Finish required setup' : 'Complete setup first'}</> : <>Next <ArrowRight className="h-4 w-4" /></>}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
