const STORAGE_KEY = 'sims_data';
const GEMINI_KEY = 'sims_gemini_api_key';

const defaultData = {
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
  activityLog: [],
};

export function createEmptyData() {
  return {
    ...defaultData,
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
    activityLog: [],
  };
}

// ── Gemini API Key ─────────────────────────────────────────

export function getGeminiApiKey() {
  return localStorage.getItem(GEMINI_KEY) || '';
}

export function setGeminiApiKey(key) {
  if (key && key.trim()) {
    localStorage.setItem(GEMINI_KEY, key.trim());
  }
}

// ── Data persistence ───────────────────────────────────────

function getDataStorageKey(accountId) {
  return accountId ? `${STORAGE_KEY}:${accountId}` : null;
}

export function loadData(accountId, includeLegacyData = false) {
  try {
    const key = getDataStorageKey(accountId);
    const raw = key ? localStorage.getItem(key) : null;
    // Only the established super-admin account may adopt the pre-isolation cache.
    const legacyRaw = includeLegacyData && !raw ? localStorage.getItem(STORAGE_KEY) : null;
    if (!raw && !legacyRaw) return createEmptyData();
    const parsed = JSON.parse(raw || legacyRaw);
    return { ...createEmptyData(), ...parsed };
  } catch {
    return createEmptyData();
  }
}

export function saveData(data, accountId) {
  const key = getDataStorageKey(accountId);
  if (key) localStorage.setItem(key, JSON.stringify(data));
}

export function exportData(data, options = {}) {
  const exportedData = {
    academicYears: data.academicYears || [],
    semesters: data.semesters || [],
    courses: data.courses || [],
    sections: data.sections || [],
    personalSchedules: data.personalSchedules || [],
    students: data.students || [],
    attendanceRecords: data.attendanceRecords || [],
    writtenAssessments: data.writtenAssessments || [],
    performanceActivities: data.performanceActivities || [],
    majorExams: data.majorExams || [],
    customAssessments: data.customAssessments || [],
    gradingSystems: data.gradingSystems || [],
    activityLog: data.activityLog || [],
  };

  const payload = {
    _format: 'eSIMS-workspace-backup',
    _version: 2,
    ...exportedData,
    _settings: {
      geminiKeyIncluded: false,
      googleClientId: localStorage.getItem('sims_google_client_id') || '',
      exportedAt: new Date().toISOString(),
      accountId: options.accountId || null,
    },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sims_backup_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid backup structure');
        // Restore non-sensitive settings only. Raw API keys are never imported from backups.
        if (parsed._settings) {
          if (parsed._settings.googleClientId) localStorage.setItem('sims_google_client_id', parsed._settings.googleClientId);
        }
        // Remove _settings from data before merging
        const { _settings, ...rest } = parsed;
        const merged = {
          ...defaultData,
          ...rest,
          courses: Array.isArray(rest.courses) ? rest.courses : [],
          sections: Array.isArray(rest.sections) ? rest.sections.map((section) => ({ ...section, room: section.room || '' })) : [],
          gradingSystems: Array.isArray(rest.gradingSystems) ? rest.gradingSystems : [],
        };
        resolve(merged);
      } catch (err) {
        reject(new Error('Invalid JSON file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
}
