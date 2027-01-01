import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, FileText, Activity, Award, ArrowRight, CheckCircle2, User } from '../../icons';

/**
 * MissingScores – Collapsible panel showing students with missing assessment scores.
 * Clicking a student row navigates to the right tab + assessment and filters to that student.
 */
export default function MissingScores({
  students,
  writtenAssessments,
  performanceActivities,
  majorExams,
  customAssessments = [],
  gradingCategories = [],
  onNavigate, // (tabId, assessmentId, studentName) => void
}) {
  const [expanded, setExpanded] = useState(false);
  const [groupFilter, setGroupFilter] = useState('all');

  // Only consider active students (not dropped/UD)
  const activeStudents = useMemo(
    () => students.filter(s => !['dropped', 'unofficially_dropped'].includes(s.remark)),
    [students]
  );

  // Compute missing data grouped by assessment type (including subcategories!)
  const missingData = useMemo(() => gradingCategories.flatMap((category) => (
    category.subcategories?.length
      ? category.subcategories.map((sub) => ({ ...sub, name: `${category.name} · ${sub.name}` }))
      : [category]
  )).map((category) => {
    let assessments = [];
    if (category.source === 'written') {
      assessments = writtenAssessments;
    } else if (category.source === 'activities') {
      assessments = performanceActivities;
    } else if (category.source === 'majorExams') {
      assessments = majorExams;
    } else if (category.source !== 'attendance') {
      assessments = customAssessments.filter((assessment) => assessment.categoryId === category.id);
    }
    const items = assessments.map((assessment) => ({
      assessment,
      missing: assessment.optional ? [] : activeStudents.filter((student) => assessment.scores?.find((score) => score.studentId === student.id)?.score == null),
    })).filter((item) => item.missing.length > 0);
    return { ...category, items };
  }).filter((category) => category.items.length > 0), [activeStudents, writtenAssessments, performanceActivities, majorExams, customAssessments, gradingCategories]);

  const totalMissing = useMemo(() => {
    let count = 0;
    missingData.forEach((group) => group.items.forEach((item) => { count += item.missing.length; }));
    return count;
  }, [missingData]);

  const totalAssessments = writtenAssessments.length + performanceActivities.length + majorExams.length + customAssessments.length;

  // Compute per-student summary for collapsed view (must be above early returns to satisfy Rules of Hooks)
  const studentMissingSummary = useMemo(() => {
    const map = new Map();
    missingData.flatMap((group) => group.items).forEach(({ missing }) => {
      missing.forEach(student => {
        map.set(student.id, (map.get(student.id) || 0) + 1);
      });
    });
    return [...map.entries()]
      .map(([id, count]) => ({ student: activeStudents.find(s => s.id === id), count }))
      .filter(e => e.student)
      .sort((a, b) => b.count - a.count);
  }, [missingData, activeStudents]);

  // No assessments created yet — nothing to show
  if (totalAssessments === 0 || activeStudents.length === 0) return null;

  // All complete
  if (totalMissing === 0) {
    return (
      <div
        className="flex items-center gap-3 px-4 py-3.5 rounded-[18px] text-sm"
        style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
      >
        <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'var(--brand)' }} />
        <span className="font-semibold">All scores complete — every active student has been graded across all assessments.</span>
      </div>
    );
  }

  const GROUPS = missingData.map((group) => ({
    ...group,
    key: group.id,
    label: group.name,
    icon: group.source === 'written' ? FileText : group.source === 'majorExams' ? Award : Activity,
    tabId: group.id,
  }));

  const filteredGroups = groupFilter === 'all' ? GROUPS : GROUPS.filter(g => g.key === groupFilter);

  return (
    <div
      className="rounded-[20px] overflow-hidden"
      style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
    >
      {/* Header — always visible */}
      <button
        type="button"
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between px-5 py-4 transition-colors cursor-pointer"
        style={{ backgroundColor: 'var(--amber-tint)' }}
      >
        <div className="flex items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--amber)' }}
          >
            <AlertTriangle className="w-4 h-4" />
          </span>
          <div className="text-left">
            <span className="font-bold text-sm font-mono" style={{ color: 'var(--amber)' }}>
              {totalMissing} missing score{totalMissing !== 1 ? 's' : ''}
            </span>
            <span className="text-xs ml-2 hidden sm:inline opacity-85" style={{ color: 'var(--amber)' }}>
              across {studentMissingSummary.length} active learner{studentMissingSummary.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!expanded && studentMissingSummary.length > 0 && (
            <div className="hidden sm:flex items-center gap-1.5">
              {studentMissingSummary.slice(0, 4).map(({ student, count }) => (
                <span
                  key={student.id}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
                  title={`${student.lastName}, ${student.firstName}: ${count} missing`}
                >
                  {student.lastName} <span className="font-mono" style={{ color: 'var(--amber)' }}>({count})</span>
                </span>
              ))}
              {studentMissingSummary.length > 4 && (
                <span className="text-[11px] font-mono font-semibold" style={{ color: 'var(--amber)' }}>
                  +{studentMissingSummary.length - 4}
                </span>
              )}
            </div>
          )}
          <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--surface)', color: 'var(--amber)' }}>
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>
      </button>

      {/* Expanded detail */}
      {expanded && (
        <div style={{ borderTop: '1px solid var(--line)' }}>
          {/* Category filter pills */}
          <div className="flex items-center gap-1.5 px-5 py-3 flex-wrap" style={{ backgroundColor: 'var(--tint-soft)', borderBottom: '1px solid var(--line)' }}>
            <span className="eyebrow mr-1 shrink-0">Filter:</span>
            {[
              { key: 'all', label: 'All', count: totalMissing },
              ...GROUPS.map((group) => ({ key: group.key, label: group.label, count: group.items.reduce((sum, item) => sum + item.missing.length, 0) })),
            ].filter(f => f.count > 0 || f.key === 'all').map(f => {
              const active = groupFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setGroupFilter(f.key)}
                  className="px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer"
                  style={active
                    ? { backgroundColor: 'var(--ink)', color: 'var(--surface)' }
                    : { backgroundColor: 'var(--surface)', color: 'var(--muted)' }}
                >
                  {f.label} <span className="font-mono opacity-80">({f.count})</span>
                </button>
              );
            })}
          </div>

          {/* Assessment groups */}
          <div className="max-h-[400px] overflow-y-auto divide-y" style={{ borderColor: 'var(--line)' }}>
            {filteredGroups.map(group => {
              if (group.items.length === 0) return null;
              const GroupIcon = group.icon;
              return (
                <div key={group.key} className="py-3" style={{ borderColor: 'var(--line)' }}>
                  <div className="flex items-center gap-2 px-5 py-1.5">
                    <GroupIcon className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                    <span className="eyebrow" style={{ color: 'var(--ink)' }}>{group.label}</span>
                    <span className="font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
                      ({group.items.reduce((s, g) => s + g.missing.length, 0)} missing)
                    </span>
                  </div>

                  {group.items.map(({ assessment, missing }) => (
                    <div key={assessment.id} className="px-5 py-2">
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <span className="font-semibold text-sm" style={{ color: 'var(--ink)' }}>{assessment.title || assessment.name}</span>
                        <span className="badge-mono text-[10px]">Max {assessment.maxScore}</span>
                        <span className="px-2 py-0.5 rounded-full font-mono text-[10px] font-bold" style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}>
                          {missing.length} missing
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {missing.map(student => (
                          <button
                            key={student.id}
                            type="button"
                            onClick={() => onNavigate(group.tabId, assessment.id, `${student.lastName}`)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all group cursor-pointer"
                            style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
                            title={`Jump to ${assessment.title || assessment.name} for ${student.lastName}, ${student.firstName}`}
                          >
                            <User className="w-3 h-3" style={{ color: 'var(--muted)' }} />
                            <span>{student.lastName}, {student.firstName}</span>
                            <ArrowRight className="w-3 h-3 opacity-0 -ml-1 group-hover:opacity-100 group-hover:ml-0 transition-all" style={{ color: 'var(--brand)' }} />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
