import { useParams, Link } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { computeFinalGrade, resolveStudentRemark } from '../utils/gradeComputation';
import { formatDate } from '../utils/helpers';
import { ArrowLeft, GraduationCap, Printer, UserRound, CheckCircle2, CalendarCheck, FileText, Activity, Award, Sparkles } from '../icons';
import GradePrediction from '../components/GradePrediction';
import { EmptyState, Reveal, SegmentedProgress } from '../components/ui/DesignPrimitives';

function AssessmentDetailCard({ title, icon, items, studentId }) {
  const CardIcon = icon;
  if (!items || items.length === 0) return null;
  const earned = items.reduce((sum, item) => {
    const s = item.scores?.find(sc => sc.studentId === studentId);
    return sum + (s?.score != null ? Number(s.score) : 0);
  }, 0);
  const max = items.reduce((sum, item) => {
    const s = item.scores?.find(sc => sc.studentId === studentId);
    return s?.score != null ? sum + Number(item.maxScore || 0) : sum;
  }, 0);
  const overallPct = max > 0 ? Math.round((earned / max) * 100) : null;

  return (
    <Reveal
      className="rounded-[20px] overflow-hidden print:hidden"
      style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[12px]" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
            <CardIcon className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-[16px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>{title}</h3>
            <p className="text-xs font-mono" style={{ color: 'var(--muted)' }}>{items.length} item{items.length !== 1 ? 's' : ''}</p>
          </div>
        </div>
        {overallPct != null && (
          <div className="flex items-center gap-2">
            <span className="badge-mono text-xs">{earned} / {max}</span>
            <span
              className="rounded-full px-2.5 py-1 font-mono text-xs font-bold"
              style={overallPct >= 50
                ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }
                : { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
            >
              {overallPct}%
            </span>
          </div>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ backgroundColor: 'var(--tint-soft)' }}>
              <th className="px-5 py-3 text-left eyebrow">Title</th>
              <th className="px-4 py-3 text-left eyebrow">Date</th>
              <th className="px-4 py-3 text-center eyebrow">Score</th>
              <th className="px-4 py-3 text-center eyebrow">Max</th>
              <th className="px-5 py-3 text-right eyebrow">%</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {items.map((item) => {
              const s = item.scores?.find(sc => sc.studentId === studentId);
              const score = s?.score;
              const pct = score != null && Number(item.maxScore) > 0 ? Math.round((Number(score) / Number(item.maxScore)) * 100) : null;
              return (
                <tr key={item.id} style={{ borderColor: 'var(--line)' }}>
                  <td className="px-5 py-3 font-semibold" style={{ color: 'var(--ink)' }}>{item.title || item.name}</td>
                  <td className="px-4 py-3 text-xs font-mono" style={{ color: 'var(--muted)' }}>{formatDate(item.date)}</td>
                  <td className="px-4 py-3 text-center font-mono font-bold" style={{ color: score != null ? 'var(--ink)' : 'var(--muted)' }}>
                    {score != null ? score : '—'}
                  </td>
                  <td className="px-4 py-3 text-center font-mono text-xs" style={{ color: 'var(--muted)' }}>{item.maxScore}</td>
                  <td className="px-5 py-3 text-right">
                    {pct != null ? (
                      <span
                        className="inline-block rounded-full px-2.5 py-0.5 font-mono text-xs font-bold"
                        style={pct >= 50
                          ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }
                          : { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
                      >
                        {pct}%
                      </span>
                    ) : (
                      <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Reveal>
  );
}

export default function StudentGradeView() {
  const { studentId } = useParams();
  const { data, getGradeSettingsForCourse } = useData();

  const student = data.students.find(s => s.id === studentId);
  if (!student) {
    return (
      <div className="workspace-page">
        <EmptyState
          icon={GraduationCap}
          title="Student not found"
          description="This student record could not be located or may have been removed."
          action={
            <Link to="/student-grades" className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
              <ArrowLeft className="w-4 h-4" /> Back to Student Grades
            </Link>
          }
        />
      </div>
    );
  }

  if (['dropped', 'unofficially_dropped'].includes(student.remark)) {
    return (
      <div className="workspace-page">
        <EmptyState
          icon={GraduationCap}
          title="Grade report unavailable"
          description="Grade viewing is disabled for dropped or unofficially dropped learners."
          action={
            <Link to="/student-grades" className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
              <ArrowLeft className="w-4 h-4" /> Back to Student Grades
            </Link>
          }
        />
      </div>
    );
  }

  const section = data.sections.find(s => s.id === student.sectionId);
  const course = section ? data.courses.find(c => c.id === section.courseId) : null;
  const gradeSettings = getGradeSettingsForCourse(course?.id);
  const semester = course?.semesterId ? data.semesters?.find(s => s.id === course.semesterId) : null;
  const academicYear = semester?.academicYearId ? data.academicYears?.find(a => a.id === semester.academicYearId) : null;

  const sectionWritten = data.writtenAssessments.filter(w => w.sectionId === student.sectionId);
  const sectionActivities = data.performanceActivities.filter(p => p.sectionId === student.sectionId);
  const sectionAttendance = data.attendanceRecords.filter(a => a.sectionId === student.sectionId);
  const sectionExams = data.majorExams.filter(m => m.sectionId === student.sectionId);
  const sectionCustom = (data.customAssessments || []).filter(a => a.sectionId === student.sectionId);

  const gradeResult = computeFinalGrade(student.id, {
    writtenAssessments: sectionWritten,
    performanceActivities: sectionActivities,
    attendanceRecords: sectionAttendance,
    majorExams: sectionExams,
    customAssessments: sectionCustom,
  }, gradeSettings);
  const categoryResults = gradeResult.components.categories || [];
  const gradingScale = gradeSettings?.scale || categoryResults[0]?.scale || 'rating';
  const resultLabel = gradingScale === 'rating' ? 'Rating' : 'Percentage';

  // Attendance details — include all section attendance records
  const attendanceDetails = sectionAttendance
    .map(rec => {
      const status = rec.records?.[student.id]
        || rec.entries?.find(e => e.studentId === student.id)?.status
        || (rec.status === 'no_class' ? 'no_class' : null);
      return { date: rec.date, status };
    })
    .filter(a => a.status)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  const attendancePresent = attendanceDetails.filter(a => a.status === 'present').length;
  const attendanceExcuse = attendanceDetails.filter(a => a.status === 'excuse').length;
  const attendanceAbsent = attendanceDetails.filter(a => a.status === 'absent').length;
  const attendanceNC = attendanceDetails.filter(a => a.status === 'no_class').length;
  const totalEffectiveDays = Math.max(0, sectionAttendance.length - attendanceNC);

  const handlePrint = () => { window.print(); };

  const resolvedRemark = resolveStudentRemark(student, gradeResult);
  const remarkLabel = resolvedRemark.fullLabel;

  // Totals for assessment tables
  const writtenTotalEarned = sectionWritten.reduce((sum, w) => {
    const s = w.scores?.find(sc => sc.studentId === student.id);
    return sum + (s?.score != null ? Number(s.score) : 0);
  }, 0);
  const writtenTotalMax = sectionWritten.reduce((sum, w) => {
    const s = w.scores?.find(sc => sc.studentId === student.id);
    return s?.score != null ? sum + Number(w.maxScore) : sum;
  }, 0);

  const actTotalEarned = sectionActivities.reduce((sum, a) => {
    const s = a.scores?.find(sc => sc.studentId === student.id);
    return sum + (s?.score != null ? Number(s.score) : 0);
  }, 0);
  const actTotalMax = sectionActivities.reduce((sum, a) => {
    const s = a.scores?.find(sc => sc.studentId === student.id);
    return s?.score != null ? sum + Number(a.maxScore) : sum;
  }, 0);

  const examTotalEarned = sectionExams.reduce((sum, ex) => {
    const s = ex.scores?.find(sc => sc.studentId === student.id);
    return sum + (s?.score != null ? Number(s.score) : 0);
  }, 0);
  const examTotalMax = sectionExams.reduce((sum, ex) => {
    const s = ex.scores?.find(sc => sc.studentId === student.id);
    return s?.score != null ? sum + Number(ex.maxScore) : sum;
  }, 0);

  const initials = `${student.firstName?.charAt(0) || ''}${student.lastName?.charAt(0) || ''}`.toUpperCase() || 'S';
  const attendanceRate = totalEffectiveDays > 0
    ? Math.round(((attendancePresent + attendanceExcuse * 0.5) / totalEffectiveDays) * 100)
    : null;
  const heroClass = resolvedRemark.code === 'PASSED'
    ? 'hero-emerald'
    : resolvedRemark.code === 'FAILED'
      ? 'hero-danger'
      : 'hero-ink';

  return (
    <div className="workspace-page space-y-6 max-w-5xl mx-auto" id="grade-report">
      {/* ═══════════════ WEB VIEW HEADER (hidden in print) ═══════════════ */}
      <Reveal className="print:hidden flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/student-grades" className="inline-flex items-center gap-1.5 text-xs font-semibold mb-2.5 transition" style={{ color: 'var(--muted)' }}>
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Student Grades
          </Link>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Official Academic Transcript</p>
          <h1 className="mt-1.5 text-[30px] font-bold tracking-[-0.032em] sm:text-[36px]" style={{ color: 'var(--ink)' }}>
            Student Grade Report
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/students/${student.id}`} className="btn-secondary !rounded-full inline-flex items-center gap-2 text-xs">
            <UserRound className="w-4 h-4" /> Learner Profile
          </Link>
          <button type="button" onClick={handlePrint} className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
        </div>
      </Reveal>

      {/* ═══════════════ PRINT-ONLY FORMAL DOCUMENT ═══════════════ */}
      <div className="hidden print:block print-report">
        {/* ── Document Header ── */}
        <div className="report-header">
          <img src="/esims-icon.png?v=4" alt="eSIMS" className="report-logo-img" />
          <h1 className="report-title">STUDENT INFORMATION MANAGEMENT SYSTEM</h1>
          <p className="report-subtitle">Official Student Grade Report</p>
          <div className="report-header-line" />
        </div>

        {/* ── Student Information ── */}
        <table className="info-table">
          <tbody>
            <tr>
              <td className="info-label">Student Name</td>
              <td className="info-value" colSpan="3">
                <strong>{student.lastName}, {student.firstName} {student.middleName || ''}</strong>
              </td>
            </tr>
            <tr>
              <td className="info-label">Student No.</td>
              <td className="info-value">{student.studentNumber || '—'}</td>
              <td className="info-label">Gender</td>
              <td className="info-value">{student.gender || '—'}</td>
            </tr>
            <tr>
              <td className="info-label">Course / Subject</td>
              <td className="info-value">{course?.name || '—'}</td>
              <td className="info-label">Section</td>
              <td className="info-value">{section?.name || '—'}</td>
            </tr>
            <tr>
              <td className="info-label">Semester</td>
              <td className="info-value">{semester?.name || course?.semester || '—'}</td>
              <td className="info-label">Academic Year</td>
              <td className="info-value">{academicYear?.name || '—'}</td>
            </tr>
            <tr>
              <td className="info-label">Email</td>
              <td className="info-value">{student.email || '—'}</td>
              <td className="info-label">Contact</td>
              <td className="info-value">{student.contact || '—'}</td>
            </tr>
            <tr>
              <td className="info-label">Home Address</td>
              <td className="info-value" colSpan="3">{student.address || '—'}</td>
            </tr>
            <tr>
              <td className="info-label">Parent / Guardian</td>
              <td className="info-value">{student.parentName || '—'}</td>
              <td className="info-label">Relationship</td>
              <td className="info-value">{student.parentRelationship || '—'}</td>
            </tr>
            <tr>
              <td className="info-label">Parent Contact</td>
              <td className="info-value">{student.parentContact || '—'}</td>
              <td className="info-label">Parent Email</td>
              <td className="info-value">{student.parentEmail || '—'}</td>
            </tr>
            <tr>
              <td className="info-label">Parent Address</td>
              <td className="info-value" colSpan="3">{student.parentAddress || '—'}</td>
            </tr>
            <tr>
              <td className="info-label">Status</td>
              <td className="info-value" colSpan="3">
                {remarkLabel}
                {resolvedRemark.code === 'INC' ? ` (${resolvedRemark.reason})` : ''}
              </td>
            </tr>
          </tbody>
        </table>

        {/* ── Final Grade Box ── */}
        <div className="final-grade-box">
          <div className="final-grade-row">
            <div className="final-grade-item">
              <span className="final-grade-label">Final Grade Point</span>
              <span className="final-grade-value">{gradeResult.gradePoint != null ? gradeResult.gradePoint.toFixed(2) : 'N/A'}</span>
            </div>
            <div className="final-grade-item">
              <span className="final-grade-label">Percentage</span>
              <span className="final-grade-value">{gradeResult.percentage != null ? `${gradeResult.percentage.toFixed(2)}%` : 'N/A'}</span>
            </div>
            <div className="final-grade-item">
              <span className="final-grade-label">Remarks</span>
              <span
                className={`final-grade-value ${
                  resolvedRemark.code === 'PASSED'
                    ? 'status-passed'
                    : resolvedRemark.code === 'FAILED'
                      ? 'status-failed'
                      : resolvedRemark.code === 'INC'
                        ? 'status-inc'
                        : ''
                }`}
              >
                {resolvedRemark.shortLabel}
              </span>
            </div>
          </div>
        </div>

        {/* ── Grade Summary ── */}
        <h2 className="section-heading">GRADE SUMMARY</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>Component</th>
              <th style={{ width: '15%' }}>Weight</th>
              <th style={{ width: '18%' }}>Weighted Score</th>
              <th style={{ width: '15%' }}>Rating</th>
            </tr>
          </thead>
          <tbody>
            {categoryResults.flatMap((category) => [category, ...(category.subcategories || []).map((part) => ({ ...part, isPart: true }))]).map((category) => (
              <tr key={category.id}>
                <td style={category.isPart ? { paddingLeft: 18 } : undefined}>{category.name}</td>
                <td className="text-center">{category.weight}%</td>
                <td className="text-center">{category.weightedScore != null ? `${category.weightedScore.toFixed(2)} / ${category.weight}` : '—'}</td>
                <td className="text-center font-semibold">{category.rating != null ? category.rating.toFixed(2) : '—'}</td>
              </tr>
            ))}
            <tr className="total-row">
              <td><strong>TOTAL</strong></td>
              <td className="text-center"><strong>100%</strong></td>
              <td className="text-center"><strong>{gradeResult.percentage != null ? `${gradeResult.percentage.toFixed(2)} / 100` : '—'}</strong></td>
              <td className="text-center"><strong>{gradeResult.gradePoint != null ? gradeResult.gradePoint.toFixed(2) : '—'}</strong></td>
            </tr>
          </tbody>
        </table>

        {/* ── Written Assessments Detail ── */}
        {sectionWritten.length > 0 && (
          <>
            <h2 className="section-heading">WRITTEN ASSESSMENTS</h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '5%' }}>#</th>
                  <th>Assessment Title</th>
                  <th style={{ width: '14%' }}>Date</th>
                  <th style={{ width: '10%' }}>Score</th>
                  <th style={{ width: '10%' }}>Max</th>
                  <th style={{ width: '10%' }}>%</th>
                </tr>
              </thead>
              <tbody>
                {sectionWritten.map((w, i) => {
                  const s = w.scores?.find(sc => sc.studentId === student.id);
                  const score = s?.score;
                  const pct = score != null ? ((score / w.maxScore) * 100).toFixed(1) : null;
                  return (
                    <tr key={w.id}>
                      <td className="text-center">{i + 1}</td>
                      <td>{w.title}</td>
                      <td className="text-center">{formatDate(w.date)}</td>
                      <td className="text-center">{score != null ? score : '—'}</td>
                      <td className="text-center">{w.maxScore}</td>
                      <td className="text-center">{pct != null ? `${pct}%` : '—'}</td>
                    </tr>
                  );
                })}
                <tr className="total-row">
                  <td colSpan="3" style={{ textAlign: 'right' }}><strong>Total</strong></td>
                  <td className="text-center"><strong>{writtenTotalEarned}</strong></td>
                  <td className="text-center"><strong>{writtenTotalMax}</strong></td>
                  <td className="text-center"><strong>{writtenTotalMax > 0 ? `${((writtenTotalEarned / writtenTotalMax) * 100).toFixed(1)}%` : '—'}</strong></td>
                </tr>
              </tbody>
            </table>
          </>
        )}

        {/* ── Activities Detail ── */}
        {sectionActivities.length > 0 && (
          <>
            <h2 className="section-heading">CLASS PERFORMANCE — ACTIVITIES</h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '5%' }}>#</th>
                  <th>Activity Title</th>
                  <th style={{ width: '14%' }}>Date</th>
                  <th style={{ width: '10%' }}>Score</th>
                  <th style={{ width: '10%' }}>Max</th>
                  <th style={{ width: '10%' }}>%</th>
                </tr>
              </thead>
              <tbody>
                {sectionActivities.map((a, i) => {
                  const s = a.scores?.find(sc => sc.studentId === student.id);
                  const score = s?.score;
                  const pct = score != null ? ((score / a.maxScore) * 100).toFixed(1) : null;
                  return (
                    <tr key={a.id}>
                      <td className="text-center">{i + 1}</td>
                      <td>{a.title}</td>
                      <td className="text-center">{formatDate(a.date)}</td>
                      <td className="text-center">{score != null ? score : '—'}</td>
                      <td className="text-center">{a.maxScore}</td>
                      <td className="text-center">{pct != null ? `${pct}%` : '—'}</td>
                    </tr>
                  );
                })}
                <tr className="total-row">
                  <td colSpan="3" style={{ textAlign: 'right' }}><strong>Total</strong></td>
                  <td className="text-center"><strong>{actTotalEarned}</strong></td>
                  <td className="text-center"><strong>{actTotalMax}</strong></td>
                  <td className="text-center"><strong>{actTotalMax > 0 ? `${((actTotalEarned / actTotalMax) * 100).toFixed(1)}%` : '—'}</strong></td>
                </tr>
              </tbody>
            </table>
          </>
        )}

        {/* ── Major Exams Detail ── */}
        {sectionExams.length > 0 && (
          <>
            <h2 className="section-heading">MAJOR EXAMINATIONS</h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '5%' }}>#</th>
                  <th>Examination Title</th>
                  <th style={{ width: '14%' }}>Date</th>
                  <th style={{ width: '10%' }}>Score</th>
                  <th style={{ width: '10%' }}>Max</th>
                  <th style={{ width: '10%' }}>%</th>
                </tr>
              </thead>
              <tbody>
                {sectionExams.map((ex, i) => {
                  const s = ex.scores?.find(sc => sc.studentId === student.id);
                  const score = s?.score;
                  const pct = score != null ? ((score / ex.maxScore) * 100).toFixed(1) : null;
                  return (
                    <tr key={ex.id}>
                      <td className="text-center">{i + 1}</td>
                      <td>{ex.title}</td>
                      <td className="text-center">{formatDate(ex.date)}</td>
                      <td className="text-center">{score != null ? score : '—'}</td>
                      <td className="text-center">{ex.maxScore}</td>
                      <td className="text-center">{pct != null ? `${pct}%` : '—'}</td>
                    </tr>
                  );
                })}
                <tr className="total-row">
                  <td colSpan="3" style={{ textAlign: 'right' }}><strong>Total</strong></td>
                  <td className="text-center"><strong>{examTotalEarned}</strong></td>
                  <td className="text-center"><strong>{examTotalMax}</strong></td>
                  <td className="text-center"><strong>{examTotalMax > 0 ? `${((examTotalEarned / examTotalMax) * 100).toFixed(1)}%` : '—'}</strong></td>
                </tr>
              </tbody>
            </table>
          </>
        )}

        {/* ── Attendance Summary ── */}
        {attendanceDetails.length > 0 && (
          <>
            <h2 className="section-heading">ATTENDANCE RECORD</h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th style={{ width: '15%' }}>Count</th>
                  <th style={{ width: '15%' }}>Rate</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>Present</td><td className="text-center">{attendancePresent}</td><td className="text-center">{totalEffectiveDays > 0 ? `${((attendancePresent / totalEffectiveDays) * 100 || 0).toFixed(1)}%` : '—'}</td></tr>
                <tr><td>Excused</td><td className="text-center">{attendanceExcuse}</td><td className="text-center">{totalEffectiveDays > 0 ? `${((attendanceExcuse / totalEffectiveDays) * 100 || 0).toFixed(1)}%` : '—'}</td></tr>
                <tr><td>Absent</td><td className="text-center">{attendanceAbsent}</td><td className="text-center">{totalEffectiveDays > 0 ? `${((attendanceAbsent / totalEffectiveDays) * 100 || 0).toFixed(1)}%` : '—'}</td></tr>
                {attendanceNC > 0 && <tr className="sub-row"><td>No Class</td><td className="text-center">{attendanceNC}</td><td className="text-center">—</td></tr>}
                <tr className="total-row"><td><strong>Total Days</strong></td><td className="text-center"><strong>{sectionAttendance.length}</strong></td><td className="text-center">—</td></tr>
              </tbody>
            </table>
          </>
        )}

        {/* ── Grading System Reference ── */}
        <h2 className="section-heading">GRADING SYSTEM REFERENCE</h2>
        <div className="grading-ref">
          <div className="grading-ref-block">
            <p className="grading-ref-title">Configured Grading Components</p>
            <p>{categoryResults.map((category) => `${category.name} — ${category.weight}%`).join(' | ')}</p>
          </div>
          <div className="grading-ref-block">
            <p className="grading-ref-title">Grading Scale</p>
            <p>1.00 – 3.00 = <strong>PASSED</strong> &nbsp;&nbsp;|&nbsp;&nbsp; 3.01 – 5.00 = <strong>FAILED</strong> &nbsp;&nbsp;|&nbsp;&nbsp; Incomplete Grades = <strong>INC</strong></p>
          </div>
        </div>

        {/* ── Signature Lines ── */}
        <div className="signature-section">
          <div className="signature-block">
            <div className="signature-line" />
            <p className="signature-name">Instructor / Professor</p>
            <p className="signature-title">Signature Over Printed Name</p>
          </div>
        </div>

        {/* ── Footer ── */}
        <div className="report-footer">
          <p>This is a system-generated document. &nbsp;|&nbsp; Date Generated: {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} &nbsp;|&nbsp; eSIMS v1.5</p>
        </div>
      </div>

      {/* ═══════════════ WEB-ONLY EXECUTIVE CONTENT (hidden in print) ═══════════════ */}

      {/* Executive GPA Hero Card */}
      <Reveal delay={40} className={`${heroClass} rounded-[24px] p-6 sm:p-7 print:hidden`}>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-[20px] text-xl sm:text-2xl font-bold text-white"
              style={{ backgroundColor: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.22)' }}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                  {student.studentNumber || 'No Student ID'}
                </span>
                <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  {remarkLabel}
                </span>
              </div>
              <h2 className="mt-2 truncate text-[22px] sm:text-[26px] font-bold tracking-[-0.025em] text-white">
                {student.lastName}, {student.firstName} {student.middleName ? `${student.middleName.charAt(0)}.` : ''}
              </h2>
              <p className="mt-0.5 truncate text-sm text-white/80">
                {course?.name || 'Course unassigned'} · {section?.name || '—'}
                {semester?.name || course?.semester ? ` · ${semester?.name || course?.semester}` : ''}
                {academicYear?.name ? ` (${academicYear.name})` : ''}
              </p>
            </div>
          </div>

          <div className="rounded-[20px] bg-black/20 backdrop-blur-sm px-6 py-4 text-left lg:text-right shrink-0 border border-white/10">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/75">
              Final {resultLabel}
            </p>
            {gradeResult.gradePoint != null ? (
              <>
                <p className="mt-1 font-mono text-[42px] font-bold leading-none tracking-[-0.04em] text-white">
                  {gradingScale === 'rating' ? gradeResult.gradePoint.toFixed(2) : `${gradeResult.percentage.toFixed(1)}%`}
                </p>
                <div className="mt-2 flex items-center lg:justify-end gap-2">
                  <span className="font-mono text-xs text-white/80">
                    {gradingScale === 'rating' ? `${gradeResult.percentage?.toFixed(1)}% weighted` : `${gradeResult.gradePoint.toFixed(2)} GP`}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      resolvedRemark.code === 'INC'
                        ? 'bg-amber-400 text-[#101613]'
                        : 'bg-white text-[#101613]'
                    }`}
                    title={resolvedRemark.reason}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {resolvedRemark.shortLabel}
                  </span>
                </div>
                {resolvedRemark.code === 'INC' && (
                  <p className="mt-1.5 text-[11px] text-amber-200 max-w-[260px] lg:ml-auto">
                    {resolvedRemark.reason}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="mt-1 font-mono text-[38px] font-bold leading-none text-white/60">—</p>
                <div className="mt-2 flex items-center lg:justify-end gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold text-[#101613]">
                    {resolvedRemark.shortLabel}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-white/75">{resolvedRemark.reason}</p>
              </>
            )}
          </div>
        </div>
      </Reveal>

      {/* Grade Breakdown Grid */}
      <Reveal delay={80} className="rounded-[20px] p-5 sm:p-6 print:hidden" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <p className="eyebrow" style={{ color: 'var(--brand)' }}>Weighted Components</p>
            <h3 className="mt-1 text-[18px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>Grade Breakdown</h3>
          </div>
          <span className="badge-mono text-xs">{categoryResults.length} criteria</span>
        </div>
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {categoryResults.map((category) => {
            const pctFill = category.weightedScore != null && category.weight > 0
              ? Math.min(100, Math.round((category.weightedScore / category.weight) * 100))
              : 0;
            const isPassing = category.rating != null ? category.rating <= 3.0 : true;
            return (
              <div key={category.id} className="rounded-[16px] p-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate" style={{ color: 'var(--ink)' }}>{category.name}</p>
                    <p className="mt-0.5 text-xs font-mono" style={{ color: 'var(--muted)' }}>
                      Weight: {category.weight}% · {category.weightedScore != null ? `${category.weightedScore.toFixed(2)} / ${category.weight} pts` : 'Not graded'}
                    </p>
                    {category.subcategories?.map((part) => (
                      <p key={part.id} className="text-xs font-mono" style={{ color: 'var(--muted)' }}>
                        {part.name}: {part.weightedScore != null ? `${part.weightedScore.toFixed(2)} / ${part.weight}` : '—'}
                      </p>
                    ))}
                  </div>
                  <p
                    className="font-mono text-[24px] font-bold leading-none shrink-0"
                    style={{
                      color: category.rating == null ? 'var(--muted)' : isPassing ? 'var(--brand)' : 'var(--danger)',
                    }}
                  >
                    {gradingScale === 'rating'
                      ? (category.rating != null ? category.rating.toFixed(2) : '—')
                      : (category.percentageScore != null ? `${category.percentageScore.toFixed(1)}%` : '—')}
                  </p>
                </div>
                <div className="mt-3">
                  <SegmentedProgress
                    value={pctFill}
                    segments={14}
                    tone={category.rating == null ? 'ink' : isPassing ? 'brand' : 'danger'}
                    height={6}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Reveal>

      {/* Assessment Detail Cards (Written, Activities, Major Exams, Custom) */}
      <AssessmentDetailCard title="Written Assessments" icon={FileText} items={sectionWritten} studentId={student.id} />
      <AssessmentDetailCard title="Class Performance Activities" icon={Activity} items={sectionActivities} studentId={student.id} />
      <AssessmentDetailCard title="Major Examinations" icon={Award} items={sectionExams} studentId={student.id} />
      <AssessmentDetailCard title="Custom & Subtask Assessments" icon={Sparkles} items={sectionCustom} studentId={student.id} />

      {/* Attendance Detail */}
      {attendanceDetails.length > 0 && (
        <Reveal className="rounded-[20px] p-5 sm:p-6 print:hidden" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-[12px]" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                <CalendarCheck className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-[16px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>Attendance Record</h3>
                <p className="text-xs font-mono" style={{ color: 'var(--muted)' }}>{attendanceDetails.length} logged session{attendanceDetails.length !== 1 ? 's' : ''}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs font-mono font-semibold">
              <span className="rounded-full px-2.5 py-1" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>Present {attendancePresent}</span>
              <span className="rounded-full px-2.5 py-1" style={{ backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }}>Excused {attendanceExcuse}</span>
              <span className="rounded-full px-2.5 py-1" style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}>Absent {attendanceAbsent}</span>
            </div>
          </div>

          {attendanceRate != null && (
            <div className="mb-4 rounded-[14px] p-3.5" style={{ backgroundColor: 'var(--tint-soft)' }}>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold" style={{ color: 'var(--ink)' }}>Attendance Rate</span>
                <span className="font-mono font-bold" style={{ color: attendanceRate >= 75 ? 'var(--brand)' : 'var(--danger)' }}>{attendanceRate}%</span>
              </div>
              <SegmentedProgress value={attendanceRate} segments={18} tone={attendanceRate >= 75 ? 'brand' : 'danger'} height={7} />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {attendanceDetails.map((a, i) => {
              const chipStyle = a.status === 'present'
                ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }
                : a.status === 'excuse'
                  ? { backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }
                  : a.status === 'no_class'
                    ? { backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }
                    : { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' };
              return (
                <div key={i} className="px-3 py-2 rounded-[12px] text-xs font-semibold" style={chipStyle}>
                  <p className="font-mono text-[11px]">{formatDate(a.date)}</p>
                  <p className="capitalize mt-0.5 text-[10px] opacity-85">{a.status === 'no_class' ? 'No Class' : a.status}</p>
                </div>
              );
            })}
          </div>
        </Reveal>
      )}

      {/* Learner & Guardian Contact Snapshot */}
      <Reveal className="rounded-[20px] p-5 sm:p-6 print:hidden" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
        <p className="eyebrow" style={{ color: 'var(--brand)' }}>Record Details</p>
        <h3 className="mt-1 text-[17px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>Learner &amp; Guardian Information</h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2 text-sm">
          <div className="rounded-[16px] p-4 space-y-1.5" style={{ backgroundColor: 'var(--tint-soft)' }}>
            <p className="eyebrow mb-2">Learner</p>
            <p><span style={{ color: 'var(--muted)' }}>Gender:</span> <span className="font-semibold" style={{ color: 'var(--ink)' }}>{student.gender || '—'}</span></p>
            <p><span style={{ color: 'var(--muted)' }}>Email:</span> <span className="font-semibold" style={{ color: 'var(--ink)' }}>{student.email || '—'}</span></p>
            <p><span style={{ color: 'var(--muted)' }}>Contact:</span> <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{student.contact || '—'}</span></p>
            <p><span style={{ color: 'var(--muted)' }}>Address:</span> <span className="font-medium" style={{ color: 'var(--ink)' }}>{student.address || '—'}</span></p>
          </div>
          <div className="rounded-[16px] p-4 space-y-1.5" style={{ backgroundColor: 'var(--tint-soft)' }}>
            <p className="eyebrow mb-2">Parent / Guardian</p>
            <p><span style={{ color: 'var(--muted)' }}>Name:</span> <span className="font-semibold" style={{ color: 'var(--ink)' }}>{student.parentName || '—'}</span></p>
            <p><span style={{ color: 'var(--muted)' }}>Relationship:</span> <span className="font-semibold" style={{ color: 'var(--ink)' }}>{student.parentRelationship || '—'}</span></p>
            <p><span style={{ color: 'var(--muted)' }}>Contact:</span> <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{student.parentContact || '—'}</span></p>
            <p><span style={{ color: 'var(--muted)' }}>Email:</span> <span className="font-medium" style={{ color: 'var(--ink)' }}>{student.parentEmail || '—'}</span></p>
          </div>
        </div>
      </Reveal>

      {/* Grade Prediction Calculator */}
      <GradePrediction
        studentId={student.id}
        writtenAssessments={sectionWritten}
        performanceActivities={sectionActivities}
        attendanceRecords={sectionAttendance}
        majorExams={sectionExams}
        customAssessments={(data.customAssessments || []).filter(a => a.sectionId === student.sectionId)}
        gradeSettings={gradeSettings}
      />

      {/* Grading Formula Reference (web) */}
      <Reveal className="rounded-[20px] p-5 sm:p-6 print:hidden" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
        <p className="eyebrow">Reference</p>
        <h3 className="mt-1 text-[16px] font-bold mb-4" style={{ color: 'var(--ink)' }}>Grading Formula &amp; Scale</h3>
        <div className="grid gap-3 md:grid-cols-3 text-xs">
          <div className="p-4 rounded-[16px]" style={{ backgroundColor: 'var(--tint-soft)' }}>
            <p className="font-bold" style={{ color: 'var(--ink)' }}>Component Rating</p>
            <p className="font-mono mt-1.5" style={{ color: 'var(--muted)' }}>Rating = 5 − 4 × (Score ÷ Max)</p>
          </div>
          <div className="p-4 rounded-[16px]" style={{ backgroundColor: 'var(--tint-soft)' }}>
            <p className="font-bold" style={{ color: 'var(--ink)' }}>Final Rating</p>
            <p className="font-mono mt-1.5" style={{ color: 'var(--muted)' }}>Rating = 5 − 4 × (Weighted ÷ 100)</p>
          </div>
          <div className="p-4 rounded-[16px]" style={{ backgroundColor: 'var(--brand-tint)' }}>
            <p className="font-bold" style={{ color: 'var(--brand-ink)' }}>Passing Standard</p>
            <p className="font-mono mt-1.5 font-semibold" style={{ color: 'var(--brand-ink)' }}>1.00–3.00 PASS · 3.01–5.00 FAIL</p>
          </div>
        </div>
      </Reveal>

      {/* ═══════════════ PRINT STYLES ═══════════════ */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 0.8in 0.75in 0.85in;
          }

          /* ── Hide ALL app chrome ── */
          aside, nav, header, footer,
          .print\\:hidden,
          [class*="print\\:hidden"],
          .fixed {
            display: none !important;
          }

          /* ── Reset body ── */
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            color: #111 !important;
            font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif !important;
            font-size: 11px !important;
            line-height: 1.5 !important;
            -webkit-print-color-adjust: economy !important;
            print-color-adjust: economy !important;
          }

          /* Keep printed reports crisp and clean without background colors */
          .print-report,
          .print-report * {
            color: #111 !important;
            background: transparent !important;
            background-color: transparent !important;
            background-image: none !important;
            text-shadow: none !important;
            box-shadow: none !important;
            -webkit-font-smoothing: antialiased !important;
          }

          /* ── Make content fill page ── */
          div.min-h-screen {
            display: block !important;
            min-height: auto !important;
          }
          div.min-h-screen > *:not(#grade-report):not(:has(#grade-report)) {
            display: none !important;
          }
          div.min-h-screen > div.flex-1,
          div.min-h-screen > div.flex-1 > main {
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            overflow: visible !important;
          }
          #grade-report {
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          /* Remove card styles */
          .card {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            border-radius: 0 !important;
            background: transparent !important;
          }

          /* ── Show the formal print document ── */
          .print-report {
            display: block !important;
          }

          /* ── Report Header ── */
          .report-header {
            text-align: center;
            margin-bottom: 24px;
            padding-bottom: 14px;
          }
          .report-logo-img {
            width: 48px;
            height: 48px;
            margin: 0 auto 8px;
            display: block;
            border-radius: 10px;
            object-fit: contain;
          }
          .report-logo {
            width: 44px;
            height: 44px;
            margin: 0 auto 8px;
            background: transparent !important;
            color: #1e3a5f !important;
            border: 2px solid #1e3a5f !important;
            font-size: 24px;
            font-weight: 800;
            line-height: 40px;
            text-align: center;
            border-radius: 8px;
          }
          .report-title {
            font-size: 15px !important;
            font-weight: 800 !important;
            letter-spacing: 1.5px;
            color: #1e3a5f !important;
            margin: 0 0 2px 0 !important;
          }
          .report-subtitle {
            font-size: 11px;
            color: #555;
            letter-spacing: 0.5px;
            margin: 0;
          }
          .report-header-line {
            margin-top: 10px;
            height: 2px;
            background: #1e3a5f !important;
            border-radius: 1px;
          }

          /* ── Info Table ── */
          .info-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 16px;
            font-size: 10.5px;
          }
          .info-table td {
            padding: 5px 10px;
            border: 1px solid #bbb !important;
            vertical-align: top;
            background: transparent !important;
          }
          .info-label {
            width: 18%;
            font-weight: 700;
            color: #111 !important;
            background: transparent !important;
          }
          .info-value {
            color: #111;
          }

          /* ── Final Grade Box ── */
          .final-grade-box {
            margin: 16px 0;
            border: 2px solid #1e3a5f !important;
            border-radius: 6px;
            padding: 12px 16px;
            background: transparent !important;
          }
          .final-grade-row {
            display: flex;
            justify-content: space-around;
            text-align: center;
          }
          .final-grade-item {
            flex: 1;
          }
          .final-grade-label {
            display: block;
            font-size: 9px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 1px;
            color: #555;
            margin-bottom: 4px;
          }
          .final-grade-value {
            font-size: 20px;
            font-weight: 800;
            color: #1e3a5f;
          }
          .status-passed { color: #16a34a !important; }
          .status-failed { color: #dc2626 !important; }
          .status-inc { color: #d97706 !important; }

          /* ── Section Headings ── */
          .section-heading {
            font-size: 11px !important;
            font-weight: 700 !important;
            text-transform: uppercase;
            letter-spacing: 1.5px;
            color: #1e3a5f !important;
            border-bottom: 2px solid #1e3a5f;
            padding-bottom: 4px;
            margin: 20px 0 8px 0 !important;
            page-break-after: avoid;
          }

          /* ── Data Tables ── */
          .data-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 6px;
            font-size: 10px;
            page-break-inside: avoid;
          }
          .data-table th {
            background: transparent !important;
            background-color: transparent !important;
            color: #111 !important;
            font-weight: 700;
            font-size: 9px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            padding: 6px 8px;
            text-align: left;
            border: 1px solid #777 !important;
            border-bottom: 2px solid #111 !important;
          }
          .data-table td {
            padding: 5px 8px;
            border: 1px solid #ccc !important;
            color: #111;
            background: transparent !important;
          }
          .data-table tbody tr:nth-child(even) {
            background: transparent !important;
          }
          .data-table .text-center { text-align: center; }
          .data-table .font-semibold { font-weight: 600; }
          .data-table .total-row td {
            background: transparent !important;
            border-top: 2px solid #111 !important;
            font-weight: 700;
          }
          .data-table .sub-row td {
            font-size: 9.5px;
            color: #555;
            font-style: italic;
          }

          /* ── Grading Reference ── */
          .grading-ref {
            font-size: 9.5px;
            border: 1px solid #bbb !important;
            border-radius: 4px;
            padding: 8px 12px;
            margin-bottom: 10px;
            background: transparent !important;
          }
          .grading-ref-block {
            margin-bottom: 4px;
          }
          .grading-ref-block:last-child {
            margin-bottom: 0;
          }
          .grading-ref-title {
            font-weight: 700;
            color: #1e3a5f;
            font-size: 9px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 1px;
          }

          /* ── Signature Section ── */
          .signature-section {
            display: flex;
            justify-content: space-between;
            margin-top: 50px;
            padding: 0 40px;
          }
          .signature-block {
            text-align: center;
            width: 40%;
          }
          .signature-line {
            border-bottom: 1px solid #333;
            margin-bottom: 4px;
            height: 30px;
          }
          .signature-name {
            font-size: 10px;
            font-weight: 700;
            color: #111;
            margin: 0;
          }
          .signature-title {
            font-size: 8.5px;
            color: #666;
            font-style: italic;
            margin: 0;
          }

          /* ── Report Footer ── */
          .report-footer {
            display: block !important;
            margin-top: 42px;
            padding-top: 14px;
            padding-bottom: 8px;
            border-top: 1px solid #d1d5db;
            text-align: center;
            font-size: 8px;
            color: #999;
          }

          .report-header,
          .report-footer,
          .signature-section {
            page-break-inside: avoid;
          }

          .data-table thead {
            display: table-header-group;
          }
        }
      `}</style>
    </div>
  );
}

