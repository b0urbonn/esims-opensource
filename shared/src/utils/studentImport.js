import { STUDENT_REMARK_OPTIONS } from './gradeComputation.js';

const NAME_SUFFIXES = new Set(['jr.', 'sr.']);

function toProperCase(str) {
  if (!str) return '';
  return str.toLowerCase().replace(/(?:^|\s|-)\S/g, (c) => c.toUpperCase());
}

/**
 * Parses "Last, First M.I.". The last word is a middle name only when it is written as an
 * initial ("M" or "M.") or abbreviated with a period, so "Juan Carlos" stays one first name.
 */
export function parseFullName(fullName) {
  if (!fullName) return { lastName: '', firstName: '', middleName: '' };
  const commaIdx = fullName.indexOf(',');
  if (commaIdx === -1) {
    const parts = fullName.trim().split(/\s+/);
    return { lastName: toProperCase(parts[0]), firstName: toProperCase(parts.slice(1).join(' ')), middleName: '' };
  }
  const lastName = toProperCase(fullName.substring(0, commaIdx).trim());
  const parts = fullName.substring(commaIdx + 1).trim().split(/\s+/);
  const last = parts[parts.length - 1];
  const isMiddle = parts.length >= 2
    && /^(\p{L}|\p{L}+\.)$/u.test(last)
    && !NAME_SUFFIXES.has(last.toLowerCase());
  if (!isMiddle) return { lastName, firstName: toProperCase(parts.join(' ')), middleName: '' };
  return {
    lastName,
    firstName: toProperCase(parts.slice(0, -1).join(' ')),
    middleName: toProperCase(last.replace(/\.$/, '')),
  };
}

/** Maps a spreadsheet value such as "Dropped" or "UD" to a stored remark. */
export function normalizeRemark(value, fallback = 'active') {
  const wanted = String(value || '').trim().toLowerCase();
  const match = STUDENT_REMARK_OPTIONS.find((option) => (
    [option.value, option.label, option.shortLabel].some((name) => name.toLowerCase() === wanted)
  ));
  return match?.value || fallback || 'active';
}

/**
 * Updating an existing student from a file: blank or missing columns keep the saved value,
 * and a name that differs only in letter case keeps its saved spelling ("McDonald").
 */
export function mergeImportedProfile(existing, imported) {
  const merged = { ...imported };
  Object.entries(imported).forEach(([key, value]) => {
    const saved = existing?.[key];
    if (!saved) return;
    const blank = value === '' || value == null;
    const sameName = key.endsWith('Name') && String(value).toLowerCase() === String(saved).toLowerCase();
    if (blank || sameName) merged[key] = saved;
  });
  return merged;
}
