import { useData } from '../../context/DataContext';
import {
  computeFinalGrade,
  getGradingScale,
  computeStudentRanks,
  resolveStudentRemark,
  getRemarkToneStyle,
  STUDENT_REMARK_OPTIONS,
} from '../../utils/gradeComputation';
import { Link } from 'react-router-dom';
import { Eye, Download, RefreshCw } from '../../icons';
import { useToast } from '../Toast';
import { useState } from 'react';
import ConfirmModal from '../ConfirmModal';
import { CountUp, SegmentedProgress } from '../ui/DesignPrimitives';

const REMARK_COLOR_BY_VALUE = {
  active: 'text-emerald-700 dark:text-emerald-300',
  passed: 'text-green-700 dark:text-green-400',
  failed: 'text-red-600 dark:text-red-400',
  incomplete: 'text-amber-700 dark:text-amber-400',
  unofficially_dropped: 'text-orange-700 dark:text-orange-400',
  dropped: 'text-slate-600 dark:text-slate-400',
};

export default function GradeSheetTab({ students, allStudents, writtenAssessments, performanceActivities, attendanceRecords, majorExams, customAssessments, gradingCategories, gradeSettings, readOnly }) {
  const { updateStudent } = useData();
  const { addToast } = useToast();
  const [showSyncConfirm, setShowSyncConfirm] = useState(false);

  const getRemarkColor = (remark) => {
    return REMARK_COLOR_BY_VALUE[remark || 'active'] || 'text-slate-600';
  };

  const handleRemarkChange = (studentId, remark) => {
    if (['dropped', 'unofficially_dropped'].includes(remark)) {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      updateStudent(studentId, { remark, dropDate: today });
      addToast('Student marked as dropped. Records after today are locked; past records retained.', 'info');
    } else {
      updateStudent(studentId, { remark, dropDate: null });
    }
  };

  // Compute grades for all students (for stats & sync) and filtered students (for display)
  const allGradeData = (allStudents || students).map(student => {
    const result = computeFinalGrade(student.id, {
      writtenAssessments,
      performanceActivities,
      attendanceRecords,
      majorExams,
      customAssessments,
    }, gradeSettings);
    const resolved = resolveStudentRemark(student, result);
    return { student, ...result, resolved };
  });

  const gradeData = students.map(student => {
    const result = computeFinalGrade(student.id, {
      writtenAssessments,
      performanceActivities,
      attendanceRecords,
      majorExams,
      customAssessments,
    }, gradeSettings);
    const resolved = resolveStudentRemark(student, result);
    return { student, ...result, resolved };
  }).sort((first, second) => {
    if (first.percentage == null) return 1;
    if (second.percentage == null) return -1;
    return second.percentage - first.percentage;
  });

  const rankMap = computeStudentRanks(allGradeData);

  // Summary stats (always based on all students using unified completeness rules)
  const passedCount = allGradeData.filter(g => g.resolved.code === 'PASSED').length;
  const failedCount = allGradeData.filter(g => g.resolved.code === 'FAILED').length;
  const incCount = allGradeData.filter(g => g.resolved.code === 'INC').length;
  const droppedCount = allGradeData.filter(g => g.resolved.isDropped).length;
  const completedCount = passedCount + failedCount;
  const syncableStudents = allGradeData.filter(g => !g.resolved.isDropped);
  const categoryColumns = gradingCategories || gradeSettings.categories || [];
  const gradingScale = getGradingScale(gradeSettings);
  const resultLabel = gradingScale === 'rating' ? 'Rating' : 'Percentage';
  const formatCategoryResult = (result) => {
    if (!result) return '';
    if (gradingScale === 'rating') return result.rating != null ? result.rating.toFixed(1) : '';
    return result.percentageScore != null ? `${result.percentageScore.toFixed(1)}%` : '';
  };

  const handleExportCSV = () => {
    const headers = ['#', 'Rank', 'Student No.', 'Last Name', 'First Name', ...categoryColumns.map(category => `${category.name} (${category.weight}%)`), `Final ${resultLabel}`, 'Status', 'Remark', 'Notes'];
    const rows = gradeData.map(({ student, percentage, gradePoint, components, resolved }, idx) => [
      idx + 1,
      rankMap.get(student.id) != null ? rankMap.get(student.id) : '',
      student.studentNumber || '',
      student.lastName,
      student.firstName,
      ...categoryColumns.map((category) => {
        const result = components.categories?.find((item) => item.id === category.id);
        return formatCategoryResult(result);
      }),
      gradingScale === 'rating' ? (gradePoint != null ? gradePoint.toFixed(1) : '') : (percentage != null ? `${percentage.toFixed(1)}%` : ''),
      resolved.shortLabel,
      resolved.fullLabel,
      resolved.reason,
    ]);
    const csv = [headers, ...rows].map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grade_sheet_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addToast('Grade sheet exported as CSV.', 'success');
  };

  const handleSyncRemarks = () => {
    let updated = 0;
    syncableStudents.forEach(({ student, gradePoint, isComplete }) => {
      const newRemark = (!isComplete || gradePoint == null)
        ? 'incomplete'
        : (gradePoint <= 3.0 ? 'passed' : 'failed');
      if (student.remark !== newRemark) {
        updateStudent(student.id, { remark: newRemark, dropDate: null });
        updated++;
      }
    });
    addToast(`Remarks synced: ${updated} student(s) updated.`, updated > 0 ? 'success' : 'info');
    setShowSyncConfirm(false);
  };

  const syncPreviewPassed = syncableStudents.filter(g => g.isComplete && g.gradePoint != null && g.gradePoint <= 3.0).length;
  const syncPreviewFailed = syncableStudents.filter(g => g.isComplete && g.gradePoint != null && g.gradePoint > 3.0).length;
  const syncPreviewInc = syncableStudents.length - syncPreviewPassed - syncPreviewFailed;

  const passRate = completedCount > 0 ? Math.round((passedCount / completedCount) * 100) : null;

  return (
    <div className="space-y-4">
      <div
        className="flex items-center justify-between flex-wrap gap-3 rounded-[20px] p-4 sm:p-5"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
      >
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Live Class Standings</p>
          <h3 className="mt-1 text-[18px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>Grade Sheet</h3>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
            Computed as {gradingScale === 'rating' ? '1.0–5.0 ratings' : 'weighted percentages'} from this course&apos;s grading setup.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleExportCSV} className="btn-secondary !rounded-full flex items-center gap-1.5 text-xs">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          {!readOnly && (
            <button type="button" onClick={() => setShowSyncConfirm(true)} className="btn-primary !rounded-full flex items-center gap-1.5 text-xs" disabled={syncableStudents.length === 0}>
              <RefreshCw className="w-3.5 h-3.5" /> Sync Remarks
            </button>
          )}
        </div>
      </div>

      <ConfirmModal
        open={showSyncConfirm}
        title="Sync Remarks from Grades"
        message={`This will sync ${syncableStudents.length} active student(s): ${syncPreviewPassed} Passed (≤3.0, complete), ${syncPreviewFailed} Failed (>3.0, complete), and ${syncPreviewInc} Incomplete (missing activities or pending categories).${droppedCount > 0 ? ` ${droppedCount} Dropped / UD student(s) will stay unchanged.` : ''}`}
        confirmLabel="Sync Remarks"
        onConfirm={handleSyncRemarks}
        onCancel={() => setShowSyncConfirm(false)}
      />

      {/* Summary Strip + Passing Rate */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 rounded-[20px] p-2" style={{ backgroundColor: 'var(--tint-soft)' }}>
        <div className="rounded-[16px] p-3.5 text-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <p className="font-mono text-[24px] font-bold leading-none" style={{ color: 'var(--ink)' }}><CountUp value={(allStudents || students).length} /></p>
          <p className="eyebrow mt-1.5">Total</p>
        </div>
        <div className="rounded-[16px] p-3.5 text-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <p className="font-mono text-[24px] font-bold leading-none" style={{ color: 'var(--brand)' }}><CountUp value={passedCount} /></p>
          <p className="eyebrow mt-1.5">Passed</p>
        </div>
        <div className="rounded-[16px] p-3.5 text-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <p className="font-mono text-[24px] font-bold leading-none" style={{ color: 'var(--danger)' }}><CountUp value={failedCount} /></p>
          <p className="eyebrow mt-1.5">Failed</p>
        </div>
        <div className="rounded-[16px] p-3.5 text-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <p className="font-mono text-[24px] font-bold leading-none" style={{ color: incCount > 0 ? 'var(--amber-ink)' : 'var(--muted)' }}><CountUp value={incCount} /></p>
          <p className="eyebrow mt-1.5">{droppedCount > 0 ? `INC · ${droppedCount} Drp/UD` : 'Incomplete (INC)'}</p>
        </div>
        <div className="col-span-2 lg:col-span-1 rounded-[16px] p-3.5 flex flex-col justify-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="eyebrow">Pass Rate</span>
            <span className="font-mono font-bold" style={{ color: passRate == null ? 'var(--muted)' : passRate >= 75 ? 'var(--brand)' : 'var(--amber-ink)' }}>
              {passRate != null ? `${passRate}%` : '—'}
            </span>
          </div>
          <SegmentedProgress value={passRate ?? 0} segments={10} tone={passRate != null && passRate >= 75 ? 'brand' : 'amber'} height={6} />
        </div>
      </div>

      {/* Grade Table */}
      <div className="rounded-[20px] overflow-x-auto" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
        <table className="w-full">
          <thead>
            <tr style={{ backgroundColor: 'var(--tint-soft)', borderBottom: '1px solid var(--line)' }}>
              <th className="table-header w-10">#</th>
              <th className="table-header text-center">Rank</th>
              <th className="table-header">Student</th>
              {categoryColumns.map((category) => <th key={category.id} className="table-header text-center">{category.name} ({category.weight}%)</th>)}
              <th className="table-header text-center">Final {resultLabel}</th>
              <th className="table-header text-center">Status</th>
              <th className="table-header text-center">Remark</th>
              <th className="table-header text-center">Report</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {gradeData.map(({ student, percentage, gradePoint, components, resolved }, idx) => {
              const rank = rankMap.get(student.id);
              const rankBadgeStyle = rank === 1
                ? { backgroundColor: '#FEF3C7', color: '#B45309' }
                : rank === 2 || rank === 3
                  ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }
                  : { backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' };
              const gradeTextColor = resolved.code === 'PASSED'
                ? 'var(--brand)'
                : resolved.code === 'FAILED'
                  ? 'var(--danger)'
                  : resolved.code === 'INC'
                    ? 'var(--amber-ink)'
                    : resolved.code === 'UD'
                      ? 'var(--orange-ink)'
                      : 'var(--muted)';
              return (
                <tr key={student.id} style={{ borderColor: 'var(--line)' }}>
                  <td className="table-cell font-mono text-xs" style={{ color: 'var(--muted)' }}>{idx + 1}</td>
                  <td className="table-cell text-center">
                    {rank != null ? (
                      <span className="inline-block rounded-full px-2.5 py-0.5 font-mono text-xs font-bold" style={rankBadgeStyle}>
                        #{rank}
                      </span>
                    ) : (
                      <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>—</span>
                    )}
                  </td>
                  <td className="table-cell font-semibold whitespace-nowrap" style={{ color: 'var(--ink)' }}>
                    {student.lastName}, {student.firstName}
                  </td>
                  {categoryColumns.map((category) => {
                    const result = components.categories?.find((item) => item.id === category.id);
                    const formattedResult = formatCategoryResult(result);
                    return (
                      <td key={category.id} className="table-cell text-center font-mono text-xs">
                        {formattedResult ? (
                          <span className="font-semibold" style={{ color: result.rating <= 3.0 ? 'var(--brand)' : 'var(--danger)' }}>
                            {formattedResult}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--muted)' }}>—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="table-cell text-center" title={resolved.reason}>
                    {gradePoint != null ? (
                      <span className="font-mono font-bold text-base" style={{ color: gradeTextColor }}>
                        {gradingScale === 'rating' ? gradePoint.toFixed(1) : `${percentage.toFixed(1)}%`}
                      </span>
                    ) : (
                      <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>—</span>
                    )}
                  </td>
                  <td className="table-cell text-center">
                    <span
                      className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                      style={getRemarkToneStyle(resolved.tone)}
                      title={resolved.reason}
                    >
                      {resolved.shortLabel}
                    </span>
                  </td>
                  <td className="table-cell text-center">
                    <select
                      className={`text-xs rounded-full px-2.5 py-1 font-semibold border cursor-pointer ${getRemarkColor(student.remark)}`}
                      style={{ backgroundColor: 'var(--tint-soft)', borderColor: 'var(--line)' }}
                      value={student.remark || 'active'}
                      onChange={e => handleRemarkChange(student.id, e.target.value)}
                      disabled={readOnly}
                    >
                      {STUDENT_REMARK_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </td>
                  <td className="table-cell text-center">
                    <Link
                      to={`/student-grades/${student.id}`}
                      className="btn-icon-primary h-8 w-8 inline-flex items-center justify-center"
                      title="Open Student Grade Report"
                    >
                      <Eye className="w-4 h-4" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
