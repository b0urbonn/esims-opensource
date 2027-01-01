import { useMemo, useState } from 'react';
import { Calculator, ChevronDown, ChevronUp, Target } from '../icons';
import { computeFinalGrade, DEFAULT_GRADING_CATEGORIES } from '../utils/gradeComputation';
import { SegmentedProgress } from './ui/DesignPrimitives';

export default function GradePrediction({ studentId, writtenAssessments, performanceActivities, attendanceRecords, majorExams, customAssessments, gradeSettings = { categories: DEFAULT_GRADING_CATEGORIES } }) {
  const [open, setOpen] = useState(false);
  const [targetGP, setTargetGP] = useState(3.0);

  const analysis = useMemo(() => {
    const result = computeFinalGrade(studentId, {
      writtenAssessments,
      performanceActivities,
      attendanceRecords,
      majorExams,
      customAssessments,
    }, gradeSettings);
    // Parts the student is excused from are not "remaining", and the target shrinks with them.
    const all = result.components.categories || [];
    const categories = all.filter((category) => !category.excused);
    const weightSum = (list) => list.reduce((sum, category) => sum + (Number(category.weight) || 0), 0);
    const requiredTotal = (((5 - targetGP) * 100) / 4) * (weightSum(categories) / (weightSum(all) || 1));
    const currentTotal = categories.reduce((sum, category) => sum + (category.weightedScore || 0), 0);
    const remaining = categories.filter((category) => category.weightedScore == null);
    const maxRemaining = remaining.reduce((sum, category) => sum + category.weight, 0);
    const neededFromRemaining = Math.max(0, requiredTotal - currentTotal);
    const predictions = remaining.map((category) => ({
      ...category,
      needed: maxRemaining > 0 ? Math.min(category.weight, neededFromRemaining * (category.weight / maxRemaining)) : 0,
    }));

    return {
      categories,
      currentTotal,
      requiredTotal,
      maxRemaining,
      neededFromRemaining,
      predictions,
      isPossible: neededFromRemaining <= maxRemaining,
      alreadyAchieved: currentTotal >= requiredTotal && remaining.length === 0,
    };
  }, [studentId, writtenAssessments, performanceActivities, attendanceRecords, majorExams, customAssessments, gradeSettings, targetGP]);

  if (analysis.categories.length === 0) return null;

  return (
    <div
      className="rounded-[20px] p-5 print:hidden"
      style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
    >
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 cursor-pointer">
        <div className="flex items-center gap-3 text-left">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px]"
            style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
          >
            <Target className="h-5 w-5" />
          </span>
          <div>
            <p className="eyebrow" style={{ color: 'var(--brand)' }}>What-If Simulator</p>
            <h3 className="text-[16px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>
              Grade Prediction Calculator
            </h3>
          </div>
        </div>
        <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="mt-5 space-y-4 pt-4" style={{ borderTop: '1px solid var(--line)' }}>
          <div className="flex flex-wrap items-center gap-3">
            <label className="eyebrow">Target Grade Point:</label>
            <div className="flex flex-wrap gap-1.5">
              {[1.0, 1.5, 2.0, 2.5, 3.0].map((grade) => {
                const active = targetGP === grade;
                return (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => setTargetGP(grade)}
                    className="rounded-full px-3.5 py-1.5 font-mono text-xs font-bold transition cursor-pointer"
                    style={active
                      ? { backgroundColor: 'var(--ink)', color: 'var(--surface)' }
                      : { backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}
                  >
                    {grade.toFixed(1)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-[16px] p-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4" style={{ color: 'var(--muted)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>Current Weighted Progress</span>
              </div>
              <span className="font-mono text-xs font-bold" style={{ color: 'var(--brand-ink)' }}>
                {analysis.currentTotal.toFixed(1)} / 100 pts
              </span>
            </div>
            <div className="grid gap-2.5 text-center text-sm sm:grid-cols-2 lg:grid-cols-4 mb-4">
              {analysis.categories.map((category) => (
                <div key={category.id} className="rounded-[12px] p-2.5" style={{ backgroundColor: 'var(--surface)' }}>
                  <p className="truncate text-[11px]" style={{ color: 'var(--muted)' }}>{category.name} ({category.weight}%)</p>
                  <p className="font-mono text-base font-bold mt-0.5" style={{ color: category.weightedScore != null ? 'var(--ink)' : 'var(--muted)' }}>
                    {category.weightedScore != null ? category.weightedScore.toFixed(1) : '—'}
                  </p>
                </div>
              ))}
            </div>
            <SegmentedProgress value={Math.min(100, analysis.currentTotal)} segments={20} tone="brand" height={8} />
            <p className="mt-2 text-center font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
              Need <strong style={{ color: 'var(--ink)' }}>{analysis.requiredTotal.toFixed(1)}</strong> weighted pts to achieve <strong style={{ color: 'var(--ink)' }}>{targetGP.toFixed(1)} GP</strong>
            </p>
          </div>

          {analysis.alreadyAchieved ? (
            <div className="rounded-[16px] p-4 text-center" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
              <p className="text-sm font-bold">Target grade point already achieved!</p>
            </div>
          ) : analysis.isPossible ? (
            <div className="space-y-2.5 rounded-[16px] p-4" style={{ backgroundColor: 'var(--brand-tint)' }}>
              <p className="text-sm font-bold" style={{ color: 'var(--brand-ink)' }}>
                Needs <span className="font-mono">{analysis.neededFromRemaining.toFixed(1)}</span> more weighted points across remaining categories:
              </p>
              <div className="space-y-1.5">
                {analysis.predictions.map((category) => (
                  <div key={category.id} className="flex items-center justify-between rounded-[12px] px-3.5 py-2.5" style={{ backgroundColor: 'var(--surface)' }}>
                    <span className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>{category.name}</span>
                    <span className="font-mono text-xs font-bold" style={{ color: 'var(--brand)' }}>
                      ~{category.needed.toFixed(1)} / {category.weight}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-[16px] p-4 text-center text-xs font-semibold" style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}>
              This target grade point cannot be reached from the remaining ungraded categories.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
