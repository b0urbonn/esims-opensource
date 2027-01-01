import Modal from './Modal';

const formatValue = (value) => value || 'Not set';

export default function StudentProfileConflictModal({
  open,
  studentName,
  changes,
  onKeepExisting,
  onReplace,
  onCancel,
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="Student information already exists"
      size="lg"
      footer={(
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
          <button type="button" onClick={onKeepExisting} className="btn-secondary">Keep existing information</button>
          <button type="button" onClick={onReplace} className="btn-primary">Replace for all records</button>
        </div>
      )}
    >
      <div className="space-y-4">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{studentName || 'This student'} is already in the database.</p>
          <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
            The student ID matches an existing record. Review the differences below before deciding which shared profile information to use.
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)] bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <div className="px-3 py-3">Field</div>
            <div className="border-l border-slate-200 px-3 py-3 dark:border-slate-700">Existing</div>
            <div className="border-l border-slate-200 px-3 py-3 dark:border-slate-700">New</div>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {changes.map((change) => (
              <div key={change.key} className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)] text-sm">
                <div className="px-3 py-3 font-medium text-slate-700 dark:text-slate-300">{change.label}</div>
                <div className="break-words border-l border-slate-100 px-3 py-3 text-slate-500 dark:border-slate-800 dark:text-slate-400">{formatValue(change.existing)}</div>
                <div className="break-words border-l border-slate-100 bg-teal-50/60 px-3 py-3 font-medium text-teal-900 dark:border-slate-800 dark:bg-teal-950/20 dark:text-teal-200">{formatValue(change.incoming)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
