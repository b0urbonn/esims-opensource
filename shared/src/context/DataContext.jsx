import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createEmptyData } from '../utils/storage';
import { generateId } from '../utils/helpers';
import { appendLogEntry, clearLocalActivityLog, loadLocalActivityLog, pruneActivityLog } from '../utils/activityLog';
import {
  ENTITY_META,
  createTrashEntry,
  loadRecycleBin,
  pruneRecycleBin,
  saveRecycleBin,
} from '../utils/recycleBin';
import { useToast } from '../components/Toast';
import { useAuth } from './AuthContext';
import {
  loadDiskRecycleBin,
  loadLocalWorkspace,
  saveDiskRecycleBin,
  saveLocalWorkspace,
} from '../utils/desktopStorage';
import {
  DEFAULT_GRADE_WEIGHTS,
  upgradeDefaultCategories,
  DEFAULT_GRADING_CATEGORIES,
  getGradingScale,
  normalizeGradeWeights,
  leafCategories,
  normalizeGradingCategories,
} from '../utils/gradeComputation';
import { withScore, keepPasses } from '../utils/scoring';
import * as archive from '../utils/archive';
import { guardArchivedWrites } from '../utils/archive';

const DataContext = createContext(null);

const PARENT_TO_CHILD_TABLES = [
  ['academic_years', 'academicYears'],
  ['semesters', 'semesters'],
  ['courses', 'courses'],
  ['sections', 'sections'],
  ['personal_schedules', 'personalSchedules'],
  ['students', 'students'],
  ['attendance_records', 'attendanceRecords'],
  ['written_assessments', 'writtenAssessments'],
  ['performance_activities', 'performanceActivities'],
  ['major_exams', 'majorExams'],
  ['custom_assessments', 'customAssessments'],
];

const CHILD_TO_PARENT_TABLES = [...PARENT_TO_CHILD_TABLES].reverse();
const MAX_HISTORY_STEPS = 30;

// eslint-disable-next-line react-refresh/only-export-components
export function deduplicateAttendanceRecords(records) {
  if (!Array.isArray(records) || records.length === 0) return { deduplicated: [], duplicatesToDelete: [] };
  const map = new Map();
  const duplicatesToDelete = [];

  for (const record of records) {
    if (!record.sectionId || !record.date) continue;
    const key = `${record.sectionId}___${record.date}`;
    if (!map.has(key)) {
      map.set(key, record);
    } else {
      const existing = map.get(key);
      const existingCount = Object.keys(existing.records || {}).length;
      const currentCount = Object.keys(record.records || {}).length;

      const keeper = existingCount >= currentCount ? existing : record;
      const discarded = existingCount >= currentCount ? record : existing;

      const mergedRecords = { ...(discarded.records || {}), ...(keeper.records || {}) };
      const entriesMap = new Map((discarded.entries || []).map(e => [e.studentId, e.status]));
      (keeper.entries || []).forEach(e => entriesMap.set(e.studentId, e.status));
      Object.entries(mergedRecords).forEach(([sId, stat]) => entriesMap.set(sId, stat));
      const mergedEntries = Array.from(entriesMap.entries()).map(([studentId, status]) => ({ studentId, status }));

      map.set(key, { ...keeper, records: mergedRecords, entries: mergedEntries });
      if (discarded.id) {
        duplicatesToDelete.push(discarded.id);
      }
    }
  }

  return { deduplicated: Array.from(map.values()), duplicatesToDelete };
}

const dropFrozenGrading = (data, semesterIds) => ({
  ...data,
  courses: (data.courses || []).map((course) => {
    if (!course.frozenGrading || !semesterIds.includes(course.semesterId) || archive.isCourseArchived(data, course.id)) return course;
    const next = { ...course };
    delete next.frozenGrading;
    return next;
  }),
});

const buildGradeSettings = (categories) => {
  const sourceCategories = categories?.categories || categories;
  const itemWeighting = categories?.itemWeighting === 'points' ? 'points' : 'equal';
  const normalized = normalizeGradingCategories(sourceCategories);
  const sourceWeights = leafCategories(normalized).reduce((weights, category) => {
    if (category.source === 'written') weights.written = category.weight;
    if (category.source === 'activities') weights.activities = category.weight;
    if (category.source === 'attendance') weights.attendance = category.weight;
    if (category.source === 'majorExams') weights.majorExams = category.weight;
    return weights;
  }, { written: 0, activities: 0, attendance: 0, majorExams: 0 });
  const sourceTotal = sourceWeights.written + sourceWeights.activities + sourceWeights.attendance + sourceWeights.majorExams;
  sourceWeights.written += Math.max(0, 100 - sourceTotal);
  return { ...sourceWeights, categories: normalized, scale: getGradingScale(normalized), itemWeighting };
};

const normalizeGradingSystems = (systems, fallbackCategories = DEFAULT_GRADING_CATEGORIES) => {
  const source = Array.isArray(systems) && systems.length > 0
    ? systems
    : [{ id: 'default', name: 'Default grading system', description: 'Used by courses without a custom assignment.', categories: fallbackCategories }];
  const normalized = source.map((system, index) => ({
    id: String(system.id || (index === 0 ? 'default' : generateId())),
    name: String(system.name || (index === 0 ? 'Default grading system' : `Grading system ${index + 1}`)),
    description: String(system.description || ''),
    categories: normalizeGradingCategories(
      system.id === 'default' ? upgradeDefaultCategories(system.categories || fallbackCategories) : system.categories || fallbackCategories,
    ),
    itemWeighting: system.itemWeighting === 'points' ? 'points' : 'equal',
    createdAt: system.createdAt || new Date().toISOString(),
    updatedAt: system.updatedAt || new Date().toISOString(),
  }));
  if (!normalized.some((system) => system.id === 'default')) {
    normalized.unshift({
      id: 'default',
      name: 'Default grading system',
      description: 'Used by courses without a custom assignment.',
      categories: normalizeGradingCategories(fallbackCategories),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
  return normalized;
};

export function DataProvider({ children }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [data, setData] = useState(() => ({ ...createEmptyData(), activityLog: loadLocalActivityLog() }));
  const [gradingCategories, setGradingCategories] = useState(() => normalizeGradingCategories(DEFAULT_GRADING_CATEGORIES));
  const [gradeSettings, setGradeSettings] = useState(() => ({
    ...DEFAULT_GRADE_WEIGHTS,
    categories: normalizeGradingCategories(DEFAULT_GRADING_CATEGORIES),
  }));
  const [gradingSystems, setGradingSystems] = useState(() => normalizeGradingSystems());
  const [syncStatus, setSyncStatus] = useState('local'); // 'local' | 'saving' | 'error'
  const saveFailedRef = useRef(false);
  const [lastSyncTime, setLastSyncTime] = useState(null);
  const [serverDataLoaded, setServerDataLoaded] = useState(false);
  const [recycleBin, setRecycleBin] = useState(() => loadRecycleBin(user?.id));
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [isApplyingHistory, setIsApplyingHistory] = useState(false);
  const dataRef = useRef(data);
  const recycleBinRef = useRef(recycleBin);
  const undoStackRef = useRef(undoStack);
  const redoStackRef = useRef(redoStack);
  const isApplyingHistoryRef = useRef(false);
  const localHydratedRef = useRef(false);
  const localSaveTimeoutRef = useRef(null);
  const savePendingRef = useRef(false);

  useEffect(() => {
    recycleBinRef.current = recycleBin;
  }, [recycleBin]);

  useEffect(() => {
    undoStackRef.current = undoStack;
  }, [undoStack]);

  useEffect(() => {
    redoStackRef.current = redoStack;
  }, [redoStack]);

  useEffect(() => {
    dataRef.current = data;
    if (!localHydratedRef.current) return;

    if (localSaveTimeoutRef.current) {
      clearTimeout(localSaveTimeoutRef.current);
    }

    savePendingRef.current = true;
    localSaveTimeoutRef.current = setTimeout(() => {
      savePendingRef.current = false;
      setSyncStatus('saving');
      saveLocalWorkspace(dataRef.current, user?.id || 'local-desktop-user')
        .then((res) => {
          if (!res?.ok) throw new Error('The workspace was not written.');
          setLastSyncTime(new Date());
          saveFailedRef.current = false;
          setSyncStatus('local');
        })
        .catch((err) => {
          console.error('[eSIMS Desktop] Local disk save failed:', err);
          setSyncStatus('error');
          if (!saveFailedRef.current) {
            const reason = String(err.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
            addToast(`Not saved: ${reason} Export a backup from Import, Export & Backups.`, 'error');
          }
          saveFailedRef.current = true;
        });
    }, 200);

    return () => {
      if (localSaveTimeoutRef.current) {
        clearTimeout(localSaveTimeoutRef.current);
      }
    };
  }, [data, user?.id]);

  // Closing or reloading the window must not drop an edit still waiting on the save debounce.
  useEffect(() => {
    const flushPendingSave = () => {
      if (!savePendingRef.current) return;
      savePendingRef.current = false;
      clearTimeout(localSaveTimeoutRef.current);
      saveLocalWorkspace(dataRef.current, user?.id || 'local-desktop-user')
        .catch((err) => console.error('[eSIMS Desktop] Final save failed:', err));
    };
    window.addEventListener('beforeunload', flushPendingSave);
    return () => window.removeEventListener('beforeunload', flushPendingSave);
  }, [user?.id]);

  const applyGradingSystems = useCallback((systems) => {
    const normalizedSystems = normalizeGradingSystems(systems);
    const defaultSystem = normalizedSystems.find((system) => system.id === 'default') || normalizedSystems[0];
    const settings = buildGradeSettings(defaultSystem);
    setGradingSystems(normalizedSystems);
    setGradingCategories(settings.categories);
    setGradeSettings(settings);
    setData((previous) => ({ ...previous, gradingSystems: normalizedSystems, gradingCategories: settings.categories }));
    return normalizedSystems;
  }, []);

  const updateGradingSystem = useCallback(async (id, updates) => {
    const current = gradingSystems.find((system) => system.id === id);
    if (!current) throw new Error('Grading system not found.');
    const categories = updates.categories || current.categories;
    const total = normalizeGradingCategories(categories).reduce((sum, category) => sum + category.weight, 0);
    if (Math.abs(total - 100) > 0.0001) {
      throw new Error('Grading category percentages must total exactly 100%.');
    }
    const nextSystems = gradingSystems.map((system) => system.id === id ? {
      ...system,
      ...updates,
      categories: normalizeGradingCategories(categories),
      itemWeighting: updates.itemWeighting === 'points' ? 'points' : (updates.itemWeighting || system.itemWeighting || 'equal'),
      updatedAt: new Date().toISOString(),
    } : system);
    // Archived courses are view-only, so editing a grading system must not re-grade them.
    setData((previous) => ({
      ...previous,
      courses: (previous.courses || []).map((course) => (
        !course.frozenGrading && (course.gradingSystemId || 'default') === id && archive.isCourseArchived(previous, course.id)
          ? { ...course, frozenGrading: { categories: current.categories, itemWeighting: current.itemWeighting } }
          : course
      )),
    }));
    applyGradingSystems(nextSystems);
    return nextSystems.find((system) => system.id === id);
  }, [applyGradingSystems, gradingSystems]);

  const createGradingSystem = useCallback(async ({ name, description = '', categories = DEFAULT_GRADING_CATEGORIES }) => {
    const normalizedCategories = normalizeGradingCategories(categories);
    const total = normalizedCategories.reduce((sum, category) => sum + category.weight, 0);
    if (!name?.trim()) throw new Error('Give the grading system a name.');
    if (Math.abs(total - 100) > 0.0001) throw new Error('Grading category percentages must total exactly 100%.');
    const system = {
      id: generateId(),
      name: name.trim(),
      description: description.trim(),
      categories: normalizedCategories,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const nextSystems = [...gradingSystems, system];
    applyGradingSystems(nextSystems);
    return system;
  }, [applyGradingSystems, gradingSystems]);

  const deleteGradingSystem = useCallback(async (id) => {
    if (id === 'default') throw new Error('The default grading system cannot be deleted.');
    if (data.courses.some((course) => course.gradingSystemId === id)) {
      throw new Error('This grading system is assigned to a course. Reassign that course before deleting it.');
    }
    const nextSystems = gradingSystems.filter((system) => system.id !== id);
    applyGradingSystems(nextSystems);
  }, [applyGradingSystems, data.courses, gradingSystems]);

  const reorderGradingSystems = useCallback(async (orderedSystems) => {
    const nextSystems = normalizeGradingSystems(orderedSystems);
    applyGradingSystems(nextSystems);
  }, [applyGradingSystems]);

  const updateGradingCategories = useCallback(async (categories) => {
    const normalizedCategories = normalizeGradingCategories(categories);
    const total = normalizedCategories.reduce((sum, category) => sum + category.weight, 0);
    if (Math.abs(total - 100) > 0.0001) {
      throw new Error('Grading category percentages must total exactly 100%.');
    }
    const defaultSystem = gradingSystems.find((system) => system.id === 'default') || gradingSystems[0];
    await updateGradingSystem(defaultSystem.id, { categories: normalizedCategories });
    return normalizedCategories;
  }, [gradingSystems, updateGradingSystem]);

  const updateGradeSettings = useCallback(async (weights) => {
    const categories = weights.categories || normalizeGradingCategories(DEFAULT_GRADING_CATEGORIES).map((category) => ({
      ...category,
      weight: weights[category.source] ?? category.weight,
    }));
    await updateGradingCategories(categories);
    return normalizeGradeWeights({ ...weights, categories });
  }, [updateGradingCategories]);

  useEffect(() => {
    let active = true;
    localHydratedRef.current = false;

    async function hydrateLocalFirst() {
      const accountId = user?.id || 'local-desktop-user';
      const [localResult, diskTrash] = await Promise.all([
        loadLocalWorkspace(accountId),
        loadDiskRecycleBin(),
      ]);
      if (!active) return;

      setUndoStack([]);
      setRedoStack([]);
      if (Array.isArray(diskTrash) && diskTrash.length > 0) {
        const mergedTrash = pruneRecycleBin(diskTrash);
        saveRecycleBin(accountId, mergedTrash);
        setRecycleBin(mergedTrash);
      } else {
        setRecycleBin(loadRecycleBin(accountId));
      }

      const localData = localResult?.data || createEmptyData();
      const restoredSystems = normalizeGradingSystems(
        localData.gradingSystems,
        localData.gradingCategories || DEFAULT_GRADING_CATEGORIES
      );
      const defaultSystem = restoredSystems.find((system) => system.id === 'default') || restoredSystems[0];
      const settings = buildGradeSettings(defaultSystem);

      const hydratedAttendance = Array.isArray(localData.attendanceRecords) && localData.attendanceRecords.length > 0
        ? deduplicateAttendanceRecords(localData.attendanceRecords).deduplicated
        : [];

      setGradingSystems(restoredSystems);
      setGradingCategories(settings.categories);
      setGradeSettings(settings);
      setData({
        ...createEmptyData(),
        ...localData,
        attendanceRecords: hydratedAttendance,
        gradingSystems: restoredSystems,
        gradingCategories: settings.categories,
        activityLog: pruneActivityLog([...(localData.activityLog || []), ...loadLocalActivityLog()]),
      });

      localHydratedRef.current = true;
      setSyncStatus('local');
      if (localResult?.updatedAt) {
        setLastSyncTime(new Date(localResult.updatedAt));
      }
      setServerDataLoaded(true);

      if (localResult?.corruptedPath) {
        addToast(
          `Your workspace file was damaged. A copy was kept at ${localResult.corruptedPath}. Check your data, and restore a snapshot from Import, Export & Backups if anything is missing.`,
          'error',
          30000
        );
      }
    }

    hydrateLocalFirst();

    return () => {
      active = false;
    };
  }, [user?.id, addToast]);

  const refreshData = useCallback(async () => {
    // Reload directly from local Mac disk storage
    const localResult = await loadLocalWorkspace(user?.id || 'local-desktop-user');
    if (localResult?.data) {
      const restoredSystems = normalizeGradingSystems(
        localResult.data.gradingSystems,
        localResult.data.gradingCategories || DEFAULT_GRADING_CATEGORIES
      );
      applyGradingSystems(restoredSystems);
      setData({
        ...createEmptyData(),
        ...localResult.data,
        gradingSystems: restoredSystems,
      });
      setSyncStatus('local');
      setLastSyncTime(new Date());
      return true;
    }

    setSyncStatus('local');
    return true;
  }, [applyGradingSystems, user?.id]);

  // Safe data structure (spread raw data first so normalized fields always win)
  const safeData = useMemo(
    () => ({
      ...data,
      academicYears: data.academicYears || [],
      semesters: data.semesters || [],
      courses: data.courses || [],
      sections: (data.sections || []).map((s) => ({ ...s })),
      personalSchedules: (data.personalSchedules || []).map((schedule) => ({ ...schedule })),
      students: data.students || [],
      attendanceRecords: data.attendanceRecords || [],
      writtenAssessments: (data.writtenAssessments || []).map((a) => ({ locked: false, ...a })),
      performanceActivities: (data.performanceActivities || []).map((a) => ({ locked: false, ...a })),
      majorExams: (data.majorExams || []).map((a) => ({ locked: false, ...a })),
      customAssessments: (data.customAssessments || []).map((a) => ({ locked: false, ...a })),
      gradingSystems: normalizeGradingSystems(data.gradingSystems, data.gradingCategories || DEFAULT_GRADING_CATEGORIES),
      activityLog: data.activityLog || [],
    }),
    [data]
  );

  // Log an activity
  const logActivity = useCallback((action, detail = '') => {
    const entryId = generateId();
    const timestamp = new Date().toISOString();
    const entry = { id: entryId, action: String(action || 'Action'), detail: String(detail || ''), timestamp };
    setData((prev) => appendLogEntry(prev, action, detail));
    return entry;
  }, []);

  // Clear activity log
  const clearLog = useCallback(() => {
    setData((prev) => ({ ...prev, activityLog: [] }));
    clearLocalActivityLog();
  }, []);

  const updateData = useCallback((updater) => {
    setData((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      return { ...prev, ...next };
    });
  }, []);

  // ══════════════════════════════════════════════════════════════════════════
  // RECYCLE BIN (30-DAY RETENTION) + GLOBAL UNDO / REDO ENGINE
  // ══════════════════════════════════════════════════════════════════════════

  const addTrashEntry = useCallback((entry) => {
    if (!entry) return;
    setRecycleBin((prev) => {
      const next = saveRecycleBin(user?.id, [entry, ...prev.filter((item) => item.id !== entry.id)]);
      recycleBinRef.current = next;
      saveDiskRecycleBin(next);
      return next;
    });
  }, [user?.id]);

  const removeTrashEntry = useCallback((trashId) => {
    if (!trashId) return;
    setRecycleBin((prev) => {
      const next = saveRecycleBin(user?.id, prev.filter((item) => item.id !== trashId));
      recycleBinRef.current = next;
      saveDiskRecycleBin(next);
      return next;
    });
  }, [user?.id]);

  const pushHistory = useCallback((entry) => {
    if (!entry || isApplyingHistoryRef.current) return;
    setUndoStack((prev) => {
      const next = [...prev, { id: generateId(), ...entry }].slice(-MAX_HISTORY_STEPS);
      undoStackRef.current = next;
      return next;
    });
    setRedoStack([]);
    redoStackRef.current = [];
  }, []);

  const applyHistoryPatch = useCallback(async (patch, logAction = null, logDetail = '') => {
    if (!patch) return true;
    const upsertMap = patch.upsert || {};
    const deleteMap = patch.deleteIds || {};

    const applyPatch = (base) => {
      const next = { ...base };

      // Apply upserts in parent-to-child order
      PARENT_TO_CHILD_TABLES.forEach(([, clientKey]) => {
        const rows = upsertMap[clientKey];
        if (!Array.isArray(rows) || rows.length === 0) return;
        const currentList = next[clientKey] || [];
        const byId = new Map(currentList.map((item) => [item.id, item]));
        rows.forEach((row) => {
          if (row?.id) byId.set(row.id, row);
        });
        next[clientKey] = Array.from(byId.values());
      });

      // Apply deletes in child-to-parent order
      CHILD_TO_PARENT_TABLES.forEach(([, clientKey]) => {
        const ids = deleteMap[clientKey];
        if (!Array.isArray(ids) || ids.length === 0) return;
        const idSet = new Set(ids);
        next[clientKey] = (next[clientKey] || []).filter((item) => !idSet.has(item.id));
      });
      return next;
    };

    // 1. Apply to dataRef right away (callers may chain restores), then to state
    dataRef.current = applyPatch(dataRef.current);
    setData((prev) => {
      let next = applyPatch(prev);
      if (logAction) {
        next = appendLogEntry(next, logAction, logDetail);
      }
      dataRef.current = next;
      return next;
    });

    // 2. Sync recycle bin entry side-effects if any
    if (patch.addTrashEntry) {
      addTrashEntry(patch.addTrashEntry);
    }
    if (patch.removeTrashId) {
      removeTrashEntry(patch.removeTrashId);
    }

    return true;
  }, [addTrashEntry, removeTrashEntry]);

  const undo = useCallback(async () => {
    const stack = undoStackRef.current;
    if (stack.length === 0 || isApplyingHistoryRef.current) return false;

    const entry = stack[stack.length - 1];
    const nextUndo = stack.slice(0, -1);
    undoStackRef.current = nextUndo;
    setUndoStack(nextUndo);

    isApplyingHistoryRef.current = true;
    setIsApplyingHistory(true);
    try {
      await applyHistoryPatch(entry.undoPatch, 'Undo', entry.label);
      setRedoStack((prev) => {
        const next = [...prev, entry].slice(-MAX_HISTORY_STEPS);
        redoStackRef.current = next;
        return next;
      });
      addToast(`Undid: ${entry.label}`, 'info', 2800);
      return true;
    } finally {
      isApplyingHistoryRef.current = false;
      setIsApplyingHistory(false);
    }
  }, [applyHistoryPatch, addToast]);

  const redo = useCallback(async () => {
    const stack = redoStackRef.current;
    if (stack.length === 0 || isApplyingHistoryRef.current) return false;

    const entry = stack[stack.length - 1];
    const nextRedo = stack.slice(0, -1);
    redoStackRef.current = nextRedo;
    setRedoStack(nextRedo);

    isApplyingHistoryRef.current = true;
    setIsApplyingHistory(true);
    try {
      await applyHistoryPatch(entry.redoPatch, 'Redo', entry.label);
      setUndoStack((prev) => {
        const next = [...prev, entry].slice(-MAX_HISTORY_STEPS);
        undoStackRef.current = next;
        return next;
      });
      addToast(`Redid: ${entry.label}`, 'info', 2800);
      return true;
    } finally {
      isApplyingHistoryRef.current = false;
      setIsApplyingHistory(false);
    }
  }, [applyHistoryPatch, addToast]);

  const buildRestoreUpsertFromTrash = useCallback((entry, currentData) => {
    const snap = entry?.snapshot || {};
    const upsert = {};
    PARENT_TO_CHILD_TABLES.forEach(([, clientKey]) => {
      if (Array.isArray(snap[clientKey]) && snap[clientKey].length > 0) {
        upsert[clientKey] = [...snap[clientKey]];
      }
    });

    // If restoring a deleted student, merge their saved attendance & scores back into current section records
    if (entry.entityType === 'student' && snap.studentPatches && snap.students?.[0]) {
      const studentId = snap.students[0].id;
      const sp = snap.studentPatches;

      if (Array.isArray(sp.attendance) && sp.attendance.length > 0) {
        const updatedAttendance = [];
        sp.attendance.forEach(({ recordId, status }) => {
          const rec = (currentData.attendanceRecords || []).find((a) => a.id === recordId);
          if (!rec) return;
          const nextRecords = { ...(rec.records || {}), [studentId]: status };
          const entriesMap = new Map((rec.entries || []).map((e) => [e.studentId, e.status]));
          entriesMap.set(studentId, status);
          updatedAttendance.push({
            ...rec,
            records: nextRecords,
            entries: Array.from(entriesMap.entries()).map(([sId, stat]) => ({ studentId: sId, status: stat })),
          });
        });
        if (updatedAttendance.length > 0) upsert.attendanceRecords = updatedAttendance;
      }

      const mergeAssessmentScores = (listKey, patchList) => {
        if (!Array.isArray(patchList) || patchList.length === 0) return;
        const updated = [];
        patchList.forEach(({ assessmentId, score, entry }) => {
          const item = (currentData[listKey] || []).find((a) => a.id === assessmentId);
          if (!item) return;
          const scores = item.scores || [];
          const hasExisting = scores.some((s) => s.studentId === studentId);
          const nextScores = hasExisting
            ? scores.map((s) => (s.studentId === studentId ? entry || { ...s, score } : s))
            : [...scores, entry || { studentId, score }];
          updated.push({ ...item, scores: nextScores });
        });
        if (updated.length > 0) upsert[listKey] = updated;
      };

      mergeAssessmentScores('writtenAssessments', sp.written);
      mergeAssessmentScores('performanceActivities', sp.activities);
      mergeAssessmentScores('majorExams', sp.majorExams);
      mergeAssessmentScores('customAssessments', sp.custom);
    }

    return upsert;
  }, []);

  const checkMissingParentForRestore = useCallback((entry, currentData) => {
    const snap = entry?.snapshot || {};
    if (entry.entityType === 'semester') {
      const sem = snap.semesters?.[0];
      const hasParent = !sem?.academicYearId
        || (currentData.academicYears || []).some((a) => a.id === sem.academicYearId)
        || (snap.academicYears || []).some((a) => a.id === sem.academicYearId);
      if (!hasParent) return 'Academic Year';
    }
    if (entry.entityType === 'course') {
      const course = snap.courses?.[0];
      const hasParent = !course?.semesterId
        || (currentData.semesters || []).some((s) => s.id === course.semesterId)
        || (snap.semesters || []).some((s) => s.id === course.semesterId);
      if (!hasParent) return 'Semester';
    }
    if (entry.entityType === 'section') {
      const section = snap.sections?.[0];
      const hasParent = !section?.courseId
        || (currentData.courses || []).some((c) => c.id === section.courseId)
        || (snap.courses || []).some((c) => c.id === section.courseId);
      if (!hasParent) return 'Course';
    }
    if (entry.entityType === 'personalSchedule') {
      const sched = snap.personalSchedules?.[0];
      const hasParent = !sched?.semesterId
        || (currentData.semesters || []).some((s) => s.id === sched.semesterId);
      if (!hasParent) return 'Semester';
    }
    if (['student', 'attendance', 'written', 'activity', 'majorExam', 'customAssessment'].includes(entry.entityType)) {
      const targetList = snap.students || snap.attendanceRecords || snap.writtenAssessments || snap.performanceActivities || snap.majorExams || snap.customAssessments || [];
      const row = targetList[0];
      const hasParent = !row?.sectionId
        || (currentData.sections || []).some((s) => s.id === row.sectionId)
        || (snap.sections || []).some((s) => s.id === row.sectionId);
      if (!hasParent) return 'Section';
    }
    return null;
  }, []);

  const restoreTrashItem = useCallback(async (trashId, { silent = false } = {}) => {
    const entry = recycleBinRef.current.find((item) => item.id === trashId);
    if (!entry) return false;

    const currentData = dataRef.current;
    if (archive.isRestoreIntoArchived(currentData, entry)) {
      if (!silent) {
        addToast(`"${entry.title}" belongs to an archived semester. Restore the semester first.`, 'warning', 5000);
      }
      return false;
    }
    const missingParent = checkMissingParentForRestore(entry, currentData);
    if (missingParent) {
      if (!silent) {
        addToast(`Restore the parent ${missingParent} first before restoring "${entry.title}".`, 'warning', 5000);
      }
      return false;
    }

    const restoreUpsert = buildRestoreUpsertFromTrash(entry, currentData);
    const deleteIds = {};
    PARENT_TO_CHILD_TABLES.forEach(([, clientKey]) => {
      if (Array.isArray(entry.snapshot?.[clientKey]) && entry.snapshot[clientKey].length > 0) {
        deleteIds[clientKey] = entry.snapshot[clientKey].map((r) => r.id);
      }
    });

    // Save pre-restore state of any patched parent assessments (for student restore undo)
    const preRestorePatched = {};
    if (entry.entityType === 'student') {
      ['attendanceRecords', 'writtenAssessments', 'performanceActivities', 'majorExams', 'customAssessments'].forEach((key) => {
        if (Array.isArray(restoreUpsert[key]) && restoreUpsert[key].length > 0) {
          const ids = new Set(restoreUpsert[key].map((r) => r.id));
          preRestorePatched[key] = (currentData[key] || []).filter((r) => ids.has(r.id));
        }
      });
    }

    const redoPatch = { upsert: restoreUpsert, removeTrashId: entry.id };
    const undoPatch = { deleteIds, upsert: preRestorePatched, addTrashEntry: entry };

    const metaLabel = ENTITY_META[entry.entityType]?.label || 'Item';
    await applyHistoryPatch(redoPatch, `Restore ${metaLabel}`, entry.title);
    pushHistory({
      label: `Restore ${metaLabel}: ${entry.title}`,
      undoPatch,
      redoPatch,
    });

    if (!silent) {
      addToast(`Restored "${entry.title}" from Recycle Bin.`, 'success');
    }
    return true;
  }, [addToast, applyHistoryPatch, buildRestoreUpsertFromTrash, checkMissingParentForRestore, pushHistory]);

  const restoreAllTrash = useCallback(async () => {
    const order = [
      'academicYear',
      'semester',
      'course',
      'section',
      'personalSchedule',
      'student',
      'attendance',
      'written',
      'activity',
      'majorExam',
      'customAssessment',
    ];
    const items = [...recycleBinRef.current].sort(
      (a, b) => order.indexOf(a.entityType) - order.indexOf(b.entityType)
    );
    let restoredCount = 0;
    for (const item of items) {
      const ok = await restoreTrashItem(item.id, { silent: true });
      if (ok) restoredCount += 1;
    }
    if (restoredCount > 0) {
      addToast(`Restored ${restoredCount} item${restoredCount === 1 ? '' : 's'} from Recycle Bin.`, 'success');
    }
    return restoredCount;
  }, [addToast, restoreTrashItem]);

  const permanentlyDeleteTrashItem = useCallback((trashId) => {
    const entry = recycleBinRef.current.find((item) => item.id === trashId);
    removeTrashEntry(trashId);
    if (entry) {
      addToast(`Permanently deleted "${entry.title}".`, 'info');
    }
  }, [addToast, removeTrashEntry]);

  const emptyTrash = useCallback(() => {
    const count = recycleBinRef.current.length;
    setRecycleBin(() => {
      const next = saveRecycleBin(user?.id, []);
      recycleBinRef.current = next;
      saveDiskRecycleBin(next);
      return next;
    });
    if (count > 0) {
      addToast(`Emptied Recycle Bin (${count} item${count === 1 ? '' : 's'} permanently removed).`, 'info');
    }
  }, [addToast, user?.id]);

  // ══════════════════════════════════════════════════════════════════════════
  // CRUD ACTIONS (100% Local-First 0ms UI update + Atomic Mac Disk Save + Undo/Redo)
  // ══════════════════════════════════════════════════════════════════════════

  // ===== ACADEMIC YEARS =====
  const addAcademicYear = useCallback((ay) => {
    const newAY = { id: generateId(), status: 'active', ...ay };
    setData((prev) =>
      appendLogEntry(
        { ...prev, academicYears: [...(prev.academicYears || []), newAY] },
        'Add Academic Year',
        ay.name || ''
      )
    );
    pushHistory({
      label: `Add Academic Year: ${newAY.name || 'Untitled'}`,
      undoPatch: { deleteIds: { academicYears: [newAY.id] } },
      redoPatch: { upsert: { academicYears: [newAY] } },
    });
    return newAY;
  }, [pushHistory]);

  const updateAcademicYear = useCallback((id, updates) => {
    const current = dataRef.current.academicYears?.find((year) => year.id === id) || { id };
    const nextAY = { ...current, ...updates };
    setData((prev) => ({
      ...prev,
      academicYears: prev.academicYears.map((a) => (a.id === id ? nextAY : a)),
    }));
    pushHistory({
      label: `Update Academic Year: ${nextAY.name || id}`,
      undoPatch: { upsert: { academicYears: [current] } },
      redoPatch: { upsert: { academicYears: [nextAY] } },
    });
  }, [pushHistory]);

  const deleteAcademicYear = useCallback((id) => {
    const cur = dataRef.current;
    const ay = (cur.academicYears || []).find((a) => a.id === id);
    const childSems = (cur.semesters || []).filter((s) => s.academicYearId === id);
    const semIds = childSems.map((s) => s.id);
    const childCourses = (cur.courses || []).filter((c) => semIds.includes(c.semesterId));
    const courseIds = childCourses.map((c) => c.id);
    const childSections = (cur.sections || []).filter((s) => courseIds.includes(s.courseId));
    const sectionIds = childSections.map((s) => s.id);
    const childStudents = (cur.students || []).filter((s) => sectionIds.includes(s.sectionId));
    const childAttendance = (cur.attendanceRecords || []).filter((a) => sectionIds.includes(a.sectionId));
    const childWritten = (cur.writtenAssessments || []).filter((w) => sectionIds.includes(w.sectionId));
    const childActivities = (cur.performanceActivities || []).filter((p) => sectionIds.includes(p.sectionId));
    const childExams = (cur.majorExams || []).filter((m) => sectionIds.includes(m.sectionId));
    const childCustom = (cur.customAssessments || []).filter((c) => sectionIds.includes(c.sectionId));
    const childSchedules = (cur.personalSchedules || []).filter((ps) => semIds.includes(ps.semesterId));

    const snapshot = {
      academicYears: ay ? [ay] : [],
      semesters: childSems,
      courses: childCourses,
      sections: childSections,
      students: childStudents,
      attendanceRecords: childAttendance,
      writtenAssessments: childWritten,
      performanceActivities: childActivities,
      majorExams: childExams,
      customAssessments: childCustom,
      personalSchedules: childSchedules,
    };

    const trashEntry = ay
      ? createTrashEntry({
          entityType: 'academicYear',
          entityId: id,
          title: ay.name || 'Academic Year',
          subtitle: `${childSems.length} sem · ${childCourses.length} courses · ${childStudents.length} students`,
          snapshot,
        })
      : null;

    setData((prev) =>
      appendLogEntry(
        {
          ...prev,
          academicYears: (prev.academicYears || []).filter((a) => a.id !== id),
          semesters: (prev.semesters || []).filter((s) => s.academicYearId !== id),
          courses: (prev.courses || []).filter((c) => !courseIds.includes(c.id)),
          sections: (prev.sections || []).filter((s) => !sectionIds.includes(s.id)),
          students: (prev.students || []).filter((s) => !sectionIds.includes(s.sectionId)),
          attendanceRecords: (prev.attendanceRecords || []).filter((a) => !sectionIds.includes(a.sectionId)),
          writtenAssessments: (prev.writtenAssessments || []).filter((w) => !sectionIds.includes(w.sectionId)),
          performanceActivities: (prev.performanceActivities || []).filter((p) => !sectionIds.includes(p.sectionId)),
          majorExams: (prev.majorExams || []).filter((m) => !sectionIds.includes(m.sectionId)),
          customAssessments: (prev.customAssessments || []).filter((c) => !sectionIds.includes(c.sectionId)),
          personalSchedules: (prev.personalSchedules || []).filter((ps) => !semIds.includes(ps.semesterId)),
        },
        'Delete Academic Year',
        ay?.name || id
      )
    );

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Academic Year: ${ay.name || id}`,
        undoPatch: { upsert: snapshot, removeTrashId: trashEntry.id },
        redoPatch: {
          deleteIds: {
            academicYears: [id],
            semesters: semIds,
            courses: courseIds,
            sections: sectionIds,
            students: childStudents.map((s) => s.id),
            attendanceRecords: childAttendance.map((a) => a.id),
            writtenAssessments: childWritten.map((w) => w.id),
            performanceActivities: childActivities.map((p) => p.id),
            majorExams: childExams.map((m) => m.id),
            customAssessments: childCustom.map((c) => c.id),
            personalSchedules: childSchedules.map((ps) => ps.id),
          },
          addTrashEntry: trashEntry,
        },
      });
    }

  }, [addTrashEntry, pushHistory]);

  const archiveAcademicYear = useCallback((id) => {
    const current = dataRef.current.academicYears?.find((year) => year.id === id) || { id };
    const childSemesters = (dataRef.current.semesters || []).filter((s) => s.academicYearId === id);
    setData((prev) => dropFrozenGrading(prev, childSemesters.map((s) => s.id)));
    const archivedAY = { ...current, status: 'archived' };
    const archivedSems = childSemesters.map((s) => ({ ...s, status: 'archived' }));

    setData((prev) =>
      appendLogEntry(
        {
          ...prev,
          academicYears: (prev.academicYears || []).map((a) =>
            a.id === id ? archivedAY : a
          ),
          semesters: (prev.semesters || []).map((s) =>
            s.academicYearId === id ? { ...s, status: 'archived' } : s
          ),
        },
        'Archive Academic Year',
        current?.name || id
      )
    );
    pushHistory({
      label: `Archive Academic Year: ${current?.name || id}`,
      undoPatch: { upsert: { academicYears: [current], semesters: childSemesters } },
      redoPatch: { upsert: { academicYears: [archivedAY], semesters: archivedSems } },
    });
  }, [pushHistory]);

  const unarchiveAcademicYear = useCallback((id) => {
    const current = dataRef.current.academicYears?.find((year) => year.id === id) || { id };
    const childSemesters = (dataRef.current.semesters || []).filter((s) => s.academicYearId === id);
    const activeAY = { ...current, status: 'active' };
    const activeSems = childSemesters.map((s) => ({ ...s, status: 'active' }));

    setData((prev) => ({
      ...prev,
      academicYears: (prev.academicYears || []).map((a) =>
        a.id === id ? activeAY : a
      ),
      semesters: (prev.semesters || []).map((s) =>
        s.academicYearId === id ? { ...s, status: 'active' } : s
      ),
    }));
    pushHistory({
      label: `Unarchive Academic Year: ${current?.name || id}`,
      undoPatch: { upsert: { academicYears: [current], semesters: childSemesters } },
      redoPatch: { upsert: { academicYears: [activeAY], semesters: activeSems } },
    });
  }, [pushHistory]);

  // ===== SEMESTERS =====
  const addSemester = useCallback((sem) => {
    const newSem = { id: generateId(), status: 'active', ...sem };
    setData((prev) => ({ ...prev, semesters: [...(prev.semesters || []), newSem] }));
    pushHistory({
      label: `Add Semester: ${newSem.name || 'Semester'}`,
      undoPatch: { deleteIds: { semesters: [newSem.id] } },
      redoPatch: { upsert: { semesters: [newSem] } },
    });
    return newSem;
  }, [pushHistory]);

  const updateSemester = useCallback((id, updates) => {
    const current = dataRef.current.semesters?.find((semester) => semester.id === id) || { id };
    const nextSem = { ...current, ...updates };
    setData((prev) => ({
      ...prev,
      semesters: prev.semesters.map((s) => (s.id === id ? nextSem : s)),
    }));
    pushHistory({
      label: `Update Semester: ${nextSem.name || id}`,
      undoPatch: { upsert: { semesters: [current] } },
      redoPatch: { upsert: { semesters: [nextSem] } },
    });
  }, [pushHistory]);

  const deleteSemester = useCallback((id) => {
    const cur = dataRef.current;
    const sem = (cur.semesters || []).find((s) => s.id === id);
    const childCourses = (cur.courses || []).filter((c) => c.semesterId === id);
    const courseIds = childCourses.map((c) => c.id);
    const childSections = (cur.sections || []).filter((s) => courseIds.includes(s.courseId));
    const sectionIds = childSections.map((s) => s.id);
    const childStudents = (cur.students || []).filter((s) => sectionIds.includes(s.sectionId));
    const childAttendance = (cur.attendanceRecords || []).filter((a) => sectionIds.includes(a.sectionId));
    const childWritten = (cur.writtenAssessments || []).filter((w) => sectionIds.includes(w.sectionId));
    const childActivities = (cur.performanceActivities || []).filter((p) => sectionIds.includes(p.sectionId));
    const childExams = (cur.majorExams || []).filter((m) => sectionIds.includes(m.sectionId));
    const childCustom = (cur.customAssessments || []).filter((c) => sectionIds.includes(c.sectionId));
    const childSchedules = (cur.personalSchedules || []).filter((ps) => ps.semesterId === id);

    const snapshot = {
      semesters: sem ? [sem] : [],
      courses: childCourses,
      sections: childSections,
      students: childStudents,
      attendanceRecords: childAttendance,
      writtenAssessments: childWritten,
      performanceActivities: childActivities,
      majorExams: childExams,
      customAssessments: childCustom,
      personalSchedules: childSchedules,
    };

    const trashEntry = sem
      ? createTrashEntry({
          entityType: 'semester',
          entityId: id,
          title: sem.name || 'Semester',
          subtitle: `${childCourses.length} courses · ${childSections.length} sections · ${childStudents.length} students`,
          snapshot,
        })
      : null;

    setData((prev) => ({
      ...prev,
      semesters: prev.semesters.filter((s) => s.id !== id),
      courses: prev.courses.filter((c) => !courseIds.includes(c.id)),
      sections: prev.sections.filter((s) => !sectionIds.includes(s.id)),
      students: prev.students.filter((s) => !sectionIds.includes(s.sectionId)),
      attendanceRecords: prev.attendanceRecords.filter((a) => !sectionIds.includes(a.sectionId)),
      writtenAssessments: prev.writtenAssessments.filter((w) => !sectionIds.includes(w.sectionId)),
      performanceActivities: prev.performanceActivities.filter((p) => !sectionIds.includes(p.sectionId)),
      majorExams: prev.majorExams.filter((m) => !sectionIds.includes(m.sectionId)),
      customAssessments: (prev.customAssessments || []).filter((c) => !sectionIds.includes(c.sectionId)),
      personalSchedules: (prev.personalSchedules || []).filter((ps) => ps.semesterId !== id),
    }));

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Semester: ${sem.name || id}`,
        undoPatch: { upsert: snapshot, removeTrashId: trashEntry.id },
        redoPatch: {
          deleteIds: {
            semesters: [id],
            courses: courseIds,
            sections: sectionIds,
            students: childStudents.map((s) => s.id),
            attendanceRecords: childAttendance.map((a) => a.id),
            writtenAssessments: childWritten.map((w) => w.id),
            performanceActivities: childActivities.map((p) => p.id),
            majorExams: childExams.map((m) => m.id),
            customAssessments: childCustom.map((c) => c.id),
            personalSchedules: childSchedules.map((ps) => ps.id),
          },
          addTrashEntry: trashEntry,
        },
      });
    }

  }, [addTrashEntry, pushHistory]);

  const archiveSemester = useCallback((id) => {
    const current = dataRef.current.semesters?.find((semester) => semester.id === id) || { id };
    const archived = { ...current, status: 'archived' };
    setData((prev) => dropFrozenGrading(prev, [id]));
    setData((prev) => ({
      ...prev,
      semesters: prev.semesters.map((s) => (s.id === id ? archived : s)),
    }));
    pushHistory({
      label: `Archive Semester: ${current?.name || id}`,
      undoPatch: { upsert: { semesters: [current] } },
      redoPatch: { upsert: { semesters: [archived] } },
    });
  }, [pushHistory]);

  const unarchiveSemester = useCallback((id) => {
    const current = dataRef.current.semesters?.find((semester) => semester.id === id) || { id };
    const active = { ...current, status: 'active' };
    setData((prev) => ({
      ...prev,
      semesters: prev.semesters.map((s) => (s.id === id ? active : s)),
    }));
    pushHistory({
      label: `Unarchive Semester: ${current?.name || id}`,
      undoPatch: { upsert: { semesters: [current] } },
      redoPatch: { upsert: { semesters: [active] } },
    });
  }, [pushHistory]);

  // ===== COURSES =====
  const addCourse = useCallback((course) => {
    const newCourse = { id: generateId(), ...course };
    setData((prev) =>
      appendLogEntry(
        { ...prev, courses: [...prev.courses, newCourse] },
        'Add Course',
        course.name || ''
      )
    );
    pushHistory({
      label: `Add Course: ${newCourse.name || 'Course'}`,
      undoPatch: { deleteIds: { courses: [newCourse.id] } },
      redoPatch: { upsert: { courses: [newCourse] } },
    });
    return newCourse;
  }, [pushHistory]);

  const updateCourse = useCallback((id, updates) => {
    const current = dataRef.current.courses?.find((course) => course.id === id) || { id };
    const nextCourse = { ...current, ...updates };
    setData((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === id ? nextCourse : c)),
    }));
    pushHistory({
      label: `Update Course: ${nextCourse.name || id}`,
      undoPatch: { upsert: { courses: [current] } },
      redoPatch: { upsert: { courses: [nextCourse] } },
    });
  }, [pushHistory]);

  const deleteCourse = useCallback((id) => {
    const cur = dataRef.current;
    const course = (cur.courses || []).find((c) => c.id === id);
    const courseName = course?.name || id;
    const childSections = (cur.sections || []).filter((s) => s.courseId === id);
    const sectionIds = childSections.map((s) => s.id);
    const childStudents = (cur.students || []).filter((s) => sectionIds.includes(s.sectionId));
    const childAttendance = (cur.attendanceRecords || []).filter((a) => sectionIds.includes(a.sectionId));
    const childWritten = (cur.writtenAssessments || []).filter((w) => sectionIds.includes(w.sectionId));
    const childActivities = (cur.performanceActivities || []).filter((p) => sectionIds.includes(p.sectionId));
    const childExams = (cur.majorExams || []).filter((m) => sectionIds.includes(m.sectionId));
    const childCustom = (cur.customAssessments || []).filter((c) => sectionIds.includes(c.sectionId));

    const snapshot = {
      courses: course ? [course] : [],
      sections: childSections,
      students: childStudents,
      attendanceRecords: childAttendance,
      writtenAssessments: childWritten,
      performanceActivities: childActivities,
      majorExams: childExams,
      customAssessments: childCustom,
    };

    const trashEntry = course
      ? createTrashEntry({
          entityType: 'course',
          entityId: id,
          title: course.code ? `${course.code} — ${course.name}` : courseName,
          subtitle: `${childSections.length} sections · ${childStudents.length} students`,
          snapshot,
        })
      : null;

    setData((prev) =>
      appendLogEntry(
        {
          ...prev,
          courses: prev.courses.filter((c) => c.id !== id),
          sections: prev.sections.filter((s) => s.courseId !== id),
          students: prev.students.filter((s) => !sectionIds.includes(s.sectionId)),
          attendanceRecords: prev.attendanceRecords.filter((a) => !sectionIds.includes(a.sectionId)),
          writtenAssessments: prev.writtenAssessments.filter((w) => !sectionIds.includes(w.sectionId)),
          performanceActivities: prev.performanceActivities.filter((p) => !sectionIds.includes(p.sectionId)),
          majorExams: prev.majorExams.filter((m) => !sectionIds.includes(m.sectionId)),
          customAssessments: (prev.customAssessments || []).filter((c) => !sectionIds.includes(c.sectionId)),
        },
        'Delete Course',
        courseName
      )
    );

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Course: ${courseName}`,
        undoPatch: { upsert: snapshot, removeTrashId: trashEntry.id },
        redoPatch: {
          deleteIds: {
            courses: [id],
            sections: sectionIds,
            students: childStudents.map((s) => s.id),
            attendanceRecords: childAttendance.map((a) => a.id),
            writtenAssessments: childWritten.map((w) => w.id),
            performanceActivities: childActivities.map((p) => p.id),
            majorExams: childExams.map((m) => m.id),
            customAssessments: childCustom.map((c) => c.id),
          },
          addTrashEntry: trashEntry,
        },
      });
    }

  }, [addTrashEntry, pushHistory]);

  // ===== SECTIONS =====
  const addSection = useCallback((section) => {
    const newSection = { id: generateId(), gradingLocked: false, ...section };
    setData((prev) =>
      appendLogEntry(
        { ...prev, sections: [...prev.sections, newSection] },
        'Add Section',
        section.name || ''
      )
    );
    pushHistory({
      label: `Add Section: ${newSection.name || 'Section'}`,
      undoPatch: { deleteIds: { sections: [newSection.id] } },
      redoPatch: { upsert: { sections: [newSection] } },
    });
    return newSection;
  }, [pushHistory]);

  const updateSection = useCallback((id, updates) => {
    const current = dataRef.current.sections?.find((section) => section.id === id) || { id };
    const nextSection = { ...current, ...updates };
    setData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? nextSection : s)),
    }));
    pushHistory({
      label: `Update Section: ${nextSection.name || id}`,
      undoPatch: { upsert: { sections: [current] } },
      redoPatch: { upsert: { sections: [nextSection] } },
    });
  }, [pushHistory]);

  const deleteSection = useCallback((id) => {
    const cur = dataRef.current;
    const section = (cur.sections || []).find((s) => s.id === id);
    const parentCourse = section ? (cur.courses || []).find((c) => c.id === section.courseId) : null;
    const sectionName = section?.name || id;
    const childStudents = (cur.students || []).filter((s) => s.sectionId === id);
    const childAttendance = (cur.attendanceRecords || []).filter((a) => a.sectionId === id);
    const childWritten = (cur.writtenAssessments || []).filter((w) => w.sectionId === id);
    const childActivities = (cur.performanceActivities || []).filter((p) => p.sectionId === id);
    const childExams = (cur.majorExams || []).filter((m) => m.sectionId === id);
    const childCustom = (cur.customAssessments || []).filter((c) => c.sectionId === id);

    const snapshot = {
      sections: section ? [section] : [],
      students: childStudents,
      attendanceRecords: childAttendance,
      writtenAssessments: childWritten,
      performanceActivities: childActivities,
      majorExams: childExams,
      customAssessments: childCustom,
    };

    const trashEntry = section
      ? createTrashEntry({
          entityType: 'section',
          entityId: id,
          title: sectionName,
          subtitle: `${parentCourse?.name ? `${parentCourse.name} · ` : ''}${childStudents.length} students`,
          snapshot,
        })
      : null;

    setData((prev) =>
      appendLogEntry(
        {
          ...prev,
          sections: prev.sections.filter((s) => s.id !== id),
          students: prev.students.filter((s) => s.sectionId !== id),
          attendanceRecords: prev.attendanceRecords.filter((a) => a.sectionId !== id),
          writtenAssessments: prev.writtenAssessments.filter((w) => w.sectionId !== id),
          performanceActivities: prev.performanceActivities.filter((p) => p.sectionId !== id),
          majorExams: prev.majorExams.filter((m) => m.sectionId !== id),
          customAssessments: (prev.customAssessments || []).filter((c) => c.sectionId !== id),
        },
        'Delete Section',
        sectionName
      )
    );

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Section: ${sectionName}`,
        undoPatch: { upsert: snapshot, removeTrashId: trashEntry.id },
        redoPatch: {
          deleteIds: {
            sections: [id],
            students: childStudents.map((s) => s.id),
            attendanceRecords: childAttendance.map((a) => a.id),
            writtenAssessments: childWritten.map((w) => w.id),
            performanceActivities: childActivities.map((p) => p.id),
            majorExams: childExams.map((m) => m.id),
            customAssessments: childCustom.map((c) => c.id),
          },
          addTrashEntry: trashEntry,
        },
      });
    }

  }, [addTrashEntry, pushHistory]);

  // ===== PERSONAL SCHEDULES =====
  const addPersonalSchedule = useCallback((schedule) => {
    const newSchedule = { id: generateId(), schedule: {}, ...schedule };
    setData((prev) => ({
      ...prev,
      personalSchedules: [...(prev.personalSchedules || []), newSchedule],
    }));
    pushHistory({
      label: `Add Schedule: ${newSchedule.title || 'Schedule'}`,
      undoPatch: { deleteIds: { personalSchedules: [newSchedule.id] } },
      redoPatch: { upsert: { personalSchedules: [newSchedule] } },
    });
    return newSchedule;
  }, [pushHistory]);

  const updatePersonalSchedule = useCallback((id, updates) => {
    const current = dataRef.current.personalSchedules?.find((schedule) => schedule.id === id) || { id };
    const nextSchedule = { ...current, ...updates };
    setData((prev) => ({
      ...prev,
      personalSchedules: (prev.personalSchedules || []).map((schedule) => (
        schedule.id === id ? nextSchedule : schedule
      )),
    }));
    pushHistory({
      label: `Update Schedule: ${nextSchedule.title || id}`,
      undoPatch: { upsert: { personalSchedules: [current] } },
      redoPatch: { upsert: { personalSchedules: [nextSchedule] } },
    });
  }, [pushHistory]);

  const deletePersonalSchedule = useCallback((id) => {
    const current = (dataRef.current.personalSchedules || []).find((s) => s.id === id);
    const trashEntry = current
      ? createTrashEntry({
          entityType: 'personalSchedule',
          entityId: id,
          title: current.title || 'Personal Schedule',
          subtitle: current.location || 'Personal schedule block',
          snapshot: { personalSchedules: [current] },
        })
      : null;

    setData((prev) => ({
      ...prev,
      personalSchedules: (prev.personalSchedules || []).filter((schedule) => schedule.id !== id),
    }));

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Schedule: ${current.title || id}`,
        undoPatch: { upsert: { personalSchedules: [current] }, removeTrashId: trashEntry.id },
        redoPatch: { deleteIds: { personalSchedules: [id] }, addTrashEntry: trashEntry },
      });
    }

  }, [addTrashEntry, pushHistory]);

  // ===== STUDENTS =====
  const addStudent = useCallback((student) => {
    const newStudent = { id: generateId(), remark: 'active', ...student };
    setData((prev) =>
      appendLogEntry(
        { ...prev, students: [...prev.students, newStudent] },
        'Add Student',
        `${student.lastName || ''}, ${student.firstName || ''}`
      )
    );
    pushHistory({
      label: `Add Student: ${newStudent.lastName || ''}, ${newStudent.firstName || ''}`.trim(),
      undoPatch: { deleteIds: { students: [newStudent.id] } },
      redoPatch: { upsert: { students: [newStudent] } },
    });
    return newStudent;
  }, [pushHistory]);

  const updateStudent = useCallback((id, updates) => {
    const currentStudent = dataRef.current.students?.find((student) => student.id === id);
    const nextStudent = currentStudent ? { ...currentStudent, ...updates } : { id, ...updates };
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === id ? nextStudent : s)),
    }));
    if (currentStudent) {
      pushHistory({
        label: `Update Student: ${nextStudent.lastName || ''}, ${nextStudent.firstName || ''}`.trim(),
        undoPatch: { upsert: { students: [currentStudent] } },
        redoPatch: { upsert: { students: [nextStudent] } },
      });
    }
  }, [pushHistory]);

  const updateStudentsByNumber = useCallback((studentNumber, updates, excludeId = null) => {
    const normalizedNumber = String(studentNumber || '').trim().toLowerCase();
    if (!normalizedNumber) return 0;

    const matchingIds = new Set(data.students
      .filter((student) => (
        student.id !== excludeId &&
        String(student.studentNumber || '').trim().toLowerCase() === normalizedNumber &&
        !archive.isSectionArchived(data, student.sectionId)
      ))
      .map((student) => student.id));

    setData((prev) => ({
      ...prev,
      students: prev.students.map((student) => (
        matchingIds.has(student.id) ? { ...student, ...updates } : student
      )),
    }));

    return matchingIds.size;
  }, [data]);

  const deleteStudent = useCallback((id) => {
    const cur = dataRef.current;
    const st = (cur.students || []).find((s) => s.id === id);
    const detail = st ? `${st.lastName}, ${st.firstName}` : id;
    const section = st ? (cur.sections || []).find((s) => s.id === st.sectionId) : null;

    // Capture removed attendance & score entries so restoring brings back ALL grades!
    const studentPatches = { attendance: [], written: [], activities: [], majorExams: [], custom: [] };
    const beforePatched = { attendanceRecords: [], writtenAssessments: [], performanceActivities: [], majorExams: [], customAssessments: [] };
    const afterPatched = { attendanceRecords: [], writtenAssessments: [], performanceActivities: [], majorExams: [], customAssessments: [] };

    (cur.attendanceRecords || []).forEach((a) => {
      const status = a.records?.[id] ?? (a.entries || []).find((e) => e.studentId === id)?.status;
      if (status !== undefined) {
        studentPatches.attendance.push({ recordId: a.id, status });
        beforePatched.attendanceRecords.push(a);
        const nextRecs = { ...(a.records || {}) };
        delete nextRecs[id];
        afterPatched.attendanceRecords.push({
          ...a,
          records: nextRecs,
          entries: (a.entries || []).filter((e) => e.studentId !== id),
        });
      }
    });

    const captureAssessments = (listKey, patchKey) => {
      (cur[listKey] || []).forEach((item) => {
        const entry = (item.scores || []).find((s) => s.studentId === id);
        if (entry) {
          studentPatches[patchKey].push({ assessmentId: item.id, score: entry.score, entry });
          beforePatched[listKey].push(item);
          afterPatched[listKey].push({
            ...item,
            scores: (item.scores || []).filter((s) => s.studentId !== id),
          });
        }
      });
    };
    captureAssessments('writtenAssessments', 'written');
    captureAssessments('performanceActivities', 'activities');
    captureAssessments('majorExams', 'majorExams');
    captureAssessments('customAssessments', 'custom');

    const trashEntry = st
      ? createTrashEntry({
          entityType: 'student',
          entityId: id,
          title: detail,
          subtitle: `${section?.name || 'Section'}${st.studentNumber ? ` · ${st.studentNumber}` : ''}`,
          snapshot: {
            students: [st],
            studentPatches,
          },
        })
      : null;

    setData((prev) =>
      appendLogEntry(
        {
          ...prev,
          students: prev.students.filter((s) => s.id !== id),
          attendanceRecords: prev.attendanceRecords.map((a) => {
            const copy = { ...a, records: { ...(a.records || {}) } };
            if (copy.records[id] !== undefined) delete copy.records[id];
            if (copy.entries) copy.entries = copy.entries.filter((e) => e.studentId !== id);
            return copy;
          }),
          writtenAssessments: prev.writtenAssessments.map((w) => ({
            ...w,
            scores: w.scores?.filter((s) => s.studentId !== id) || [],
          })),
          performanceActivities: prev.performanceActivities.map((p) => ({
            ...p,
            scores: p.scores?.filter((s) => s.studentId !== id) || [],
          })),
          majorExams: prev.majorExams.map((m) => ({
            ...m,
            scores: m.scores?.filter((s) => s.studentId !== id) || [],
          })),
          customAssessments: (prev.customAssessments || []).map((c) => ({
            ...c,
            scores: c.scores?.filter((s) => s.studentId !== id) || [],
          })),
        },
        'Delete Student',
        detail
      )
    );

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Student: ${detail}`,
        undoPatch: {
          upsert: {
            students: [st],
            ...beforePatched,
          },
          removeTrashId: trashEntry.id,
        },
        redoPatch: {
          deleteIds: { students: [id] },
          upsert: afterPatched,
          addTrashEntry: trashEntry,
        },
      });
    }

  }, [addTrashEntry, pushHistory]);

  // ===== ATTENDANCE =====
  const addAttendanceRecord = useCallback((record) => {
    const id = record.id || `att_${record.sectionId}_${record.date}`;
    const newRecord = { id, records: {}, entries: [], ...record };
    const alreadyExists = (dataRef.current.attendanceRecords || []).some(
      (a) => (a.sectionId === newRecord.sectionId && a.date === newRecord.date) || a.id === newRecord.id
    );
    if (alreadyExists) return newRecord;

    setData((prev) => ({ ...prev, attendanceRecords: [...prev.attendanceRecords, newRecord] }));
    pushHistory({
      label: `Add Attendance: ${newRecord.date || id}`,
      undoPatch: { deleteIds: { attendanceRecords: [newRecord.id] } },
      redoPatch: { upsert: { attendanceRecords: [newRecord] } },
    });

    return newRecord;
  }, [pushHistory]);

  const batchAddAttendanceRecords = useCallback((recordsList) => {
    if (!recordsList || recordsList.length === 0) return [];
    const newRecords = recordsList.map((record) => {
      const id = record.id || `att_${record.sectionId}_${record.date}`;
      return {
        id,
        records: {},
        entries: [],
        ...record,
      };
    });

    let toAdd = [];
    setData((prev) => {
      const existingKeySet = new Set(
        (prev.attendanceRecords || []).map((a) => `${a.sectionId}_${a.date}`)
      );
      toAdd = newRecords.filter((r) => !existingKeySet.has(`${r.sectionId}_${r.date}`));
      if (toAdd.length === 0) return prev;
      return {
        ...prev,
        attendanceRecords: [...(prev.attendanceRecords || []), ...toAdd],
      };
    });


    return newRecords;
  }, []);

  const updateAttendanceRecord = useCallback((id, updates) => {
    const current = (dataRef.current.attendanceRecords || []).find((a) => a.id === id);
    const nextRecord = current ? { ...current, ...updates } : { id, ...updates };
    setData((prev) => ({
      ...prev,
      attendanceRecords: prev.attendanceRecords.map((a) => (a.id === id ? nextRecord : a)),
    }));
    if (current) {
      pushHistory({
        label: `Update Attendance: ${nextRecord.date || id}`,
        undoPatch: { upsert: { attendanceRecords: [current] } },
        redoPatch: { upsert: { attendanceRecords: [nextRecord] } },
      });
    }
  }, [pushHistory]);

  const deleteAttendanceRecord = useCallback((id) => {
    const cur = dataRef.current;
    const rec = (cur.attendanceRecords || []).find((a) => a.id === id);
    const section = rec ? (cur.sections || []).find((s) => s.id === rec.sectionId) : null;
    const trashEntry = rec
      ? createTrashEntry({
          entityType: 'attendance',
          entityId: id,
          title: `Attendance · ${rec.date || 'Record'}`,
          subtitle: section?.name || 'Section attendance',
          snapshot: { attendanceRecords: [rec] },
        })
      : null;

    setData((prev) => ({
      ...prev,
      attendanceRecords: prev.attendanceRecords.filter((a) => a.id !== id),
    }));

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Attendance: ${rec.date || id}`,
        undoPatch: { upsert: { attendanceRecords: [rec] }, removeTrashId: trashEntry.id },
        redoPatch: { deleteIds: { attendanceRecords: [id] }, addTrashEntry: trashEntry },
      });
    }

  }, [addTrashEntry, pushHistory]);

  const batchUpdateAttendance = useCallback((recordId, updatesMap) => {
    if (!recordId || !updatesMap || Object.keys(updatesMap).length === 0) return;

    const beforeRec = (dataRef.current.attendanceRecords || []).find((a) => a.id === recordId);
    let afterRec = null;

    if (beforeRec) {
      const currentRecords = beforeRec.records || {};
      const newRecords = { ...currentRecords, ...updatesMap };
      const entriesMap = new Map((beforeRec.entries || []).map((e) => [e.studentId, e.status]));
      Object.entries(updatesMap).forEach(([studentId, status]) => {
        entriesMap.set(studentId, status);
      });
      const newEntries = Array.from(entriesMap.entries()).map(([studentId, status]) => ({ studentId, status }));
      afterRec = { ...beforeRec, records: newRecords, entries: newEntries };
    }

    // 1. Optimistically update local React state immediately (0ms latency)
    setData((prev) => ({
      ...prev,
      attendanceRecords: (prev.attendanceRecords || []).map((a) => {
        if (a.id !== recordId) return a;
        const currentRecords = a.records || {};
        const newRecords = { ...currentRecords, ...updatesMap };
        const entriesMap = new Map((a.entries || []).map((e) => [e.studentId, e.status]));
        Object.entries(updatesMap).forEach(([studentId, status]) => {
          entriesMap.set(studentId, status);
        });
        const newEntries = Array.from(entriesMap.entries()).map(([studentId, status]) => ({ studentId, status }));
        return { ...a, records: newRecords, entries: newEntries };
      }),
    }));

    if (beforeRec && afterRec) {
      const count = Object.keys(updatesMap).length;
      pushHistory({
        label: count > 1 ? `Mark Attendance (${count} students)` : `Mark Attendance (${beforeRec.date || 'Record'})`,
        undoPatch: { upsert: { attendanceRecords: [beforeRec] } },
        redoPatch: { upsert: { attendanceRecords: [afterRec] } },
      });
    }


  }, [pushHistory]);

  const updateAttendanceEntry = useCallback((recordId, studentId, status) => {
    batchUpdateAttendance(recordId, { [studentId]: status });
  }, [batchUpdateAttendance]);

  // ===== WRITTEN ASSESSMENTS =====
  const addWrittenAssessment = useCallback((assessment) => {
    const newAssessment = { id: generateId(), scores: [], locked: false, ...assessment };
    dataRef.current = { ...dataRef.current, writtenAssessments: [...(dataRef.current.writtenAssessments || []), newAssessment] };
    setData((prev) => ({ ...prev, writtenAssessments: [...prev.writtenAssessments, newAssessment] }));
    pushHistory({
      label: `Add Written: ${newAssessment.title || newAssessment.name || 'Assessment'}`,
      undoPatch: { deleteIds: { writtenAssessments: [newAssessment.id] } },
      redoPatch: { upsert: { writtenAssessments: [newAssessment] } },
    });
    return newAssessment;
  }, [pushHistory]);

  const updateWrittenAssessment = useCallback((id, changes) => {
    const current = dataRef.current.writtenAssessments?.find((assessment) => assessment.id === id);
    const updates = keepPasses(current, changes);
    const nextAssessment = current ? { ...current, ...updates } : { id, ...updates };
    dataRef.current = { ...dataRef.current, writtenAssessments: (dataRef.current.writtenAssessments || []).map((assessment) => assessment.id === id ? nextAssessment : assessment) };
    setData((prev) => {
      const updated = prev.writtenAssessments.map((w) => (w.id === id ? { ...w, ...updates } : w));
      let result = { ...prev, writtenAssessments: updated };
      if (updates.locked !== undefined) {
        const assessment = prev.writtenAssessments.find((w) => w.id === id);
        result = appendLogEntry(
          result,
          updates.locked ? 'Lock Written Assessment' : 'Unlock Written Assessment',
          assessment?.name || id
        );
      }
      return result;
    });
    if (current) {
      pushHistory({
        label: `Update Written: ${nextAssessment.title || nextAssessment.name || id}`,
        undoPatch: { upsert: { writtenAssessments: [current] } },
        redoPatch: { upsert: { writtenAssessments: [nextAssessment] } },
      });
    }
  }, [pushHistory]);

  const deleteWrittenAssessment = useCallback((id) => {
    const cur = dataRef.current;
    const item = (cur.writtenAssessments || []).find((w) => w.id === id);
    const section = item ? (cur.sections || []).find((s) => s.id === item.sectionId) : null;
    const title = item?.title || item?.name || 'Written Assessment';
    const trashEntry = item
      ? createTrashEntry({
          entityType: 'written',
          entityId: id,
          title,
          subtitle: `${section?.name || 'Section'} · ${(item.scores || []).length} recorded scores`,
          snapshot: { writtenAssessments: [item] },
        })
      : null;

    setData((prev) => ({
      ...prev,
      writtenAssessments: prev.writtenAssessments.filter((w) => w.id !== id),
    }));

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Written: ${title}`,
        undoPatch: { upsert: { writtenAssessments: [item] }, removeTrashId: trashEntry.id },
        redoPatch: { deleteIds: { writtenAssessments: [id] }, addTrashEntry: trashEntry },
      });
    }

  }, [addTrashEntry, pushHistory]);

  const updateWrittenScore = useCallback((assessmentId, studentId, score, detail) => {
    const current = dataRef.current.writtenAssessments?.find((assessment) => assessment.id === assessmentId);
    if (!current) return;

    const scores = current.scores || [];
    const existing = scores.find((entry) => entry.studentId === studentId);
    const updatedScores = existing
      ? scores.map((entry) => (entry.studentId === studentId ? withScore(entry, score, detail) : entry))
      : [...scores, { studentId, score, ...detail }];
    const updatedAssessment = { ...current, scores: updatedScores };
    dataRef.current = { ...dataRef.current, writtenAssessments: (dataRef.current.writtenAssessments || []).map((assessment) => assessment.id === assessmentId ? updatedAssessment : assessment) };
    const student = dataRef.current.students?.find((item) => item.id === studentId);
    const studentName = student ? `${student.lastName}, ${student.firstName}` : studentId;

    setData((prev) => appendLogEntry(
      {
        ...prev,
        writtenAssessments: prev.writtenAssessments.map((assessment) => (
          assessment.id === assessmentId ? updatedAssessment : assessment
        )),
      },
      'Grade Written Assessment',
      `${current.name || current.title || assessmentId} — ${studentName}: ${score}`
    ));

    pushHistory({
      label: `Score ${current.title || current.name || 'Written'} (${studentName})`,
      undoPatch: { upsert: { writtenAssessments: [current] } },
      redoPatch: { upsert: { writtenAssessments: [updatedAssessment] } },
    });

  }, [pushHistory]);

  // ===== PERFORMANCE ACTIVITIES =====
  const addPerformanceActivity = useCallback((activity) => {
    const newActivity = { id: generateId(), scores: [], locked: false, ...activity };
    dataRef.current = {
      ...dataRef.current,
      performanceActivities: [...(dataRef.current.performanceActivities || []), newActivity],
    };
    setData((prev) => ({
      ...prev,
      performanceActivities: [...prev.performanceActivities, newActivity],
    }));
    pushHistory({
      label: `Add Activity: ${newActivity.title || newActivity.name || 'Activity'}`,
      undoPatch: { deleteIds: { performanceActivities: [newActivity.id] } },
      redoPatch: { upsert: { performanceActivities: [newActivity] } },
    });
    return newActivity;
  }, [pushHistory]);

  const updatePerformanceActivity = useCallback((id, changes) => {
    const current = dataRef.current.performanceActivities?.find((activity) => activity.id === id);
    const updates = keepPasses(current, changes);
    const nextActivity = current ? { ...current, ...updates } : { id, ...updates };
    dataRef.current = {
      ...dataRef.current,
      performanceActivities: (dataRef.current.performanceActivities || []).map((activity) => (
        activity.id === id ? nextActivity : activity
      )),
    };
    setData((prev) => {
      const updated = prev.performanceActivities.map((p) => (p.id === id ? { ...p, ...updates } : p));
      let result = { ...prev, performanceActivities: updated };
      if (updates.locked !== undefined) {
        const activity = prev.performanceActivities.find((p) => p.id === id);
        result = appendLogEntry(
          result,
          updates.locked ? 'Lock Performance Activity' : 'Unlock Performance Activity',
          activity?.name || id
        );
      }
      return result;
    });
    if (current) {
      pushHistory({
        label: `Update Activity: ${nextActivity.title || nextActivity.name || id}`,
        undoPatch: { upsert: { performanceActivities: [current] } },
        redoPatch: { upsert: { performanceActivities: [nextActivity] } },
      });
    }
  }, [pushHistory]);

  const deletePerformanceActivity = useCallback((id) => {
    const cur = dataRef.current;
    const item = (cur.performanceActivities || []).find((p) => p.id === id);
    const section = item ? (cur.sections || []).find((s) => s.id === item.sectionId) : null;
    const title = item?.title || item?.name || 'Performance Activity';
    const trashEntry = item
      ? createTrashEntry({
          entityType: 'activity',
          entityId: id,
          title,
          subtitle: `${section?.name || 'Section'} · ${(item.scores || []).length} recorded scores`,
          snapshot: { performanceActivities: [item] },
        })
      : null;

    setData((prev) => ({
      ...prev,
      performanceActivities: prev.performanceActivities.filter((p) => p.id !== id),
    }));

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Activity: ${title}`,
        undoPatch: { upsert: { performanceActivities: [item] }, removeTrashId: trashEntry.id },
        redoPatch: { deleteIds: { performanceActivities: [id] }, addTrashEntry: trashEntry },
      });
    }

  }, [addTrashEntry, pushHistory]);

  const updatePerformanceScore = useCallback((activityId, studentId, score, detail) => {
    const current = dataRef.current.performanceActivities?.find((activity) => activity.id === activityId);
    if (!current) return;

    const scores = current.scores || [];
    const existing = scores.find((entry) => entry.studentId === studentId);
    const updatedScores = existing
      ? scores.map((entry) => (entry.studentId === studentId ? withScore(entry, score, detail) : entry))
      : [...scores, { studentId, score, ...detail }];
    const updatedActivity = { ...current, scores: updatedScores };
    dataRef.current = {
      ...dataRef.current,
      performanceActivities: (dataRef.current.performanceActivities || []).map((activity) => (
        activity.id === activityId ? updatedActivity : activity
      )),
    };
    const student = dataRef.current.students?.find((item) => item.id === studentId);
    const studentName = student ? `${student.lastName}, ${student.firstName}` : studentId;

    setData((prev) => appendLogEntry(
      {
        ...prev,
        performanceActivities: prev.performanceActivities.map((activity) => (
          activity.id === activityId ? updatedActivity : activity
        )),
      },
      'Grade Performance Activity',
      `${current.name || current.title || activityId} — ${studentName}: ${score}`
    ));

    pushHistory({
      label: `Score ${current.title || current.name || 'Activity'} (${studentName})`,
      undoPatch: { upsert: { performanceActivities: [current] } },
      redoPatch: { upsert: { performanceActivities: [updatedActivity] } },
    });

  }, [pushHistory]);

  // ===== MAJOR EXAMS =====
  const addMajorExam = useCallback((exam) => {
    const newExam = { id: generateId(), scores: [], locked: false, ...exam };
    dataRef.current = { ...dataRef.current, majorExams: [...(dataRef.current.majorExams || []), newExam] };
    setData((prev) => ({ ...prev, majorExams: [...prev.majorExams, newExam] }));
    pushHistory({
      label: `Add Major Exam: ${newExam.title || newExam.name || 'Exam'}`,
      undoPatch: { deleteIds: { majorExams: [newExam.id] } },
      redoPatch: { upsert: { majorExams: [newExam] } },
    });
    return newExam;
  }, [pushHistory]);

  const updateMajorExam = useCallback((id, changes) => {
    const current = dataRef.current.majorExams?.find((exam) => exam.id === id);
    const updates = keepPasses(current, changes);
    const nextExam = current ? { ...current, ...updates } : { id, ...updates };
    dataRef.current = { ...dataRef.current, majorExams: (dataRef.current.majorExams || []).map((exam) => exam.id === id ? nextExam : exam) };
    setData((prev) => {
      const updated = prev.majorExams.map((m) => (m.id === id ? { ...m, ...updates } : m));
      let result = { ...prev, majorExams: updated };
      if (updates.locked !== undefined) {
        const exam = prev.majorExams.find((m) => m.id === id);
        result = appendLogEntry(
          result,
          updates.locked ? 'Lock Major Exam' : 'Unlock Major Exam',
          exam?.name || id
        );
      }
      return result;
    });
    if (current) {
      pushHistory({
        label: `Update Major Exam: ${nextExam.title || nextExam.name || id}`,
        undoPatch: { upsert: { majorExams: [current] } },
        redoPatch: { upsert: { majorExams: [nextExam] } },
      });
    }
  }, [pushHistory]);

  const deleteMajorExam = useCallback((id) => {
    const cur = dataRef.current;
    const item = (cur.majorExams || []).find((m) => m.id === id);
    const section = item ? (cur.sections || []).find((s) => s.id === item.sectionId) : null;
    const title = item?.title || item?.name || 'Major Exam';
    const trashEntry = item
      ? createTrashEntry({
          entityType: 'majorExam',
          entityId: id,
          title,
          subtitle: `${section?.name || 'Section'} · ${(item.scores || []).length} recorded scores`,
          snapshot: { majorExams: [item] },
        })
      : null;

    setData((prev) => ({
      ...prev,
      majorExams: prev.majorExams.filter((m) => m.id !== id),
    }));

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Major Exam: ${title}`,
        undoPatch: { upsert: { majorExams: [item] }, removeTrashId: trashEntry.id },
        redoPatch: { deleteIds: { majorExams: [id] }, addTrashEntry: trashEntry },
      });
    }

  }, [addTrashEntry, pushHistory]);

  const updateMajorExamScore = useCallback((examId, studentId, score, detail) => {
    const current = dataRef.current.majorExams?.find((exam) => exam.id === examId);
    if (!current) return;

    const scores = current.scores || [];
    const existing = scores.find((entry) => entry.studentId === studentId);
    const updatedScores = existing
      ? scores.map((entry) => (entry.studentId === studentId ? withScore(entry, score, detail) : entry))
      : [...scores, { studentId, score, ...detail }];
    const updatedExam = { ...current, scores: updatedScores };
    dataRef.current = { ...dataRef.current, majorExams: (dataRef.current.majorExams || []).map((exam) => exam.id === examId ? updatedExam : exam) };
    const student = dataRef.current.students?.find((item) => item.id === studentId);
    const studentName = student ? `${student.lastName}, ${student.firstName}` : studentId;

    setData((prev) => appendLogEntry(
      {
        ...prev,
        majorExams: prev.majorExams.map((exam) => exam.id === examId ? updatedExam : exam),
      },
      'Grade Major Exam',
      `${current.name || current.title || examId} — ${studentName}: ${score}`
    ));

    pushHistory({
      label: `Score ${current.title || current.name || 'Exam'} (${studentName})`,
      undoPatch: { upsert: { majorExams: [current] } },
      redoPatch: { upsert: { majorExams: [updatedExam] } },
    });

  }, [pushHistory]);

  // ===== CUSTOM ASSESSMENTS =====
  const addCustomAssessment = useCallback((assessment) => {
    const newAssessment = { id: generateId(), scores: [], locked: false, ...assessment };
    dataRef.current = { ...dataRef.current, customAssessments: [...(dataRef.current.customAssessments || []), newAssessment] };
    setData((prev) => ({
      ...prev,
      customAssessments: [...(prev.customAssessments || []), newAssessment],
    }));
    pushHistory({
      label: `Add Assessment: ${newAssessment.title || newAssessment.name || 'Custom'}`,
      undoPatch: { deleteIds: { customAssessments: [newAssessment.id] } },
      redoPatch: { upsert: { customAssessments: [newAssessment] } },
    });
    return newAssessment;
  }, [pushHistory]);

  const updateCustomAssessment = useCallback((id, changes) => {
    const current = dataRef.current.customAssessments?.find((assessment) => assessment.id === id);
    const updates = keepPasses(current, changes);
    const nextAssessment = current ? { ...current, ...updates } : { id, ...updates };
    dataRef.current = { ...dataRef.current, customAssessments: (dataRef.current.customAssessments || []).map((assessment) => assessment.id === id ? nextAssessment : assessment) };
    setData((prev) => ({
      ...prev,
      customAssessments: (prev.customAssessments || []).map((assessment) => (
        assessment.id === id ? { ...assessment, ...updates } : assessment
      )),
    }));
    if (current) {
      pushHistory({
        label: `Update Assessment: ${nextAssessment.title || nextAssessment.name || id}`,
        undoPatch: { upsert: { customAssessments: [current] } },
        redoPatch: { upsert: { customAssessments: [nextAssessment] } },
      });
    }
  }, [pushHistory]);

  const deleteCustomAssessment = useCallback((id) => {
    const cur = dataRef.current;
    const item = (cur.customAssessments || []).find((c) => c.id === id);
    const section = item ? (cur.sections || []).find((s) => s.id === item.sectionId) : null;
    const title = item?.title || item?.name || 'Custom Assessment';
    const trashEntry = item
      ? createTrashEntry({
          entityType: 'customAssessment',
          entityId: id,
          title,
          subtitle: `${section?.name || 'Section'} · ${(item.scores || []).length} recorded scores`,
          snapshot: { customAssessments: [item] },
        })
      : null;

    setData((prev) => ({
      ...prev,
      customAssessments: (prev.customAssessments || []).filter((assessment) => assessment.id !== id),
    }));

    if (trashEntry) {
      addTrashEntry(trashEntry);
      pushHistory({
        label: `Delete Assessment: ${title}`,
        undoPatch: { upsert: { customAssessments: [item] }, removeTrashId: trashEntry.id },
        redoPatch: { deleteIds: { customAssessments: [id] }, addTrashEntry: trashEntry },
      });
    }

  }, [addTrashEntry, pushHistory]);

  const updateCustomScore = useCallback((assessmentId, studentId, score, detail) => {
    const current = dataRef.current.customAssessments?.find((assessment) => assessment.id === assessmentId);
    if (!current) return;

    const scores = current.scores || [];
    const existing = scores.find((entry) => entry.studentId === studentId);
    const updatedScores = existing
      ? scores.map((entry) => (entry.studentId === studentId ? withScore(entry, score, detail) : entry))
      : [...scores, { studentId, score, ...detail }];
    const updatedAssessment = { ...current, scores: updatedScores };
    dataRef.current = { ...dataRef.current, customAssessments: (dataRef.current.customAssessments || []).map((assessment) => assessment.id === assessmentId ? updatedAssessment : assessment) };
    const student = dataRef.current.students?.find((item) => item.id === studentId);
    const studentName = student ? `${student.lastName}, ${student.firstName}` : studentId;

    setData((prev) => ({
      ...prev,
      customAssessments: (prev.customAssessments || []).map((assessment) => (
        assessment.id === assessmentId ? updatedAssessment : assessment
      )),
    }));

    pushHistory({
      label: `Score ${current.title || current.name || 'Assessment'} (${studentName})`,
      undoPatch: { upsert: { customAssessments: [current] } },
      redoPatch: { upsert: { customAssessments: [updatedAssessment] } },
    });

  }, [pushHistory]);

  // ===== ARCHIVE HELPERS (Single Source of Truth) =====
  const isSemesterArchived = useCallback(
    (semesterId) => archive.isSemesterArchived(data, semesterId),
    [data]
  );
  const isCourseArchived = useCallback(
    (courseId) => archive.isCourseArchived(data, courseId),
    [data]
  );
  const isSectionArchived = useCallback(
    (sectionId) => archive.isSectionArchived(data, sectionId),
    [data]
  );

  const getActiveAcademicYears = useCallback(() => {
    return (data.academicYears || []).filter((a) => a.status !== 'archived');
  }, [data.academicYears]);

  const getActiveSemesters = useCallback(() => {
    return (data.semesters || []).filter((s) => !isSemesterArchived(s.id));
  }, [data.semesters, isSemesterArchived]);

  const getActiveCourses = useCallback(() => {
    return (data.courses || []).filter((c) => !isCourseArchived(c.id));
  }, [data.courses, isCourseArchived]);

  const getActiveSections = useCallback(() => {
    return (data.sections || []).filter((s) => !isSectionArchived(s.id));
  }, [data.sections, isSectionArchived]);

  const getActiveStudents = useCallback(() => {
    const activeSectionIds = new Set(getActiveSections().map((s) => s.id));
    return (data.students || []).filter((s) => (
      activeSectionIds.has(s.sectionId) &&
      !['dropped', 'unofficially_dropped'].includes(s.remark)
    ));
  }, [data.students, getActiveSections]);

  const getGradeSettingsForCourse = useCallback((courseId) => {
    const course = (data.courses || []).find((item) => item.id === courseId);
    const frozen = archive.isCourseArchived(data, courseId) ? course?.frozenGrading : null;
    const system = frozen
      || gradingSystems.find((item) => item.id === course?.gradingSystemId)
      || gradingSystems.find((item) => item.id === 'default')
      || gradingSystems[0];
    return system ? buildGradeSettings(system) : gradeSettings;
  }, [data, gradeSettings, gradingSystems]);

  const getGradeSettingsForSection = useCallback((sectionId) => {
    const section = (data.sections || []).find((item) => item.id === sectionId);
    return getGradeSettingsForCourse(section?.courseId);
  }, [data.sections, getGradeSettingsForCourse]);

  // ===== BULK IMPORT / REPLACE =====
  const replaceAllData = useCallback(
    async (newData) => {
      const defaults = {
        academicYears: [],
        semesters: [],
        courses: [],
        sections: [],
        personalSchedules: [],
        students: [],
        attendanceRecords: [],
        writtenAssessments: [],
        performanceActivities: [],
        majorExams: [],
        customAssessments: [],
        gradingSystems: [],
      };
      const finalData = { ...defaults, ...newData };
      const importedSystems = normalizeGradingSystems(finalData.gradingSystems, finalData.gradingCategories || DEFAULT_GRADING_CATEGORIES);
      const finalDataWithSystems = { ...finalData, gradingSystems: importedSystems };
      const dataWithLog = appendLogEntry(finalDataWithSystems, 'Import Data', 'Replaced all data from backup');


      applyGradingSystems(importedSystems);
      setData(dataWithLog);
      // Undo steps belong to the replaced workspace; replaying them would mix old records back in.
      undoStackRef.current = [];
      redoStackRef.current = [];
      setUndoStack([]);
      setRedoStack([]);
    },
    [applyGradingSystems]
  );

  const value = {
    data: safeData,
    // Every write goes through here, so archived records stay view-only on all screens.
    // The actions read refs only when called, never during this render.
    /* eslint-disable react-hooks/refs */
    ...guardArchivedWrites(
      {
        updateAcademicYear,
        addSemester,
        updateSemester,
        addCourse,
        updateCourse,
        deleteCourse,
        addSection,
        updateSection,
        deleteSection,
        addPersonalSchedule,
        updatePersonalSchedule,
        deletePersonalSchedule,
        addStudent,
        updateStudent,
        deleteStudent,
        addAttendanceRecord,
        batchAddAttendanceRecords,
        updateAttendanceRecord,
        deleteAttendanceRecord,
        batchUpdateAttendance,
        updateAttendanceEntry,
        addWrittenAssessment,
        updateWrittenAssessment,
        deleteWrittenAssessment,
        updateWrittenScore,
        addPerformanceActivity,
        updatePerformanceActivity,
        deletePerformanceActivity,
        updatePerformanceScore,
        addMajorExam,
        updateMajorExam,
        deleteMajorExam,
        updateMajorExamScore,
        addCustomAssessment,
        updateCustomAssessment,
        deleteCustomAssessment,
        updateCustomScore,
      },
      () => data,
      () => addToast('This is archived and view-only. Restore the semester to make changes.', 'warning'),
    ),
    /* eslint-enable react-hooks/refs */
    gradingCategories,
    gradeSettings,
    gradingSystems,
    updateGradingCategories,
    updateGradeSettings,
    createGradingSystem,
    updateGradingSystem,
    deleteGradingSystem,
    reorderGradingSystems,
    getGradeSettingsForCourse,
    getGradeSettingsForSection,
    updateData,
    syncStatus,
    lastSyncTime,
    serverDataLoaded,
    fetchError: null,
    isCloudSyncActive: false,
    refreshData,
    isSemesterArchived,
    isCourseArchived,
    isSectionArchived,
    getActiveAcademicYears,
    getActiveSemesters,
    getActiveCourses,
    getActiveSections,
    getActiveStudents,
    logActivity,
    clearLog,
    addAcademicYear,
    deleteAcademicYear,
    archiveAcademicYear,
    unarchiveAcademicYear,
    deleteSemester,
    archiveSemester,
    unarchiveSemester,
    updateStudentsByNumber,
    replaceAllData,
    // Undo / Redo + 30-Day Recycle Bin
    undo,
    redo,
    canUndo: undoStack.length > 0 && !isApplyingHistory,
    canRedo: redoStack.length > 0 && !isApplyingHistory,
    undoCount: undoStack.length,
    redoCount: redoStack.length,
    lastUndoLabel: undoStack.length > 0 ? undoStack[undoStack.length - 1].label : null,
    lastRedoLabel: redoStack.length > 0 ? redoStack[redoStack.length - 1].label : null,
    recycleBin,
    restoreTrashItem,
    restoreAllTrash,
    permanentlyDeleteTrashItem,
    emptyTrash,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
