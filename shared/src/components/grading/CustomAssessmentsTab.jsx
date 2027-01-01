import { useMemo, useState } from 'react';
import { Edit2, Lock, Plus, Sparkles, Trash2, Unlock } from '../../icons';
import { useData } from '../../context/DataContext';
import { computeRating } from '../../utils/gradeComputation';
import { formatDate } from '../../utils/helpers';
import ScoreCell from './ScoreCell';
import ScoringFields from './ScoringFields';
import { scoringForm, scoringPayload } from '../../utils/scoring';
import Modal from '../Modal';
import { EmptyState, SegmentedProgress } from '../ui/DesignPrimitives';

export default function CustomAssessmentsTab({ categoryId, categoryName, weight, sectionId, students, assessments, readOnly }) {
  const { addCustomAssessment, updateCustomAssessment, deleteCustomAssessment, updateCustomScore } = useData();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [activeAssessmentId, setActiveAssessmentId] = useState(null);
  const [form, setForm] = useState({ name: '', date: '', maxScore: '' });

  const sortedAssessments = useMemo(
    () => [...assessments].sort((a, b) => (a.date || '').localeCompare(b.date || '')),
    [assessments]
  );
  const activeAssessment = sortedAssessments.find((assessment) => assessment.id === activeAssessmentId) || sortedAssessments[0] || null;
  const effectiveActiveId = activeAssessment?.id || null;

  const resetForm = () => {
    setForm({ name: '', date: '', maxScore: '' });
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const scoring = scoringPayload(form);
    if (!form.name.trim() || !scoring) return;
    const payload = {
      ...form,
      name: form.name.trim(),
      ...scoring,
      sectionId,
      categoryId,
    };
    if (editingId) {
      updateCustomAssessment(editingId, payload);
    } else {
      const created = addCustomAssessment({ ...payload, scores: [] });
      setActiveAssessmentId(created.id);
    }
    resetForm();
  };

  const startEdit = (assessment) => {
    setForm({ name: assessment.name || assessment.title || '', date: assessment.date || '', maxScore: String(assessment.maxScore || ''), ...scoringForm(assessment) });
    setEditingId(assessment.id);
    setShowForm(true);
  };

  const handleDelete = (assessment) => {
    if (!window.confirm(`Delete ${assessment.name || assessment.title || 'this assessment'} and its scores?`)) return;
    deleteCustomAssessment(assessment.id);
    if (activeAssessmentId === assessment.id) setActiveAssessmentId(null);
  };

  const getScore = (studentId) => activeAssessment?.scores?.find((entry) => entry.studentId === studentId)?.score ?? '';


  const activeStudentsCount = students.filter(s => !['dropped', 'unofficially_dropped'].includes(s.remark)).length;
  const currentStats = useMemo(() => {
    if (!activeAssessment) return null;
    const activeScores = students
      .filter(s => !['dropped', 'unofficially_dropped'].includes(s.remark))
      .map(s => activeAssessment.scores?.find(sc => sc.studentId === s.id)?.score)
      .filter(v => v != null && v !== '');
    const avg = activeScores.length ? activeScores.reduce((a, b) => a + Number(b), 0) / activeScores.length : null;
    const pct = activeStudentsCount ? Math.round((activeScores.length / activeStudentsCount) * 100) : 0;
    return { scored: activeScores.length, total: activeStudentsCount, avg, pct };
  }, [activeAssessment, students, activeStudentsCount]);

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] p-4 sm:p-5"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
      >
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Custom Criterion · {weight}%</p>
          <h3 className="mt-1 text-[18px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>{categoryName}</h3>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>Add as many scored items as this category needs.</p>
        </div>
        {!readOnly && (
          <button type="button" onClick={() => { setEditingId(null); setForm({ name: '', date: '', maxScore: '' }); setShowForm(true); }} className="btn-primary !rounded-full flex items-center gap-1.5 text-xs">
            <Plus className="w-4 h-4" /> Add Assessment
          </button>
        )}
      </div>

      {showForm && !readOnly && (
        <Modal open={showForm} title={editingId ? 'Edit Assessment' : 'New Assessment'} onClose={resetForm} size="lg" icon={Edit2}>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-3">
            <label>
              <span className="label">Assessment name *</span>
              <input className="input-field w-full" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Recitation 1" required autoFocus />
            </label>
            <label>
              <span className="label">Date</span>
              <input type="date" className="input-field w-full" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
            </label>
            <label>
              <span className="label">Maximum score *</span>
              <input type="number" min="1" className="input-field font-mono w-full" value={form.maxScore} disabled={form.scoring === 'rubric'} onChange={(event) => setForm({ ...form, maxScore: event.target.value })} required />
            </label>
            <ScoringFields form={form} setForm={setForm} hasScores={Boolean(editingId && assessments.find((item) => item.id === editingId)?.scores?.some((entry) => entry.score != null || entry.parts))} />
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={resetForm} className="btn-secondary !rounded-full text-xs">Cancel</button>
              <button type="submit" className="btn-primary !rounded-full text-xs">{editingId ? 'Save Changes' : 'Add Assessment'}</button>
            </div>
          </form>
        </Modal>
      )}

      {sortedAssessments.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No assessments in this category yet"
          description="Create your first custom item to begin entering student scores."
          action={!readOnly ? (
            <button type="button" onClick={() => { setEditingId(null); setForm({ name: '', date: '', maxScore: '' }); setShowForm(true); }} className="btn-primary !rounded-full text-xs">
              <Plus className="w-4 h-4" /> Add Assessment
            </button>
          ) : null}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {sortedAssessments.map((assessment) => {
              const isSelected = effectiveActiveId === assessment.id;
              return (
                <div
                  key={assessment.id}
                  className="flex items-center gap-1 rounded-full pl-3.5 pr-1.5 py-1 transition-all"
                  style={{
                    backgroundColor: isSelected ? 'var(--brand-tint)' : 'var(--surface)',
                    boxShadow: isSelected ? '0 0 0 2px var(--brand)' : 'var(--shadow-card)',
                  }}
                >
                  <button type="button" onClick={() => setActiveAssessmentId(assessment.id)} className="py-1 text-left text-xs font-semibold flex items-center gap-1.5 cursor-pointer" style={{ color: isSelected ? 'var(--brand-ink)' : 'var(--ink)' }}>
                    {assessment.locked && <Lock className="h-3 w-3" style={{ color: 'var(--danger)' }} />}
                    <span>{assessment.name || assessment.title}</span>
                    <span className="font-mono opacity-75">/{assessment.maxScore}{assessment.optional && ' · optional'}</span>
                  </button>
                  {!readOnly && (
                    <>
                      <button type="button" onClick={() => startEdit(assessment)} disabled={assessment.locked} className="p-1 rounded-full disabled:opacity-30 cursor-pointer" style={{ color: 'var(--muted)' }} title="Edit assessment"><Edit2 className="h-3 w-3" /></button>
                      <button type="button" onClick={() => handleDelete(assessment)} disabled={assessment.locked} className="p-1 rounded-full disabled:opacity-30 cursor-pointer" style={{ color: 'var(--danger)' }} title="Delete assessment"><Trash2 className="h-3 w-3" /></button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); updateCustomAssessment(assessment.id, { locked: !assessment.locked }); }}
                    className="p-1 rounded-full cursor-pointer"
                    style={{ color: assessment.locked ? 'var(--danger)' : 'var(--muted)' }}
                    title={assessment.locked ? 'Unlock assessment' : 'Lock assessment'}
                    disabled={readOnly}
                  >
                    {assessment.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  </button>
                </div>
              );
            })}
          </div>

          {activeAssessment && (
            <div className="rounded-[20px] overflow-hidden" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
              <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4" style={{ borderBottom: '1px solid var(--line)' }}>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-[17px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>{activeAssessment.name || activeAssessment.title}</h4>
                    <span className="badge-mono text-[11px]">Max {activeAssessment.maxScore}</span>
                    {activeAssessment.locked && (
                      <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full inline-flex items-center gap-1" style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}>
                        <Lock className="w-3 h-3" /> Locked
                      </span>
                    )}
                  </div>
                  {activeAssessment.date && <p className="text-xs font-mono mt-1" style={{ color: 'var(--muted)' }}>{formatDate(activeAssessment.date)}</p>}
                </div>
                {currentStats && (
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="eyebrow">Class Avg</p>
                      <p className="font-mono text-sm font-bold" style={{ color: 'var(--ink)' }}>
                        {currentStats.avg != null ? `${currentStats.avg.toFixed(1)} / ${activeAssessment.maxScore}` : '—'}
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
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--tint-soft)' }}>
                      <th className="table-header">Student</th>
                      <th className="table-header">Student No.</th>
                      <th className="table-header text-center">Score / {activeAssessment.maxScore}</th>
                      <th className="table-header text-center">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--line)' }}>
                    {students.map((student) => {
                      const isDropped = ['dropped', 'unofficially_dropped'].includes(student.remark);
                      const scoreVal = isDropped ? '' : getScore(student.id);
                      const rating = scoreVal !== '' && scoreVal != null ? computeRating(Number(scoreVal), Number(activeAssessment.maxScore)) : null;
                      return (
                        <tr key={student.id} className={isDropped ? 'opacity-55' : ''} style={{ borderColor: 'var(--line)' }}>
                          <td className="table-cell font-semibold" style={{ color: 'var(--ink)' }}>
                            {student.lastName}, {student.firstName}
                            {isDropped && <span className="ml-1.5 text-[10px] px-2 py-0.5 rounded-full font-bold" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>{student.remark === 'dropped' ? 'DROPPED' : 'UD'}</span>}
                          </td>
                          <td className="table-cell font-mono text-xs" style={{ color: 'var(--muted)' }}>{student.studentNumber || '—'}</td>
                          <td className="table-cell text-center">
                            <ScoreCell
                              item={activeAssessment}
                              studentId={student.id}
                              student={`${student.lastName}, ${student.firstName}`}
                              hidden={isDropped}
                              disabled={readOnly || isDropped || activeAssessment.locked}
                              onSave={(score, detail) => updateCustomScore(activeAssessment.id, student.id, score, detail)}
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
          )}
        </>
      )}
    </div>
  );
}