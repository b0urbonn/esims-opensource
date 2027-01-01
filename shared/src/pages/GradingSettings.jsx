import { useEffect, useMemo, useState } from 'react';
import {
  Edit2,
  GripVertical,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
} from '../icons';
import { useData } from '../context/DataContext';
import { DEFAULT_GRADING_CATEGORIES, getGradingScale } from '../utils/gradeComputation';
import { useToast } from '../components/Toast';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import GradingCriteriaSteps from '../components/GradingCriteriaSteps';
import { GRADING_TEMPLATES } from '../utils/gradingTemplates';
import { assignSources } from '../utils/gradingSources';
import { Reveal } from '../components/ui/DesignPrimitives';

export default function GradingSettings({ embedded = false }) {
  const {
    getActiveCourses,
    gradingCategories,
    gradingSystems,
    createGradingSystem,
    updateGradingSystem,
    deleteGradingSystem,
    reorderGradingSystems,
    updateCourse,
  } = useData();
  const { addToast } = useToast();
  const [selectedSystemId, setSelectedSystemId] = useState(() => gradingSystems[0]?.id || 'default');
  const [draft, setDraft] = useState(gradingCategories);
  const [systemName, setSystemName] = useState('Default grading system');
  const [systemDescription, setSystemDescription] = useState('');
  const [gradingScale, setGradingScale] = useState(() => getGradingScale(gradingCategories));
  const [itemWeighting, setItemWeighting] = useState('equal');
  const [saving, setSaving] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [systemModalMode, setSystemModalMode] = useState('create');
  const [draggedSystemId, setDraggedSystemId] = useState(null);
  const [selectedCourseIds, setSelectedCourseIds] = useState([]);
  const [step, setStep] = useState(1);
  const [template, setTemplate] = useState(GRADING_TEMPLATES[0]);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const activeCourses = useMemo(() => getActiveCourses(), [getActiveCourses]);
  const courseUsesSystem = (course, systemId) => (course.gradingSystemId || 'default') === systemId;
  const total = draft.reduce((sum, category) => sum + (Number(category.weight) || 0), 0);
  const namesAreUnique = new Set(draft.map((category) => category.name.trim().toLowerCase())).size === draft.length;
  const allSubcategoriesValid = draft.every((category) => {
    if (!category.subcategories || category.subcategories.length === 0) return true;
    const subSum = category.subcategories.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
    const namesValid = category.subcategories.every((s) => s.name && s.name.trim().length > 0 && Number(s.weight) >= 0);
    return namesValid && Math.abs(subSum - Number(category.weight)) < 0.01;
  });
  const isValid = systemName.trim().length > 0
    && draft.length > 0
    && namesAreUnique
    && draft.every((category) => category.name.trim() && Number.isFinite(Number(category.weight)) && Number(category.weight) >= 0)
    && Math.abs(total - 100) < 0.0001
    && allSubcategoriesValid;
  // Step 1 only needs the main categories to be complete.
  const canContinue = systemName.trim().length > 0
    && draft.length > 0
    && namesAreUnique
    && draft.every((category) => category.name.trim() && Number(category.weight) > 0)
    && Math.abs(total - 100) < 0.0001;
  const originalCategories = systemModalMode === 'edit'
    ? gradingSystems.find((system) => system.id === selectedSystemId)?.categories || []
    : template.categories;
  // The built-in starting points, plus a copy of any system the teacher has already made.
  const templates = [
    ...GRADING_TEMPLATES,
    ...gradingSystems
      .filter((system) => system.id !== 'default')
      .map((system) => ({ id: `copy-${system.id}`, name: `Copy of ${system.name}`, summary: system.categories.map((c) => `${c.name} ${c.weight}`).join(' · '), categories: system.categories })),
  ];
  const pickTemplate = (next) => {
    setTemplate(next);
    setDraft(structuredClone([...next.categories]));
  };
  const categoriesToSave = () => assignSources(draft, originalCategories).map((category) => ({ ...category, scale: gradingScale }));

  useEffect(() => {
    if (showCreateModal && systemModalMode === 'create') return;
    if (!gradingSystems.some((system) => system.id === selectedSystemId)) {
      setSelectedSystemId(gradingSystems[0]?.id || 'default');
      return;
    }
    const system = gradingSystems.find((item) => item.id === selectedSystemId);
    if (!system) return;
    setDraft(system.categories);
    setSystemName(system.name);
    setSystemDescription(system.description || '');
    setGradingScale(getGradingScale(system.categories));
    setItemWeighting(system.itemWeighting || 'equal');
    if (!showCreateModal) {
      setSelectedCourseIds(activeCourses.filter((course) => courseUsesSystem(course, system.id)).map((course) => course.id));
    }
  }, [gradingSystems, selectedSystemId, showCreateModal, systemModalMode, activeCourses]);

  const handleSave = async (event) => {
    event.preventDefault();
    if (!isValid) {
      addToast('Use unique category names and make the weights total exactly 100%.', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateGradingSystem(selectedSystemId, {
        name: systemName.trim(),
        description: systemDescription.trim(),
        itemWeighting,
        categories: categoriesToSave(),
      });
      // Only update assignments on active courses; archived courses keep their historical grading system intact
      activeCourses.forEach((course) => {
        const selected = selectedCourseIds.includes(course.id);
        const currentlyUsesSystem = courseUsesSystem(course, selectedSystemId);
        if (selected && !currentlyUsesSystem) updateCourse(course.id, { gradingSystemId: selectedSystemId });
        if (!selected && currentlyUsesSystem) updateCourse(course.id, { gradingSystemId: 'default' });
      });
      setShowCreateModal(false);
      addToast(`${systemName.trim()} saved.`, 'success');
    } catch (error) {
      addToast(error.message || 'Unable to save grading system.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openCreateModal = () => {
    setSystemModalMode('create');
    setSelectedSystemId('');
    pickTemplate(GRADING_TEMPLATES[0]);
    setStep(1);
    setGradingScale(getGradingScale(DEFAULT_GRADING_CATEGORIES));
    setSystemName('');
    setSystemDescription('');
    setItemWeighting('equal');
    setSelectedCourseIds([]);
    setShowCreateModal(true);
  };

  const openEditModal = (system) => {
    setSystemModalMode('edit');
    setStep(1);
    setSelectedSystemId(system.id);
    setDraft(system.categories);
    setGradingScale(getGradingScale(system.categories));
    setSystemName(system.name);
    setSystemDescription(system.description || '');
    setItemWeighting(system.itemWeighting || 'equal');
    setSelectedCourseIds(activeCourses.filter((course) => courseUsesSystem(course, system.id)).map((course) => course.id));
    setShowCreateModal(true);
  };

  const handleCreateSystem = async (event) => {
    event.preventDefault();
    if (!systemName.trim()) {
      addToast('Give the grading system a name.', 'error');
      return;
    }
    if (!isValid) {
      addToast('Use unique category names, valid subtasks, and weights totaling exactly 100%.', 'error');
      return;
    }
    setSaving(true);
    try {
      const system = await createGradingSystem({
        name: systemName.trim(),
        description: systemDescription.trim() || 'A custom grading model.',
        itemWeighting,
        categories: categoriesToSave(),
      });
      setSelectedSystemId(system.id);
      selectedCourseIds.forEach((courseId) => updateCourse(courseId, { gradingSystemId: system.id }));
      setShowCreateModal(false);
      addToast('New grading system created.', 'success');
    } catch (error) {
      addToast(error.message || 'Unable to create grading system.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSystemDrop = async (targetId) => {
    if (!draggedSystemId || draggedSystemId === targetId) return;
    const nextSystems = [...gradingSystems];
    const draggedIndex = nextSystems.findIndex((system) => system.id === draggedSystemId);
    const targetIndex = nextSystems.findIndex((system) => system.id === targetId);
    if (draggedIndex < 0 || targetIndex < 0) return;
    const [draggedSystem] = nextSystems.splice(draggedIndex, 1);
    nextSystems.splice(draggedIndex < targetIndex ? targetIndex - 1 : targetIndex, 0, draggedSystem);
    setDraggedSystemId(null);
    try {
      await reorderGradingSystems(nextSystems);
    } catch (error) {
      addToast(error.message || 'Unable to reorder grading systems.', 'error');
    }
  };

  const handleConfirmDeleteSystem = async () => {
    if (!deleteTarget || deleteTarget.id === 'default') {
      setDeleteTarget(null);
      return;
    }
    setSaving(true);
    try {
      await deleteGradingSystem(deleteTarget.id);
      if (selectedSystemId === deleteTarget.id) setSelectedSystemId('default');
      addToast(`"${deleteTarget.name}" deleted.`, 'success');
    } catch (error) {
      addToast(error.message || 'Unable to delete grading system.', 'error');
    } finally {
      setSaving(false);
      setDeleteTarget(null);
    }
  };

  const page = (
    <div className="space-y-6">
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name || ''}"?`}
        message="This grading system will be permanently removed. Any courses using it will fall back to the Default grading system."
        confirmLabel={saving ? 'Deleting...' : 'Delete system'}
        danger
        onConfirm={handleConfirmDeleteSystem}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={showCreateModal}
        title={systemModalMode === 'create' ? 'New grading system' : `Edit ${systemName}`}
        onClose={() => setShowCreateModal(false)}
        size="4xl"
        icon={SlidersHorizontal}
      >
        <form
          onSubmit={(event) => {
            if (step === 1) {
              event.preventDefault();
              if (canContinue) setStep(2);
              return;
            }
            (systemModalMode === 'create' ? handleCreateSystem : handleSave)(event);
          }}
          className="space-y-6"
        >
          {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="label">System name</span>
              <input autoFocus className="input-field" value={systemName} onChange={(event) => setSystemName(event.target.value)} placeholder="e.g. Lecture grading" required />
            </label>
            <label>
              <span className="label">Description <span className="font-normal opacity-60">(optional)</span></span>
              <input className="input-field" value={systemDescription} onChange={(event) => setSystemDescription(event.target.value)} placeholder="What is this model for?" />
            </label>
          </div>
          )}

          <GradingCriteriaSteps templates={systemModalMode === 'create' ? templates : undefined} templateId={template.id} onTemplate={pickTemplate} step={step} draft={draft} setDraft={setDraft} original={originalCategories} />

          {step === 2 && (<>
          <section className="rounded-[18px] p-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
            <p className="eyebrow">Item weighting</p>
            <h2 className="mt-1 text-base font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>How items count inside each category</h2>
            <p className="mt-1 text-xs leading-5" style={{ color: 'var(--muted)' }}>Equal item value is the default: a 10-point quiz and a 20-point quiz each contribute equally after percentage conversion.</p>
            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setItemWeighting('equal')}
                className="rounded-[14px] p-3.5 text-left transition cursor-pointer"
                style={itemWeighting === 'equal'
                  ? { backgroundColor: 'var(--surface)', boxShadow: '0 0 0 2px var(--brand)' }
                  : { backgroundColor: 'var(--surface)', opacity: 0.75 }}
                aria-pressed={itemWeighting === 'equal'}
              >
                <span className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>Equal item value</span>
                <span className="mt-0.5 block text-xs leading-5" style={{ color: 'var(--muted)' }}>Each scored item contributes the same share.</span>
              </button>
              <button
                type="button"
                onClick={() => setItemWeighting('points')}
                className="rounded-[14px] p-3.5 text-left transition cursor-pointer"
                style={itemWeighting === 'points'
                  ? { backgroundColor: 'var(--surface)', boxShadow: '0 0 0 2px var(--brand)' }
                  : { backgroundColor: 'var(--surface)', opacity: 0.75 }}
                aria-pressed={itemWeighting === 'points'}
              >
                <span className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>Weight by points</span>
                <span className="mt-0.5 block text-xs leading-5" style={{ color: 'var(--muted)' }}>Items with larger maximum scores count more.</span>
              </button>
            </div>
          </section>

          <section className="rounded-[18px] p-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Where it applies</p>
                <h2 className="mt-1 text-base font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>Active Courses</h2>
                <p className="mt-0.5 text-xs leading-5" style={{ color: 'var(--muted)' }}>
                  Select every active course that should use this grading system. Archived courses retain their historical grading setup.
                </p>
              </div>
              <span className="rounded-full px-3 py-1 font-mono text-xs font-semibold" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                {selectedCourseIds.length} selected
              </span>
            </div>
            {activeCourses.length > 0 ? (
              <div className="mt-4 grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
                {activeCourses.map((course) => {
                  const selected = selectedCourseIds.includes(course.id);
                  const assignedSystem = gradingSystems.find((system) => system.id === (course.gradingSystemId || 'default'));
                  const otherSystemAssigned = Boolean(course.gradingSystemId && course.gradingSystemId !== 'default' && course.gradingSystemId !== selectedSystemId);
                  return (
                    <label
                      key={course.id}
                      className="flex items-center gap-3 rounded-[14px] px-3 py-2.5 transition cursor-pointer"
                      style={{
                        backgroundColor: 'var(--surface)',
                        boxShadow: selected ? '0 0 0 2px var(--brand)' : 'var(--shadow-card)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(event) =>
                          setSelectedCourseIds((current) =>
                            event.target.checked
                              ? [...current, course.id]
                              : current.filter((id) => id !== course.id)
                          )
                        }
                        className="h-4 w-4 rounded accent-[#0AA64F] cursor-pointer"
                        aria-label={`Use ${systemName} for ${course.name}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium" style={{ color: 'var(--ink)' }}>
                          {course.name}
                        </span>
                        <span className="block truncate text-xs" style={{ color: 'var(--muted)' }}>
                          {course.code || 'No course code'}
                          {!selected && otherSystemAssigned && assignedSystem && (
                            <span style={{ color: 'var(--amber)' }} className="font-medium"> · Currently in {assignedSystem.name}</span>
                          )}
                          {!selected && !otherSystemAssigned && (
                            <span> · Default system</span>
                          )}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>Create an active course before assigning this system.</p>
            )}
          </section>

          </>)}

          <div className="flex items-center justify-end gap-2">
            <span className="mr-auto text-xs" style={{ color: 'var(--muted)' }}>
              {step === 1 ? (canContinue ? '' : 'Name the system and every category, and make the total 100%.') : (isValid ? '' : 'Name every part and make each set equal its category.')}
            </span>
            <button type="button" onClick={() => (step === 1 ? setShowCreateModal(false) : setStep(1))} className="btn-secondary !rounded-full text-xs">{step === 1 ? 'Cancel' : 'Back'}</button>
            {step === 1 ? (
              <button key="next" type="submit" disabled={!canContinue} className="btn-primary !rounded-full text-xs">Next</button>
            ) : (
              <button key="save" type="submit" disabled={saving || !isValid} className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
                <Save className="h-4 w-4" /> {saving ? 'Saving...' : systemModalMode === 'create' ? 'Create system' : 'Save changes'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <Reveal className="flex flex-col gap-4 pb-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Grading Formula</p>
          <h1 className="mt-2 text-[32px] font-bold tracking-[-0.032em] sm:text-[38px]" style={{ color: 'var(--ink)' }}>
            Grading Systems
          </h1>
          <p className="mt-1.5 text-[15px]" style={{ color: 'var(--muted)' }}>
            Set your main categories, split each one into parts, and choose which courses use it.
          </p>
        </div>
        <button type="button" onClick={openCreateModal} disabled={saving} className="btn-primary !rounded-full inline-flex items-center justify-center gap-2 text-xs">
          <Plus className="h-4 w-4" /> Add grading system
        </button>
      </Reveal>

      <Reveal
        delay={40}
        className="rounded-[20px] p-5 sm:p-6"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>Available Systems</h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>Drag rows to reorder how systems appear across eSIMS.</p>
          </div>
          <span className="badge-mono text-[11px]">{gradingSystems.length} system{gradingSystems.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="space-y-2.5">
          {gradingSystems.map((system) => {
            const activeCount = activeCourses.filter((c) => courseUsesSystem(c, system.id)).length;
            return (
              <div
                key={system.id}
                draggable
                onDragStart={() => setDraggedSystemId(system.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => handleSystemDrop(system.id)}
                onDragEnd={() => setDraggedSystemId(null)}
                className="flex items-center gap-3 rounded-[16px] p-3.5 transition"
                style={{
                  backgroundColor: 'var(--tint-soft)',
                  boxShadow: draggedSystemId === system.id ? '0 0 0 2px var(--brand)' : 'none',
                  opacity: draggedSystemId === system.id ? 0.65 : 1,
                }}
              >
                <button type="button" className="cursor-grab rounded-lg p-2 active:cursor-grabbing" style={{ color: 'var(--muted)' }} title={`Drag ${system.name}`} aria-label={`Drag ${system.name}`}>
                  <GripVertical className="h-5 w-5" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>{system.name}</p>
                    {system.id === 'default' && (
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                        Default
                      </span>
                    )}
                    <span className="badge-mono text-[10px]">
                      {activeCount} active course{activeCount !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs" style={{ color: 'var(--muted)' }}>
                    {system.description || 'No description'} ·{' '}
                    <span className="font-mono">{system.categories.length}</span> categories
                    {' · '}
                    {system.categories.map((c) => `${c.name} ${c.weight}%`).join(' / ')}
                  </p>
                </div>
                <button type="button" onClick={() => openEditModal(system)} className="btn-icon-primary h-9 min-h-9 w-9 min-w-9" title={`Edit ${system.name}`} aria-label={`Edit ${system.name}`}>
                  <Edit2 className="h-4 w-4" />
                </button>
                {system.id !== 'default' && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setDeleteTarget(system);
                    }}
                    disabled={saving}
                    className="btn-icon-danger h-9 min-h-9 w-9 min-w-9"
                    title={`Delete ${system.name}`}
                    aria-label={`Delete ${system.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </Reveal>
    </div>
  );

  if (embedded) return <div className="workspace-panel">{page}</div>;
  return <div className="workspace-page animate-fade-in">{page}</div>;
}
