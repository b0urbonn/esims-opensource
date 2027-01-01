import { useState, useMemo, useEffect } from 'react';
import { useData } from '../../context/DataContext';
import { Plus, Trash2, Edit2, Award, Copy, Lock, Unlock } from '../../icons';
import { formatDate } from '../../utils/helpers';
import { computeRating } from '../../utils/gradeComputation';
import ScoreCell from './ScoreCell';
import ScoringFields from './ScoringFields';
import { scoringForm, scoringPayload } from '../../utils/scoring';
import Modal from '../Modal';
import { EmptyState, SegmentedProgress } from '../ui/DesignPrimitives';

export default function MajorExamsTab({ sectionId, courseId, students, exams, readOnly, targetId, onTargetConsumed, weight = 40 }) {
  const { data, addMajorExam, updateMajorExam, deleteMajorExam, updateMajorExamScore } = useData();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ title: '', date: '', maxScore: '' });
  const [activeExam, setActiveExam] = useState(null);

  // Auto-select exam when navigated from MissingScores
  useEffect(() => {
    if (targetId) {
      setActiveExam(targetId);
      if (onTargetConsumed) onTargetConsumed();
    }
  }, [targetId, onTargetConsumed]);

  const sorted = [...exams].sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  // Exams from other sections of the same course for reuse
  const reusableExams = useMemo(() => {
    if (!courseId) return [];
    const siblingIds = data.sections.filter(s => s.courseId === courseId && s.id !== sectionId).map(s => s.id);
    if (!siblingIds.length) return [];
    const others = data.majorExams.filter(a => siblingIds.includes(a.sectionId));
    const seen = new Set();
    const currentTitles = new Set(exams.map(a => `${a.title}|${a.maxScore}`));
    return others.filter(a => {
      const key = `${a.title}|${a.maxScore}`;
      if (seen.has(key) || currentTitles.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [courseId, sectionId, data.sections, data.majorExams, exams]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const scoring = scoringPayload(form);
    if (!form.title.trim() || !scoring) return;
    const payload = { ...form, ...scoring };
    if (editingId) {
      updateMajorExam(editingId, payload);
    } else {
      const created = addMajorExam({ ...payload, sectionId, scores: [] });
      setActiveExam(created.id);
    }
    resetForm();
  };

  const handleEdit = (exam) => {
    setForm({ title: exam.title, date: exam.date || '', maxScore: String(exam.maxScore), ...scoringForm(exam) });
    setEditingId(exam.id);
    setShowForm(true);
  };

  const handleDelete = (id) => {
    if (confirm('Delete this exam and all scores?')) {
      deleteMajorExam(id);
      if (activeExam === id) setActiveExam(null);
    }
  };

  const resetForm = () => {
    setForm({ title: '', date: '', maxScore: '' });
    setShowForm(false);
    setEditingId(null);
  };

  const getScore = (exam, studentId) => {
    const entry = exam.scores?.find(s => s.studentId === studentId);
    return entry?.score ?? '';
  };


  const currentExam = sorted.find(a => a.id === activeExam);
  const activeStudentsCount = students.filter(s => !['dropped', 'unofficially_dropped'].includes(s.remark)).length;
  const currentStats = (() => {
    if (!currentExam) return null;
    const activeScores = students
      .filter(s => !['dropped', 'unofficially_dropped'].includes(s.remark))
      .map(s => currentExam.scores?.find(sc => sc.studentId === s.id)?.score)
      .filter(v => v != null && v !== '');
    const avg = activeScores.length ? activeScores.reduce((a, b) => a + Number(b), 0) / activeScores.length : null;
    const pct = activeStudentsCount ? Math.round((activeScores.length / activeStudentsCount) * 100) : 0;
    return { scored: activeScores.length, total: activeStudentsCount, avg, pct };
  })();

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] p-4 sm:p-5"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
      >
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Weighted Criterion · {weight}%</p>
          <h3 className="mt-1 text-[18px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>Major Examinations</h3>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>Midterms, finals, and departmental exams recorded for this section.</p>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={() => { setShowForm(true); setEditingId(null); setForm({ title: '', date: '', maxScore: '' }); }}
            className="btn-primary !rounded-full flex items-center gap-1.5 text-xs"
          >
            <Plus className="w-4 h-4" /> Add Exam
          </button>
        )}
      </div>

      {showForm && !readOnly && (
        <Modal open={showForm} title={editingId ? 'Edit Exam' : 'New Major Exam'} onClose={resetForm} size="lg" icon={Award}>
          {!editingId && reusableExams.length > 0 && (
            <div className="mb-4 p-3.5 rounded-[14px]" style={{ backgroundColor: 'var(--brand-tint)' }}>
              <label className="eyebrow mb-1.5 flex items-center gap-1.5" style={{ color: 'var(--brand-ink)' }}>
                <Copy className="w-3.5 h-3.5" /> Reuse from another section
              </label>
              <select
                className="input-field text-sm"
                defaultValue=""
                onChange={e => {
                  const a = reusableExams.find(x => x.id === e.target.value);
                  if (a) setForm({ title: a.title, date: a.date || '', maxScore: String(a.maxScore), ...scoringForm(a) });
                  e.target.value = '';
                }}
              >
                <option value="" disabled>Select an exam to copy...</option>
                {reusableExams.map(a => {
                  const sec = data.sections.find(s => s.id === a.sectionId);
                  return <option key={a.id} value={a.id}>{a.title} (Max: {a.maxScore}) — {sec?.name || 'Unknown section'}</option>;
                })}
              </select>
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Title *</label>
                <input type="text" className="input-field" placeholder="e.g., Midterm Exam" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required autoFocus />
              </div>
              <div>
                <label className="label">Date</label>
                <input type="date" className="input-field" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
              </div>
              <div>
                <label className="label">Max Score *</label>
                <input type="number" min="1" className="input-field font-mono" placeholder="e.g., 100" value={form.maxScore} disabled={form.scoring === 'rubric'} onChange={e => setForm(f => ({ ...f, maxScore: e.target.value }))} required />
              </div>
            </div>
            <ScoringFields form={form} setForm={setForm} hasScores={Boolean(editingId && exams.find((item) => item.id === editingId)?.scores?.some((entry) => entry.score != null || entry.parts))} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={resetForm} className="btn-secondary !rounded-full text-xs">Cancel</button>
              <button type="submit" className="btn-primary !rounded-full text-xs">{editingId ? 'Save Changes' : 'Create Exam'}</button>
            </div>
          </form>
        </Modal>
      )}

      {sorted.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No major exams yet"
          description="Add a midterm, final, or practical examination to record learner exam scores."
          action={!readOnly ? (
            <button type="button" onClick={() => { setShowForm(true); setEditingId(null); setForm({ title: '', date: '', maxScore: '' }); }} className="btn-primary !rounded-full text-xs">
              <Plus className="w-4 h-4" /> Add Exam
            </button>
          ) : null}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Exam List */}
          <div className="space-y-2">
            {sorted.map(exam => {
              const isSelected = activeExam === exam.id;
              const scoredCount = students.filter(s => !['dropped', 'unofficially_dropped'].includes(s.remark) && exam.scores?.find(sc => sc.studentId === s.id)?.score != null).length;
              return (
                <div
                  key={exam.id}
                  className="p-3.5 rounded-[16px] cursor-pointer transition-all"
                  style={{
                    backgroundColor: isSelected ? 'var(--brand-tint)' : 'var(--surface)',
                    boxShadow: isSelected ? '0 0 0 2px var(--brand)' : 'var(--shadow-card)',
                  }}
                  onClick={() => setActiveExam(exam.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate" style={{ color: isSelected ? 'var(--brand-ink)' : 'var(--ink)' }}>{exam.title}</p>
                      <p className="text-[11px] font-mono mt-0.5" style={{ color: isSelected ? 'var(--brand-ink)' : 'var(--muted)' }}>
                        {formatDate(exam.date)} · /{exam.maxScore} · {scoredCount}/{activeStudentsCount}{exam.optional && ' · optional'}
                      </p>
                    </div>
                    <div className="flex gap-0.5 shrink-0">
                      {!readOnly && (
                        <>
                          <button type="button" onClick={(e) => { e.stopPropagation(); handleEdit(exam); }} className="p-1 rounded-lg transition disabled:opacity-30" style={{ color: 'var(--muted)' }} disabled={exam.locked} title="Edit">
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); handleDelete(exam.id); }} className="p-1 rounded-lg transition disabled:opacity-30" style={{ color: 'var(--danger)' }} disabled={exam.locked} title="Delete">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); updateMajorExam(exam.id, { locked: !exam.locked }); }}
                        className="p-1 rounded-lg transition"
                        style={{ color: exam.locked ? 'var(--danger)' : 'var(--muted)' }}
                        title={exam.locked ? 'Unlock exam' : 'Lock exam'}
                        disabled={readOnly}
                      >
                        {exam.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Score Entry */}
          <div className="lg:col-span-3">
            {currentExam ? (
              <div className="rounded-[20px] overflow-hidden" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                <div className="p-5 flex flex-wrap items-center justify-between gap-4" style={{ borderBottom: '1px solid var(--line)' }}>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-[17px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>{currentExam.title}</h4>
                      <span className="badge-mono text-[11px]">Max {currentExam.maxScore}</span>
                      {currentExam.locked && (
                        <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full inline-flex items-center gap-1" style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}>
                          <Lock className="w-3 h-3" /> Locked
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono mt-1" style={{ color: 'var(--muted)' }}>{formatDate(currentExam.date)}</p>
                  </div>
                  {currentStats && (
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="eyebrow">Class Avg</p>
                        <p className="font-mono text-sm font-bold" style={{ color: 'var(--ink)' }}>
                          {currentStats.avg != null ? `${currentStats.avg.toFixed(1)} / ${currentExam.maxScore}` : '—'}
                        </p>
                      </div>
                      <div className="min-w-[110px]">
                        <div className="flex items-center justify-between text-[11px] font-mono mb-1" style={{ color: 'var(--muted)' }}>
                          <span>Scored</span>
                          <strong style={{ color: 'var(--ink)' }}>{currentStats.scored}/{currentStats.total}</strong>
                        </div>
                        <SegmentedProgress value={currentStats.pct} segments={10} tone="brand" height={5} />
                      </div>
                    </div>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr style={{ backgroundColor: 'var(--tint-soft)' }}>
                        <th className="table-header w-12">#</th>
                        <th className="table-header">Student</th>
                        <th className="table-header text-center">Score</th>
                        <th className="table-header text-center">Rating</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--line)' }}>
                      {students.map((student, idx) => {
                        const score = getScore(currentExam, student.id);
                        const rating = score !== '' && score != null ? computeRating(Number(score), Number(currentExam.maxScore)) : null;
                        const isDropped = ['dropped', 'unofficially_dropped'].includes(student.remark);
                        return (
                          <tr key={student.id} className={isDropped ? 'opacity-55' : ''} style={{ borderColor: 'var(--line)' }}>
                            <td className="table-cell font-mono text-xs" style={{ color: 'var(--muted)' }}>{idx + 1}</td>
                            <td className="table-cell font-semibold" style={{ color: 'var(--ink)' }}>
                              {student.lastName}, {student.firstName}
                              {isDropped && <span className="ml-1.5 text-[10px] px-2 py-0.5 rounded-full font-bold" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>{student.remark === 'dropped' ? 'DROPPED' : 'UD'}</span>}
                            </td>
                            <td className="table-cell text-center">
                              <ScoreCell
                                item={currentExam}
                                studentId={student.id}
                                student={`${student.lastName}, ${student.firstName}`}
                                hidden={isDropped}
                                disabled={readOnly || isDropped || currentExam.locked}
                                onSave={(score, detail) => updateMajorExamScore(currentExam.id, student.id, score, detail)}
                              />
                            </td>
                            <td className="table-cell text-center">
                              {rating != null ? (
                                <span
                                  className="inline-block rounded-full px-2.5 py-0.5 font-mono text-xs font-bold"
                                  style={rating <= 3.0
                                    ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }
                                    : { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
                                >
                                  {rating.toFixed(1)}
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
              </div>
            ) : (
              <EmptyState
                icon={Award}
                title="Select an exam"
                description="Choose a major exam from the left list to start recording student scores."
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
