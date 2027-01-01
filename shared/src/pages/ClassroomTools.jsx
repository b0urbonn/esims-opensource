import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { leafCategories } from '../utils/gradeComputation';
import { addRecitationPoints, findTally, pointsOf, preferredTarget, recitationTargets } from '../utils/recitation';
import { useData } from '../context/DataContext';
import {
    ArrowLeft, Users, Shuffle, Plus, Trash2, Edit2, Check, X, Dices, Search,
    Target, Award, ChevronDown, ChevronRight, Save, UserPlus, UserMinus,
    Zap, Play, RotateCcw, Volume2, VolumeX, Trophy, Flag, History, CalendarCheck,
} from '../icons';
import { useToast } from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import Modal from '../components/Modal';
import { EmptyState, Reveal } from '../components/ui/DesignPrimitives';
import { scoringOf } from '../utils/scoring';

const createToolId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function getGroupSets(section) {
    const savedGroupSets = section?.classroomTools?.groupSets;
    if (Array.isArray(savedGroupSets)) return savedGroupSets;
    if (Array.isArray(section?.groupSets)) return section.groupSets;
    if (Array.isArray(section?.groups) && section.groups.length > 0) {
        return [{
            id: 'legacy-default-groups',
            name: 'Default groups',
            purpose: 'Groups created before named grouping sets were added.',
            groups: section.groups,
        }];
    }
    return [];
}

function getAttendanceStatus(record, studentId) {
    return record?.entries?.find((entry) => entry.studentId === studentId)?.status
        || record?.records?.[studentId]
        || '';
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN CLASSROOM TOOLS PAGE
// ══════════════════════════════════════════════════════════════════════════════
export default function ClassroomTools() {
    const { sectionId } = useParams();
    const { data, updateSection, getGradeSettingsForSection, isSectionArchived } = useData();
    const { addToast } = useToast();

    const section = data.sections.find(s => s.id === sectionId);
    const sectionGradeSettings = getGradeSettingsForSection(sectionId);
    const students = data.students
        .filter(s => s.sectionId === sectionId && !['dropped', 'unofficially_dropped'].includes(s.remark))
        .sort((a, b) => a.lastName.localeCompare(b.lastName));
    const course = data.courses.find(c => c.id === section?.courseId);

    const [activeTab, setActiveTab] = useState('groups');

    const groupSets = useMemo(() => getGroupSets(section), [section]);
    const [activeGroupSetId, setActiveGroupSetId] = useState(() => groupSets[0]?.id || '');

    const activeGroupSet = groupSets.find((groupSet) => groupSet.id === activeGroupSetId) || groupSets[0];
    const effectiveGroupSetId = activeGroupSet?.id || '';
    const groups = activeGroupSet?.groups || [];
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const todayAttendance = data.attendanceRecords
        .filter((record) => record.sectionId === sectionId && record.date === today)
        .at(-1);
    const presentStudents = students.filter((student) => getAttendanceStatus(todayAttendance, student.id) === 'present');
    const wheelHistory = section?.classroomTools?.wheelHistory || [];
    const duckRaceHistory = section?.classroomTools?.duckRaceHistory || [];

    const setGroupSets = useCallback((newGroupSets) => {
        const currentSection = data.sections.find((item) => item.id === sectionId);
        const currentGroupSets = getGroupSets(currentSection);
        const nextGroupSets = typeof newGroupSets === 'function' ? newGroupSets(currentGroupSets) : newGroupSets;
        updateSection(sectionId, {
            groups: nextGroupSets.find((groupSet) => groupSet.id === effectiveGroupSetId)?.groups || [],
            classroomTools: {
                ...(currentSection?.classroomTools || {}),
                groupSets: nextGroupSets,
            },
        });
    }, [effectiveGroupSetId, data.sections, sectionId, updateSection]);

    const setGroups = useCallback((newGroups) => {
        setGroupSets((currentGroupSets) => currentGroupSets.map((groupSet) => (
            groupSet.id === effectiveGroupSetId
                ? { ...groupSet, groups: typeof newGroups === 'function' ? newGroups(groupSet.groups || []) : newGroups }
                : groupSet
        )));
    }, [effectiveGroupSetId, setGroupSets]);

    const setToolHistory = useCallback((key, updater) => {
        const currentSection = data.sections.find((item) => item.id === sectionId);
        updateSection(sectionId, {
            classroomTools: {
                ...(currentSection?.classroomTools || {}),
                [key]: typeof updater === 'function' ? updater(currentSection?.classroomTools?.[key] || []) : updater,
            },
        });
    }, [data.sections, sectionId, updateSection]);

    if (!section) {
        return (
            <div className="workspace-page">
                <EmptyState
                    icon={Dices}
                    title="Section not found"
                    description="This class section could not be located. Return to Grading Hub to select an active section."
                    action={
                        <Link to="/grading" className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
                            <ArrowLeft className="w-4 h-4" /> Back to Grading
                        </Link>
                    }
                />
            </div>
        );
    }

    if (isSectionArchived(sectionId)) {
        return (
            <div className="workspace-page">
                <EmptyState
                    icon={Dices}
                    title="Archived section"
                    description="Classroom tools change records, so they are turned off for archived sections. Grades and attendance are still viewable."
                    action={
                        <Link to={`/grading/${sectionId}`} className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
                            <ArrowLeft className="w-4 h-4" /> View grades
                        </Link>
                    }
                />
            </div>
        );
    }

    const tabs = [
        { id: 'groups', label: 'Groups', icon: Users },
        { id: 'wheel', label: 'Wheel of Names', icon: Target },
        { id: 'duckrace', label: 'Duck Race', icon: Flag },
        { id: 'bulkgrade', label: 'Bulk Grade', icon: Award },
    ];

    return (
        <div className="workspace-page space-y-6">
            {/* Header */}
            <Reveal className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4">
                <div>
                    <Link
                        to={`/grading/${sectionId}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold mb-2.5 group transition-colors"
                        style={{ color: 'var(--muted)' }}
                    >
                        <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
                        Back to {section.name}
                    </Link>
                    <p className="eyebrow" style={{ color: 'var(--brand)' }}>Interactive Teaching Suite</p>
                    <h1 className="mt-1.5 text-[30px] font-bold tracking-[-0.032em] sm:text-[36px]" style={{ color: 'var(--ink)' }}>
                        Classroom Tools
                    </h1>
                    <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
                        {course?.name} — <span className="font-semibold" style={{ color: 'var(--ink)' }}>{section.name}</span> ·{' '}
                        <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{students.length}</span> active learners
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <span className="badge-mono text-[11px]">
                        <CalendarCheck className="w-3.5 h-3.5 inline mr-1" style={{ color: 'var(--brand)' }} />
                        {presentStudents.length} present today
                    </span>
                </div>
            </Reveal>

            {/* Tab Navigation */}
            <div
                className="flex gap-1.5 rounded-[18px] p-1.5 overflow-x-auto"
                style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
            >
                {tabs.map(tab => {
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer"
                            style={isActive
                                ? { backgroundColor: 'var(--ink)', color: 'var(--surface)' }
                                : { color: 'var(--muted)' }}
                        >
                            <tab.icon className="w-4 h-4" />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Tab Content */}
            {activeTab === 'groups' && (
                <GroupsTab
                    students={students}
                    groups={groups}
                    groupSets={groupSets}
                    activeGroupSetId={activeGroupSet?.id || ''}
                    onSelectGroupSet={setActiveGroupSetId}
                    setGroupSets={setGroupSets}
                    setGroups={setGroups}
                    addToast={addToast}
                />
            )}
            {activeTab === 'wheel' && (
                <WheelOfNames
                    students={presentStudents}
                    roster={students}
                    sectionId={sectionId}
                    categories={sectionGradeSettings.categories}
                    addToast={addToast}
                    attendanceDate={today}
                    history={wheelHistory}
                    onSaveHistory={(entry) => setToolHistory('wheelHistory', (current) => [entry, ...current].slice(0, 50))}
                    onClearHistory={() => setToolHistory('wheelHistory', [])}
                />
            )}
            {activeTab === 'duckrace' && (
                <DuckRace
                    groups={groups}
                    students={students}
                    history={duckRaceHistory}
                    onSaveHistory={(entry) => setToolHistory('duckRaceHistory', (current) => [entry, ...current].slice(0, 50))}
                    onClearHistory={() => setToolHistory('duckRaceHistory', [])}
                />
            )}
            {activeTab === 'bulkgrade' && (
                <BulkGrade students={students} groups={groups} sectionId={sectionId} data={data} gradeSettings={sectionGradeSettings} addToast={addToast} />
            )}
        </div>
    );
}


// ══════════════════════════════════════════════════════════════════════════════
// TAB 1: GROUPS MANAGER
// ══════════════════════════════════════════════════════════════════════════════
function GroupsTab({ students, groups, groupSets, activeGroupSetId, onSelectGroupSet, setGroupSets, setGroups, addToast }) {
    const [showAddModal, setShowAddModal] = useState(false);
    const [showRandomModal, setShowRandomModal] = useState(false);
    const [showGroupingSetModal, setShowGroupingSetModal] = useState(false);
    const [editingGroup, setEditingGroup] = useState(null);
    const [editingGroupingSet, setEditingGroupingSet] = useState(null);
    const [groupName, setGroupName] = useState('');
    const [groupingSetName, setGroupingSetName] = useState('');
    const [groupingSetPurpose, setGroupingSetPurpose] = useState('');
    const [selectedStudents, setSelectedStudents] = useState([]);
    const [numGroups, setNumGroups] = useState(2);
    const [deleteConfirm, setDeleteConfirm] = useState(null);
    const [expandedGroup, setExpandedGroup] = useState(null);
    const [memberSearch, setMemberSearch] = useState('');

    // Students not in any group
    const ungroupedStudents = students.filter(s => !groups.some(g => g.studentIds.includes(s.id)));
    const activeGroupSet = groupSets.find((groupSet) => groupSet.id === activeGroupSetId);

    const resetGroupingSetForm = () => {
        setShowGroupingSetModal(false);
        setEditingGroupingSet(null);
        setGroupingSetName('');
        setGroupingSetPurpose('');
    };

    const openNewGroupingSet = () => {
        setEditingGroupingSet(null);
        setGroupingSetName('');
        setGroupingSetPurpose('');
        setShowGroupingSetModal(true);
    };

    const openEditGroupingSet = () => {
        if (!activeGroupSet) return;
        setEditingGroupingSet(activeGroupSet.id);
        setGroupingSetName(activeGroupSet.name);
        setGroupingSetPurpose(activeGroupSet.purpose || '');
        setShowGroupingSetModal(true);
    };

    const handleSaveGroupingSet = () => {
        if (!groupingSetName.trim()) {
            addToast('Grouping set name is required', 'error');
            return;
        }

        if (editingGroupingSet) {
            setGroupSets((current) => current.map((groupSet) => groupSet.id === editingGroupingSet
                ? { ...groupSet, name: groupingSetName.trim(), purpose: groupingSetPurpose.trim() }
                : groupSet));
            addToast('Grouping set updated', 'success');
        } else {
            const id = createToolId();
            setGroupSets((current) => [...current, {
                id,
                name: groupingSetName.trim(),
                purpose: groupingSetPurpose.trim(),
                groups: [],
                createdAt: new Date().toISOString(),
            }]);
            onSelectGroupSet(id);
            addToast('Grouping set created', 'success');
        }
        resetGroupingSetForm();
    };

    const handleDeleteGroupingSet = () => {
        if (!activeGroupSet) return;
        if (!window.confirm(`Delete the "${activeGroupSet.name}" grouping set and all groups inside it?`)) return;
        const remaining = groupSets.filter((groupSet) => groupSet.id !== activeGroupSet.id);
        setGroupSets(remaining);
        onSelectGroupSet(remaining[0]?.id || '');
        addToast('Grouping set deleted', 'success');
    };

    const handleSaveGroup = () => {
        if (!groupName.trim()) { addToast('Group name is required', 'error'); return; }

        if (editingGroup) {
            setGroups(prev => prev.map(g =>
                g.id === editingGroup ? { ...g, name: groupName.trim(), studentIds: selectedStudents } : g
            ));
            addToast('Group updated', 'success');
        } else {
            const newGroup = {
                id: createToolId(),
                name: groupName.trim(),
                studentIds: selectedStudents,
            };
            if (activeGroupSet) {
                setGroups(prev => [...prev, newGroup]);
            } else {
                const id = createToolId();
                setGroupSets([{ id, name: 'Classroom groups', purpose: 'General classroom grouping', groups: [newGroup], createdAt: new Date().toISOString() }]);
                onSelectGroupSet(id);
            }
            addToast('Group created', 'success');
        }
        setShowAddModal(false);
        setEditingGroup(null);
        setGroupName('');
        setSelectedStudents([]);
    };

    const handleEditGroup = (group) => {
        setEditingGroup(group.id);
        setGroupName(group.name);
        setSelectedStudents([...group.studentIds]);
        setShowAddModal(true);
    };

    const handleDeleteGroup = (id) => {
        setGroups(prev => prev.filter(g => g.id !== id));
        addToast('Group deleted', 'success');
        setDeleteConfirm(null);
    };

    const handleRandomGroups = () => {
        if (numGroups < 2) { addToast('Need at least 2 groups', 'error'); return; }
        if (numGroups > students.length) { addToast(`Can't create more groups than students (${students.length})`, 'error'); return; }

        // Shuffle students
        const shuffled = [...students].sort(() => Math.random() - 0.5);
        const newGroups = [];
        for (let i = 0; i < numGroups; i++) {
            newGroups.push({
                id: `${createToolId()}-${i}`,
                name: `Group ${i + 1}`,
                studentIds: [],
            });
        }
        shuffled.forEach((student, idx) => {
            newGroups[idx % numGroups].studentIds.push(student.id);
        });

        if (activeGroupSet) {
            setGroups(newGroups);
        } else {
            const id = createToolId();
            setGroupSets([{ id, name: 'Random groups', purpose: 'Randomly generated classroom grouping', groups: newGroups, createdAt: new Date().toISOString() }]);
            onSelectGroupSet(id);
        }
        setShowRandomModal(false);
        addToast(`${numGroups} random groups created!`, 'success');
    };

    const toggleStudent = (studentId) => {
        setSelectedStudents(prev =>
            prev.includes(studentId) ? prev.filter(id => id !== studentId) : [...prev, studentId]
        );
    };

    const getStudentName = (id) => {
        const s = students.find(st => st.id === id);
        return s ? `${s.lastName}, ${s.firstName}` : 'Unknown';
    };

    // Vibrant high-contrast styles for group cards with solid fallback colors
    const groupColors = [
        { header: 'bg-blue-600 bg-gradient-to-r from-blue-600 to-indigo-700', avatar: 'bg-blue-600' },
        { header: 'bg-emerald-600 bg-gradient-to-r from-emerald-600 to-teal-700', avatar: 'bg-emerald-600' },
        { header: 'bg-amber-600 bg-gradient-to-r from-amber-600 to-orange-600', avatar: 'bg-amber-600' },
        { header: 'bg-rose-600 bg-gradient-to-r from-rose-600 to-pink-600', avatar: 'bg-rose-600' },
        { header: 'bg-purple-600 bg-gradient-to-r from-purple-600 to-indigo-700', avatar: 'bg-purple-600' },
        { header: 'bg-cyan-600 bg-gradient-to-r from-cyan-600 to-blue-700', avatar: 'bg-cyan-600' },
        { header: 'bg-teal-600 bg-gradient-to-r from-teal-600 to-green-700', avatar: 'bg-teal-600' },
        { header: 'bg-fuchsia-600 bg-gradient-to-r from-fuchsia-600 to-pink-600', avatar: 'bg-fuchsia-600' },
    ];

    return (
        <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                    <div className="min-w-0 flex-1">
                        <label className="label">Grouping set</label>
                        <div className="flex flex-wrap gap-2">
                            <select className="input-field min-w-[230px] flex-1" value={activeGroupSetId} onChange={(event) => onSelectGroupSet(event.target.value)}>
                                <option value="">No grouping set selected</option>
                                {groupSets.map((groupSet) => <option key={groupSet.id} value={groupSet.id}>{groupSet.name}</option>)}
                            </select>
                            <button type="button" onClick={openNewGroupingSet} className="btn-secondary inline-flex items-center gap-2 whitespace-nowrap">
                                <Plus className="h-4 w-4" /> New grouping set
                            </button>
                            {activeGroupSet && (
                                <>
                                    <button type="button" onClick={openEditGroupingSet} className="btn-secondary p-2.5" title="Edit grouping set" aria-label="Edit grouping set"><Edit2 className="h-4 w-4" /></button>
                                    <button type="button" onClick={handleDeleteGroupingSet} className="btn-secondary p-2.5 text-red-600 dark:text-red-400" title="Delete grouping set" aria-label="Delete grouping set"><Trash2 className="h-4 w-4" /></button>
                                </>
                            )}
                        </div>
                        {activeGroupSet?.purpose ? (
                            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400"><span className="font-semibold text-slate-700 dark:text-slate-300">Purpose:</span> {activeGroupSet.purpose}</p>
                        ) : (
                            <p className="mt-2 text-xs text-slate-400">Create sets such as “Project teams” or “Presentation groups” to keep multiple arrangements in this class.</p>
                        )}
                    </div>
                </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap gap-3">
                <button onClick={() => { setShowAddModal(true); setEditingGroup(null); setGroupName(''); setSelectedStudents([]); setMemberSearch(''); }}
                    className="btn-primary flex items-center gap-2">
                    <Plus className="w-4 h-4" /> Add Group
                </button>
                <button
                    type="button"
                    onClick={() => setShowRandomModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-semibold text-sm shadow-md shadow-violet-600/20 hover:shadow-lg transition-all active:scale-[0.98]"
                >
                    <Shuffle className="w-4 h-4 text-white shrink-0" />
                    <span>Random Groups</span>
                </button>
                {groups.length > 0 && (
                    <button onClick={() => { setGroups([]); addToast('All groups cleared', 'info'); }}
                        className="btn-secondary flex items-center gap-2 text-red-600 dark:text-red-400">
                        <Trash2 className="w-4 h-4" /> Clear All
                    </button>
                )}
            </div>

            {/* Groups Grid */}
            {groups.length === 0 ? (
                <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <Users className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                    <p className="text-slate-500 dark:text-slate-400 text-lg font-medium">No groups yet</p>
                    <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">Create groups manually or use random generation</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {groups.map((group, idx) => (
                        <div key={group.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden hover:shadow-lg transition-shadow">
                            {/* Group Header */}
                            <div className={`${groupColors[idx % groupColors.length].header} px-4 py-3 flex items-center justify-between text-white shadow-xs`}>
                                <div className="flex items-center gap-2">
                                    <span className="text-white text-xs font-bold bg-white/20 rounded-full w-7 h-7 flex items-center justify-center">
                                        {idx + 1}
                                    </span>
                                    <h3 className="text-white font-bold tracking-wide">{group.name}</h3>
                                </div>
                                <div className="flex items-center gap-1">
                                    <span className="text-white/90 text-xs font-medium mr-2">{group.studentIds.length} members</span>
                                    <button onClick={() => handleEditGroup(group)} className="p-1.5 rounded-lg hover:bg-white/20 text-white transition-colors" title="Edit Group">
                                        <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button onClick={() => setDeleteConfirm(group.id)} className="p-1.5 rounded-lg hover:bg-white/20 text-white transition-colors" title="Delete Group">
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>

                            {/* Members List */}
                            <div className="p-3">
                                {group.studentIds.length === 0 ? (
                                    <p className="text-sm text-slate-400 italic text-center py-2">No members</p>
                                ) : (
                                    <div className="space-y-1">
                                        {group.studentIds.map(sid => {
                                            const student = students.find(s => s.id === sid);
                                            if (!student) return null;
                                            return (
                                                <div key={sid} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-sm">
                                                    <div className={`w-6 h-6 rounded-full ${groupColors[idx % groupColors.length].avatar} flex items-center justify-center text-white text-[10px] font-bold shrink-0 shadow-xs`}>
                                                        {student.firstName?.charAt(0)}
                                                    </div>
                                                    <span className="text-slate-700 dark:text-slate-300 truncate">
                                                        {student.lastName}, {student.firstName}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Ungrouped Students */}
            {ungroupedStudents.length > 0 && groups.length > 0 && (
                <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/30 rounded-xl p-4">
                    <p className="text-sm font-medium text-amber-700 dark:text-amber-400 mb-2">
                        {ungroupedStudents.length} ungrouped student{ungroupedStudents.length !== 1 ? 's' : ''}:
                    </p>
                    <div className="flex flex-wrap gap-2">
                        {ungroupedStudents.map(s => (
                            <span key={s.id} className="text-xs bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 px-2 py-1 rounded-lg">
                                {s.lastName}, {s.firstName}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Add/Edit Group Modal */}
            {
                <Modal open={showAddModal} title={editingGroup ? 'Edit Group' : 'Add Group'} onClose={() => { setShowAddModal(false); setEditingGroup(null); }}>
                    <div className="space-y-4">
                        <div>
                            <label className="label">Group Name</label>
                            <input type="text" className="input-field w-full" placeholder="e.g. Team Alpha" value={groupName}
                                onChange={e => setGroupName(e.target.value)} autoFocus />
                        </div>
                        <div>
                            <label className="label">Select Members ({selectedStudents.length} selected)</label>
                            <div className="relative mb-2">
                                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input type="text" className="input-field w-full pl-9 text-sm" placeholder="Search student name..."
                                    value={memberSearch} onChange={e => setMemberSearch(e.target.value)} />
                                {memberSearch && (
                                    <button onClick={() => setMemberSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                            <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                                {students.filter(s => {
                                    if (!memberSearch.trim()) return true;
                                    const q = memberSearch.toLowerCase();
                                    return `${s.lastName} ${s.firstName} ${s.middleName || ''}`.toLowerCase().includes(q);
                                }).map(s => {
                                    const inOtherGroup = groups.some(g => g.id !== editingGroup && g.studentIds.includes(s.id));
                                    const isSelected = selectedStudents.includes(s.id);
                                    return (
                                        <label key={s.id}
                                            className={`flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${inOtherGroup ? 'opacity-40' : ''}`}>
                                            <input type="checkbox" checked={isSelected} onChange={() => toggleStudent(s.id)} disabled={inOtherGroup}
                                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                                            <span className="text-sm text-slate-700 dark:text-slate-300">{s.lastName}, {s.firstName}</span>
                                            {inOtherGroup && <span className="text-[10px] text-slate-400 ml-auto">(in another group)</span>}
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="flex justify-end gap-3">
                            <button onClick={() => { setShowAddModal(false); setEditingGroup(null); }} className="btn-secondary">Cancel</button>
                            <button onClick={handleSaveGroup} className="btn-primary flex items-center gap-2">
                                <Save className="w-4 h-4" /> {editingGroup ? 'Update' : 'Create'}
                            </button>
                        </div>
                    </div>
                </Modal>
            }

            <Modal open={showGroupingSetModal} title={editingGroupingSet ? 'Edit grouping set' : 'New grouping set'} onClose={resetGroupingSetForm}>
                <div className="space-y-4">
                    <div>
                        <label className="label">Name</label>
                        <input type="text" className="input-field w-full" placeholder="e.g. Project teams" value={groupingSetName} onChange={(event) => setGroupingSetName(event.target.value)} autoFocus />
                    </div>
                    <div>
                        <label className="label">What is it for?</label>
                        <textarea className="input-field min-h-24 w-full resize-y" placeholder="e.g. Groups for the final presentation" value={groupingSetPurpose} onChange={(event) => setGroupingSetPurpose(event.target.value)} />
                    </div>
                    <div className="flex justify-end gap-3">
                        <button type="button" onClick={resetGroupingSetForm} className="btn-secondary">Cancel</button>
                        <button type="button" onClick={handleSaveGroupingSet} className="btn-primary inline-flex items-center gap-2"><Save className="h-4 w-4" /> {editingGroupingSet ? 'Save changes' : 'Create grouping set'}</button>
                    </div>
                </div>
            </Modal>

            {/* Random Groups Modal */}
            {
                <Modal open={showRandomModal} title="Random Group Formation" onClose={() => setShowRandomModal(false)}>
                    <div className="space-y-4">
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Randomly distribute all {students.length} students into groups. This will replace any existing groups.
                        </p>
                        <div>
                            <label className="label">Number of Groups</label>
                            <input type="number" className="input-field w-full" min={2} max={students.length}
                                value={numGroups} onChange={e => setNumGroups(parseInt(e.target.value) || 2)} />
                            <p className="text-xs text-slate-400 mt-1">~{Math.ceil(students.length / numGroups)} students per group</p>
                        </div>
                        <div className="flex justify-end gap-3">
                            <button onClick={() => setShowRandomModal(false)} className="btn-secondary">Cancel</button>
                            <button
                                type="button"
                                onClick={handleRandomGroups}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-semibold text-sm shadow-md shadow-violet-600/20 hover:shadow-lg transition-all active:scale-[0.98]"
                            >
                                <Shuffle className="w-4 h-4 text-white shrink-0" /> Generate Groups
                            </button>
                        </div>
                    </div>
                </Modal>
            }

            {/* Delete Confirm */}
            {
                <ConfirmModal
                    open={!!deleteConfirm}
                    title="Delete Group?"
                    message="This will remove the group. Students will become ungrouped."
                    onConfirm={() => handleDeleteGroup(deleteConfirm)}
                    onCancel={() => setDeleteConfirm(null)}
                />
            }
        </div>
    );
}


// ══════════════════════════════════════════════════════════════════════════════
// TAB 2: WHEEL OF NAMES
// ══════════════════════════════════════════════════════════════════════════════
function WheelOfNames({ students, roster, sectionId, categories, addToast, attendanceDate, history, onSaveHistory, onClearHistory }) {
    const api = useData();
    const targets = recitationTargets(categories);
    const [targetId, setTargetId] = useState('');
    const [highest, setHighest] = useState('10');
    const target = targets.find((part) => part.id === targetId) || preferredTarget(targets, api.data, sectionId);
    const tally = findTally(api.data, sectionId, target);
    const givePoints = (studentId, delta) => {
        const result = addRecitationPoints(api, api.data, { sectionId, part: target, studentId, delta, max: highest, roster, date: attendanceDate });
        if (result.error) addToast(result.error, 'warning');
    };
    const canvasRef = useRef(null);
    const [spinning, setSpinning] = useState(false);
    const [winner, setWinner] = useState(null);
    const [rotation, setRotation] = useState(0);
    const [excludedIds, setExcludedIds] = useState([]);
    const animRef = useRef(null);

    const activeStudents = students.filter(s => !excludedIds.includes(s.id));

    const colors = [
        '#6366f1', '#ec4899', '#f59e0b', '#10b981', '#ef4444',
        '#8b5cf6', '#06b6d4', '#f97316', '#14b8a6', '#e11d48',
        '#a855f7', '#3b82f6', '#22c55e', '#eab308', '#f43f5e',
    ];

    const drawWheel = useCallback((ctx, w, h, rot) => {
        const cx = w / 2;
        const cy = h / 2;
        const r = Math.min(cx, cy) - 20;
        const n = activeStudents.length;
        if (n === 0) return;

        const sliceAngle = (2 * Math.PI) / n;

        ctx.clearRect(0, 0, w, h);

        // Draw slices
        for (let i = 0; i < n; i++) {
            const startAngle = rot + i * sliceAngle;
            const endAngle = startAngle + sliceAngle;

            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, r, startAngle, endAngle);
            ctx.closePath();
            ctx.fillStyle = colors[i % colors.length];
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.3)';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Text
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(startAngle + sliceAngle / 2);
            ctx.textAlign = 'right';
            ctx.fillStyle = '#fff';
            ctx.font = `bold ${Math.max(10, Math.min(14, 200 / n))}px Inter, sans-serif`;
            const name = `${activeStudents[i].firstName} ${activeStudents[i].lastName.charAt(0)}.`;
            ctx.fillText(name.length > 15 ? name.slice(0, 14) + '…' : name, r - 15, 4);
            ctx.restore();
        }

        // Center circle
        ctx.beginPath();
        ctx.arc(cx, cy, 30, 0, 2 * Math.PI);
        ctx.fillStyle = '#1e1b4b';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SPIN', cx, cy + 4);

        // Pointer (triangle at top)
        ctx.beginPath();
        ctx.moveTo(cx, cy - r - 15);
        ctx.lineTo(cx - 12, cy - r + 5);
        ctx.lineTo(cx + 12, cy - r + 5);
        ctx.closePath();
        ctx.fillStyle = '#ef4444';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
    }, [activeStudents]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const size = Math.min(canvas.parentElement.clientWidth, 420);
        canvas.width = size;
        canvas.height = size;
        drawWheel(ctx, size, size, rotation);
    }, [rotation, activeStudents, drawWheel]);

    const spin = () => {
        if (spinning || activeStudents.length < 2) return;
        setSpinning(true);
        setWinner(null);

        const n = activeStudents.length;
        const sliceAngle = (2 * Math.PI) / n;
        // Spin 5-10 full rotations + random offset
        const fullSpins = (5 + Math.random() * 5) * 2 * Math.PI;
        const randomOffset = Math.random() * 2 * Math.PI;
        const targetRotation = rotation + fullSpins + randomOffset;
        const duration = 4000;
        const startTime = performance.now();
        const startRotation = rotation;

        const animate = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            // Ease out cubic
            const eased = 1 - Math.pow(1 - progress, 3);
            const currentRot = startRotation + (targetRotation - startRotation) * eased;

            setRotation(currentRot);

            if (progress < 1) {
                animRef.current = requestAnimationFrame(animate);
            } else {
                setSpinning(false);
                // Determine winner: pointer is at top (-π/2 from right = 3π/2)
                const normalizedRot = ((currentRot % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
                // Pointer is at top: -90° = -π/2
                const pointerAngle = (2 * Math.PI - normalizedRot + (3 * Math.PI / 2)) % (2 * Math.PI);
                const winnerIdx = Math.floor(pointerAngle / sliceAngle) % n;
                const selectedStudent = activeStudents[winnerIdx];
                setWinner(selectedStudent);
                onSaveHistory({
                    id: createToolId(),
                    winnerId: selectedStudent.id,
                    winnerName: `${selectedStudent.firstName} ${selectedStudent.lastName}`.trim(),
                    participantCount: activeStudents.length,
                    participantIds: activeStudents.map((student) => student.id),
                    attendanceDate,
                    createdAt: new Date().toISOString(),
                });
            }
        };

        animRef.current = requestAnimationFrame(animate);
    };

    const excludeStudent = (id) => {
        setExcludedIds(prev => [...prev, id]);
        setWinner(null);
    };

    const resetExclusions = () => {
        setExcludedIds([]);
        setWinner(null);
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Wheel */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col items-center">
                <div className="relative w-full max-w-[420px]">
                    {activeStudents.length > 0 ? (
                        <canvas ref={canvasRef} className="w-full cursor-pointer" onClick={spin} />
                    ) : (
                        <div className="flex aspect-square items-center justify-center rounded-2xl bg-slate-50 text-center dark:bg-slate-800/60">
                            <div className="max-w-xs px-6">
                                <CalendarCheck className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600" />
                                <p className="mt-3 font-semibold text-slate-600 dark:text-slate-300">No one is marked present today</p>
                                <p className="mt-1 text-sm text-slate-400">Record today&apos;s attendance before spinning the wheel.</p>
                            </div>
                        </div>
                    )}

                    {/* Winner Pop-up Overlay */}
                    {winner && !spinning && (
                        <div className="absolute inset-0 flex items-center justify-center z-10 animate-scale-in">
                            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 border-amber-400 dark:border-amber-500 rounded-3xl shadow-2xl shadow-amber-500/20 px-8 py-6 text-center max-w-[90%]">
                                <div className="text-4xl mb-2">🎉</div>
                                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-widest mb-1">Selected Student</p>
                                <p className="text-2xl font-bold text-slate-900 dark:text-white leading-tight">
                                    {winner.firstName} {winner.lastName}
                                </p>
                                {target && (
                                    <div className="mt-3">
                                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                            Recitation: <span className="font-mono">{pointsOf(tally, winner.id)} / {tally ? tally.maxScore : highest}</span>
                                        </p>
                                        <div className="mt-1.5 flex justify-center gap-1.5">
                                            {[-1, 1, 2, 5].map((delta) => (
                                                <button key={delta} type="button" onClick={() => givePoints(winner.id, delta)}
                                                    aria-label={`${delta > 0 ? 'Add' : 'Take back'} ${Math.abs(delta)} point`}
                                                    className={delta > 0 ? 'btn-primary !rounded-full !px-3 text-xs' : 'btn-secondary !rounded-full !px-3 text-xs'}>
                                                    {delta > 0 ? `+${delta}` : '−1'}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                <div className="mt-4 flex gap-2 justify-center">
                                    <button onClick={() => excludeStudent(winner.id)}
                                        className="text-xs px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 flex items-center gap-1 transition-colors font-medium">
                                        <UserMinus className="w-3.5 h-3.5" /> Remove from wheel
                                    </button>
                                    <button onClick={() => setWinner(null)}
                                        className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1 transition-colors font-medium">
                                        <X className="w-3.5 h-3.5" /> Dismiss
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Spin button */}
                <button
                    onClick={spin}
                    disabled={spinning || activeStudents.length < 2}
                    className="mt-4 flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 text-white font-bold text-lg hover:shadow-xl hover:shadow-red-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {spinning ? (
                        <><RotateCcw className="w-5 h-5 animate-spin" /> Spinning...</>
                    ) : (
                        <><Dices className="w-5 h-5" /> SPIN!</>
                    )}
                </button>

                {target && (
                    <div className="mt-5 w-full max-w-[420px] border-t border-slate-200 pt-4 dark:border-slate-800">
                        <div className="flex flex-wrap items-end gap-3">
                            <label className="flex-1 min-w-[180px]">
                                <span className="label">Recitation points count into</span>
                                <select className="input-field" value={target.id} onChange={(event) => setTargetId(event.target.value)}>
                                    {targets.map((part) => <option key={part.id} value={part.id}>{part.name} ({part.weight}%)</option>)}
                                </select>
                            </label>
                            <label className="w-28">
                                <span className="label">Highest score</span>
                                <input type="number" min="1" className="input-field" value={tally ? tally.maxScore : highest} disabled={Boolean(tally)} onChange={(event) => setHighest(event.target.value)} />
                            </label>
                        </div>
                        <p className="mt-2 text-xs text-slate-400">
                            {tally ? 'Saved as the "Recitation" item. Change its highest score on the grading page.' : 'The first point creates a "Recitation" item and starts everyone at 0.'}
                        </p>
                    </div>
                )}
            </div>

            {/* Side panel - Active students */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                        Present Today ({activeStudents.length})
                    </h3>
                    {excludedIds.length > 0 && (
                        <button onClick={resetExclusions} className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline">
                            Reset All
                        </button>
                    )}
                </div>
                <div className="space-y-1 max-h-[500px] overflow-y-auto">
                    {students.map(s => {
                        const excluded = excludedIds.includes(s.id);
                        return (
                            <div key={s.id}
                                className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-sm transition-colors ${excluded ? 'opacity-40 line-through' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                                <span className="min-w-0 flex-1 text-slate-700 dark:text-slate-300">{s.lastName}, {s.firstName}</span>
                                {target && (
                                    <>
                                        <span className="mr-1 font-mono text-xs text-slate-400">{tally ? pointsOf(tally, s.id) : ''}</span>
                                        <button type="button" onClick={() => givePoints(s.id, 1)} aria-label={`Add 1 recitation point to ${s.firstName} ${s.lastName}`}
                                            className="mr-1 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}>
                                            +1
                                        </button>
                                    </>
                                )}
                                <button onClick={() => excluded ? setExcludedIds(prev => prev.filter(id => id !== s.id)) : excludeStudent(s.id)}
                                    className={`p-1 rounded ${excluded ? 'text-emerald-500 hover:text-emerald-600' : 'text-slate-300 hover:text-red-400'} transition-colors`}>
                                    {excluded ? <UserPlus className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                                </button>
                            </div>
                        );
                    })}
                </div>
                <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <div className="mb-2 flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white"><History className="h-4 w-4 text-indigo-500" /> Spin history</h3>
                        {history.length > 0 && <button type="button" onClick={() => { if (window.confirm('Clear the saved wheel history?')) onClearHistory(); }} className="text-xs text-red-500 hover:underline">Clear</button>}
                    </div>
                    {history.length > 0 ? (
                        <div className="max-h-52 space-y-2 overflow-y-auto">
                            {history.map((entry) => (
                                <div key={entry.id} className="rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/70">
                                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{entry.winnerName || 'Unknown student'}</p>
                                    <p className="mt-0.5 text-[11px] text-slate-400">{entry.participantCount} present · {entry.createdAt ? new Date(entry.createdAt).toLocaleString() : 'Saved result'}</p>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-xs text-slate-400">Completed spins will be saved here for this class.</p>
                    )}
                </div>
                {activeStudents.length < 2 && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 mt-3">Need at least 2 present students to spin.</p>
                )}
            </div>
        </div>
    );
}


// ══════════════════════════════════════════════════════════════════════════════
// TAB 3: DUCK RACE
// ══════════════════════════════════════════════════════════════════════════════
function DuckRace({ groups, students, history, onSaveHistory, onClearHistory }) {
    const [raceState, setRaceState] = useState('idle'); // idle, racing, finished
    const [positions, setPositions] = useState({});
    const [rankings, setRankings] = useState([]); // [{ group, rank, position }]
    const animRef = useRef(null);

    const duckEmojis = ['🦆', '🐥', '🐤', '🐣', '🐓', '🦅', '🦜', '🐧'];
    const laneColors = [
        'from-blue-100 to-blue-50 dark:from-blue-900/20 dark:to-blue-950/10',
        'from-emerald-100 to-emerald-50 dark:from-emerald-900/20 dark:to-emerald-950/10',
        'from-amber-100 to-amber-50 dark:from-amber-900/20 dark:to-amber-950/10',
        'from-rose-100 to-rose-50 dark:from-rose-900/20 dark:to-rose-950/10',
        'from-violet-100 to-violet-50 dark:from-violet-900/20 dark:to-violet-950/10',
        'from-cyan-100 to-cyan-50 dark:from-cyan-900/20 dark:to-cyan-950/10',
        'from-lime-100 to-lime-50 dark:from-lime-900/20 dark:to-lime-950/10',
        'from-fuchsia-100 to-fuchsia-50 dark:from-fuchsia-900/20 dark:to-fuchsia-950/10',
    ];

    const rankMedals = ['🥇', '🥈', '🥉'];
    const rankColors = [
        'from-amber-50 to-yellow-50 dark:from-amber-900/20 dark:to-yellow-900/20 border-amber-300 dark:border-amber-600',
        'from-slate-100 to-gray-50 dark:from-slate-800/40 dark:to-gray-900/20 border-slate-300 dark:border-slate-600',
        'from-orange-50 to-amber-50 dark:from-orange-900/20 dark:to-amber-900/10 border-orange-300 dark:border-orange-600',
    ];

    const startRace = () => {
        if (groups.length < 2) return;
        setRaceState('racing');
        setRankings([]);

        const initialPos = {};
        groups.forEach(g => { initialPos[g.id] = 0; });
        setPositions(initialPos);

        const speeds = {};
        groups.forEach(g => { speeds[g.id] = 0.3 + Math.random() * 0.7; });

        const startTime = performance.now();
        const raceDuration = 5000 + Math.random() * 3000;

        const animate = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / raceDuration, 1);

            const newPos = {};

            groups.forEach(g => {
                const baseProgress = progress * speeds[g.id];
                const wobble = Math.sin(elapsed * 0.003 * speeds[g.id]) * 0.02;
                const burst = Math.random() < 0.02 ? 0.03 : 0;
                const pos = Math.min(baseProgress + wobble + burst, 1) * 100;
                newPos[g.id] = Math.max(newPos[g.id] || 0, pos);
            });

            setPositions(prev => {
                const merged = { ...prev };
                Object.keys(newPos).forEach(k => { merged[k] = Math.max(merged[k] || 0, newPos[k]); });
                return merged;
            });

            if (progress < 1) {
                animRef.current = requestAnimationFrame(animate);
            } else {
                // Compute final rankings based on speed + random factor
                const finalScores = {};
                groups.forEach(g => { finalScores[g.id] = speeds[g.id] + Math.random() * 0.1; });

                // Sort by score descending to get rankings
                const sorted = [...groups].sort((a, b) => finalScores[b.id] - finalScores[a.id]);
                const rankedList = sorted.map((g, i) => ({ group: g, rank: i + 1 }));
                setRankings(rankedList);
                onSaveHistory({
                    id: createToolId(),
                    createdAt: new Date().toISOString(),
                    rankings: rankedList.map(({ group, rank }) => ({
                        groupId: group.id,
                        groupName: group.name,
                        rank,
                        memberCount: group.studentIds.length,
                    })),
                });

                // Assign final lane positions so the visual matches the ranking
                const finalPos = {};
                sorted.forEach((g, i) => {
                    finalPos[g.id] = i === 0 ? 100 : Math.max(60, 95 - (i * 8) + Math.random() * 3);
                });
                setPositions(finalPos);
                setRaceState('finished');
            }
        };

        animRef.current = requestAnimationFrame(animate);
    };

    const resetRace = () => {
        if (animRef.current) cancelAnimationFrame(animRef.current);
        setRaceState('idle');
        setPositions({});
        setRankings([]);
    };

    useEffect(() => {
        return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
    }, []);

    if (groups.length < 2) {
        return (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                <Flag className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                <p className="text-slate-500 dark:text-slate-400 text-lg font-medium">Need at least 2 groups for a race</p>
                <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">Create groups in the Groups tab first</p>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Race Controls */}
            <div className="flex items-center gap-3">
                {raceState === 'idle' && (
                    <button onClick={startRace}
                        className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-lg hover:shadow-xl hover:shadow-emerald-500/25 transition-all">
                        <Play className="w-5 h-5" /> Start Race!
                    </button>
                )}
                {raceState === 'racing' && (
                    <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold text-lg animate-pulse">
                        <Zap className="w-5 h-5" /> Racing...
                    </div>
                )}
                {raceState === 'finished' && (
                    <button onClick={resetRace}
                        className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-bold text-lg hover:shadow-xl hover:shadow-indigo-500/25 transition-all">
                        <RotateCcw className="w-5 h-5" /> Race Again
                    </button>
                )}
            </div>

            {history.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-3 flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white"><History className="h-4 w-4 text-indigo-500" /> Race history</h3>
                        <button type="button" onClick={() => { if (window.confirm('Clear the saved duck race history?')) onClearHistory(); }} className="text-xs text-red-500 hover:underline">Clear</button>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                        {history.map((race) => (
                            <div key={race.id} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
                                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{race.createdAt ? new Date(race.createdAt).toLocaleString() : 'Saved race'}</p>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {(race.rankings || []).slice(0, 3).map((result) => (
                                        <span key={`${race.id}-${result.groupId}`} className="rounded-full bg-white px-2 py-1 text-xs font-medium text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-300">#{result.rank} {result.groupName}</span>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Full Rankings Leaderboard */}
            {rankings.length > 0 && raceState === 'finished' && (
                <div className="space-y-3 animate-scale-in">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Trophy className="w-5 h-5 text-amber-500" /> Race Results
                    </h3>
                    {rankings.map(({ group, rank }) => {
                        const medal = rankMedals[rank - 1] || '';
                        const colorClass = rankColors[rank - 1] || 'from-slate-50 to-slate-50 dark:from-slate-800/20 dark:to-slate-900/10 border-slate-200 dark:border-slate-700';
                        const ordinal = rank === 1 ? '1st' : rank === 2 ? '2nd' : rank === 3 ? '3rd' : `${rank}th`;
                        return (
                            <div key={group.id}
                                className={`bg-gradient-to-r ${colorClass} border-2 rounded-2xl p-4 flex items-center gap-4 transition-all ${rank === 1 ? 'shadow-lg' : ''}`}>
                                <div className="text-3xl shrink-0 w-12 text-center">
                                    {medal || <span className="text-lg font-bold text-slate-400">{ordinal}</span>}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className={`font-bold ${rank === 1 ? 'text-xl text-slate-900 dark:text-white' : 'text-base text-slate-700 dark:text-slate-300'}`}>
                                        {rank === 1 && '🎉 '}{group.name}{rank === 1 && ' — Winner!'}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                        {group.studentIds.map(id => {
                                            const s = students.find(st => st.id === id);
                                            return s ? `${s.firstName} ${s.lastName.charAt(0)}.` : '';
                                        }).filter(Boolean).join(', ')}
                                    </p>
                                </div>
                                <span className={`text-sm font-bold px-3 py-1 rounded-full ${rank === 1 ? 'bg-amber-200 text-amber-800 dark:bg-amber-800/40 dark:text-amber-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                                    {ordinal} Place
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Race Lanes */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <div className="relative">
                    {groups.map((group, idx) => (
                        <div key={group.id} className="relative mb-3">
                            {/* Lane label */}
                            <div className="flex items-center gap-2 mb-1">
                                <span className="text-sm font-medium text-slate-700 dark:text-slate-300 w-28 truncate">{group.name}</span>
                                <span className="text-xs text-slate-400">({group.studentIds.length} members)</span>
                                {raceState === 'finished' && rankings.length > 0 && (
                                    <span className="text-xs font-bold ml-auto">
                                        {rankMedals[rankings.findIndex(r => r.group.id === group.id)] || `#${rankings.findIndex(r => r.group.id === group.id) + 1}`}
                                    </span>
                                )}
                            </div>
                            {/* Lane */}
                            <div className={`relative h-14 bg-gradient-to-r ${laneColors[idx % laneColors.length]} rounded-xl border border-slate-200/50 dark:border-slate-700/50 overflow-hidden`}>
                                {/* Finish line marker */}
                                <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-r from-transparent to-emerald-200/50 dark:to-emerald-800/30 border-l-2 border-dashed border-emerald-400 dark:border-emerald-600 flex items-center justify-center">
                                    <span className="text-xs">🏁</span>
                                </div>
                                {/* Duck */}
                                <div
                                    className="absolute top-1/2 -translate-y-1/2 text-3xl transition-all"
                                    style={{
                                        left: `${Math.min((positions[group.id] || 0) * 0.88, 88)}%`,
                                        transition: raceState === 'racing' ? 'left 0.1s linear' : 'left 0.5s ease-out',
                                    }}
                                >
                                    {duckEmojis[idx % duckEmojis.length]}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}


// ══════════════════════════════════════════════════════════════════════════════
// TAB 4: BULK GRADE
// ══════════════════════════════════════════════════════════════════════════════
function BulkGrade({ students, groups, sectionId, data, gradeSettings, addToast }) {
    const { updateWrittenScore, updatePerformanceScore, updateMajorExamScore } = useData();

    const [selectedGroup, setSelectedGroup] = useState('all');
    const [selectedStudentIds, setSelectedStudentIds] = useState(() => students.map(s => s.id));
    // The share each list really has in the grade, also when it is one part of a split category.
    const weightOf = (source) => leafCategories(gradeSettings.categories).find((part) => part.source === source)?.weight ?? 0;
    const [assessmentType, setAssessmentType] = useState('written');
    const [selectedAssessment, setSelectedAssessment] = useState('');
    const [score, setScore] = useState('');

    const writtenAssessments = data.writtenAssessments.filter(w => w.sectionId === sectionId);
    const performanceActivities = data.performanceActivities.filter(p => p.sectionId === sectionId);
    const majorExams = data.majorExams.filter(m => m.sectionId === sectionId);

    const assessments = assessmentType === 'written' ? writtenAssessments
        : assessmentType === 'performance' ? performanceActivities
            : majorExams;
    const getAssessmentName = (assessment) => assessment.title || assessment.name || 'Untitled assessment';

    // When group selection changes, update selected students
    const handleGroupChange = (groupId) => {
        setSelectedGroup(groupId);
        if (groupId === 'all') {
            setSelectedStudentIds(students.map(s => s.id));
        } else if (groupId === 'none') {
            setSelectedStudentIds([]);
        } else {
            const group = groups.find(g => g.id === groupId);
            setSelectedStudentIds(group ? [...group.studentIds] : []);
        }
    };

    const toggleStudent = (id) => {
        setSelectedStudentIds(prev =>
            prev.includes(id) ? prev.filter(sid => sid !== id) : [...prev, id]
        );
        setSelectedGroup('custom');
    };

    const handleApplyGrade = () => {
        if (!selectedAssessment) { addToast('Select an assessment first', 'error'); return; }
        if (score === '' || isNaN(score)) { addToast('Enter a valid score', 'error'); return; }
        if (selectedStudentIds.length === 0) { addToast('Select at least one student', 'error'); return; }

        const numScore = Number(score);
        const assessment = assessments.find(a => a.id === selectedAssessment);
        if (!assessment) return;

        if (assessment.locked) { addToast('This item is locked. Unlock it on the grading page first.', 'error'); return; }
        if (scoringOf(assessment) === 'rubric') { addToast('This item uses a rubric. Score it on the grading page.', 'error'); return; }
        if (scoringOf(assessment) === 'passfail' && numScore !== 0 && numScore !== Number(assessment.maxScore)) {
            addToast(`This item is pass or fail: enter ${assessment.maxScore} to pass or 0 to fail.`, 'error');
            return;
        }

        if (numScore < 0 || numScore > Number(assessment.maxScore)) {
            addToast(`Score must be between 0 and ${assessment.maxScore}`, 'error');
            return;
        }

        selectedStudentIds.forEach(studentId => {
            if (assessmentType === 'written') {
                updateWrittenScore(selectedAssessment, studentId, numScore);
            } else if (assessmentType === 'performance') {
                updatePerformanceScore(selectedAssessment, studentId, numScore);
            } else {
                updateMajorExamScore(selectedAssessment, studentId, numScore);
            }
        });

        addToast(`Grade ${numScore} applied to ${selectedStudentIds.length} student(s) for "${getAssessmentName(assessment)}"`, 'success');
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Selection */}
            <div className="space-y-4">
                {/* Group / Student Selection */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
                    <h3 className="font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                        <Users className="w-4 h-4 text-indigo-500" /> Select Students
                    </h3>

                    {/* Quick select by group */}
                    <div className="flex flex-wrap gap-2 mb-3">
                        <button onClick={() => handleGroupChange('all')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${selectedGroup === 'all' ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}>
                            All ({students.length})
                        </button>
                        <button onClick={() => handleGroupChange('none')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${selectedGroup === 'none' ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}>
                            None
                        </button>
                        {groups.map(g => (
                            <button key={g.id} onClick={() => handleGroupChange(g.id)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${selectedGroup === g.id ? 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}>
                                {g.name} ({g.studentIds.length})
                            </button>
                        ))}
                    </div>

                    {/* Student checkboxes */}
                    <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                        {students.map(s => (
                            <label key={s.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                                <input type="checkbox" checked={selectedStudentIds.includes(s.id)}
                                    onChange={() => toggleStudent(s.id)}
                                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                                <span className="text-sm text-slate-700 dark:text-slate-300">{s.lastName}, {s.firstName}</span>
                            </label>
                        ))}
                    </div>
                    <p className="text-xs text-slate-400 mt-2">{selectedStudentIds.length} student(s) selected</p>
                </div>
            </div>

            {/* Right: Assessment & Score */}
            <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
                    <h3 className="font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                        <Award className="w-4 h-4 text-indigo-500" /> Assessment & Score
                    </h3>

                    {/* Assessment Type */}
                    <div className="mb-4">
                        <label className="label">Assessment Type</label>
                        <div className="flex gap-2">
                            {[
                                { id: 'written', label: `Written (${weightOf('written')}%)` },
                                { id: 'performance', label: `Performance (${weightOf('activities')}%)` },
                                { id: 'exam', label: `Major Exam (${weightOf('majorExams')}%)` },
                            ].map(t => (
                                <button key={t.id} onClick={() => { setAssessmentType(t.id); setSelectedAssessment(''); }}
                                    className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${assessmentType === t.id ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                                    {t.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Assessment Dropdown */}
                    <div className="mb-4">
                        <label className="label">Select Assessment</label>
                        <select className="input-field w-full" value={selectedAssessment}
                            onChange={e => setSelectedAssessment(e.target.value)}>
                            <option value="">Choose an assessment...</option>
                            {assessments.map(a => (
                                <option key={a.id} value={a.id}>{getAssessmentName(a)} (Max: {a.maxScore})</option>
                            ))}
                        </select>
                    </div>

                    {/* Score Input */}
                    <div className="mb-6">
                        <label className="label">Score</label>
                        <input type="number" className="input-field w-full text-lg" placeholder="Enter score"
                            value={score} onChange={e => setScore(e.target.value)}
                            min={0} max={assessments.find(a => a.id === selectedAssessment)?.maxScore || 100} />
                        {selectedAssessment && (
                            <p className="text-xs text-slate-400 mt-1">Max score: {assessments.find(a => a.id === selectedAssessment)?.maxScore}</p>
                        )}
                    </div>

                    {/* Apply Button */}
                    <button onClick={handleApplyGrade}
                        disabled={!selectedAssessment || score === '' || selectedStudentIds.length === 0}
                        className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-semibold shadow-md shadow-indigo-600/20 hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                        <Zap className="w-5 h-5 text-white" /> Apply Grade to {selectedStudentIds.length} Student(s)
                    </button>
                </div>

                {/* Preview */}
                {selectedStudentIds.length > 0 && selectedAssessment && score !== '' && (
                    <div className="bg-indigo-50 dark:bg-indigo-900/10 border border-indigo-200 dark:border-indigo-800/30 rounded-xl p-4">
                        <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300 mb-2">Preview:</p>
                        <p className="text-xs text-indigo-600 dark:text-indigo-400">
                            Score <strong>{score}</strong> will be applied to{' '}
                            <strong>{selectedStudentIds.length}</strong> student(s) for{' '}
                            <strong>"{getAssessmentName(assessments.find(a => a.id === selectedAssessment) || {})}"</strong>
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}
