import { useState } from 'react';
import { FileText, ShieldCheck } from '../icons';
import Modal from './Modal';
import About from './About';
import { computerName } from '../utils/platform';

const notices = {
    terms: {
        title: 'Terms and Conditions',
        icon: FileText,
        sections: [
            {
                heading: 'Use of eSIMS',
                text: 'eSIMS is a free class record and grading app released under the MIT license. You may use, copy, change and share it under that license.',
            },
            {
                heading: 'Your responsibility',
                text: 'Review grades before you submit them and follow your school\'s grading and data privacy rules. Your computer and backup files hold student records, so keep them safe.',
            },
            {
                heading: 'No warranty',
                text: 'eSIMS is provided as is, without warranty of any kind. Keep your own backups.',
            },
            {
                heading: 'Changes',
                text: 'These notes may change with new versions of the app.',
            },
        ],
    },
    privacy: {
        title: 'Privacy Notice',
        icon: ShieldCheck,
        sections: [
            {
                heading: 'Information we use',
                text: `eSIMS runs on your ${computerName}. Student records, grades, attendance and preferences are saved on this device. There is no account, no cloud sync and no telemetry.`,
            },
            {
                heading: 'How information is used',
                text: 'It is used only for grading, attendance, schedules, reports and backups on your device. The Assistant on Mac also runs on the device, through Apple Intelligence.',
            },
            {
                heading: 'Security and sharing',
                text: 'Anyone who can open your computer account or backup files can read them. Share them only with people allowed to see student records.',
            },
            {
                heading: 'Questions and requests',
                text: 'Report problems on the project\'s GitHub page. For requests about a student\'s records, contact your school.',
            },
        ],
    },
};

export default function LegalNotices({ compact = false }) {
    const [openNotice, setOpenNotice] = useState(null);
    const [aboutOpen, setAboutOpen] = useState(false);
    const notice = openNotice ? notices[openNotice] : null;
    const Icon = notice?.icon;

    return (
        <>
            <div className={`flex items-center justify-center gap-3 ${compact ? 'text-[11px]' : 'text-xs'} text-slate-400 dark:text-slate-500`}>
                <button
                    type="button"
                    onClick={() => setAboutOpen(true)}
                    className="underline decoration-slate-300 underline-offset-2 transition-colors hover:text-slate-700 dark:decoration-slate-600 dark:hover:text-slate-300"
                >
                    About &amp; Support
                </button>
                <span aria-hidden="true">•</span>
                <button
                    type="button"
                    onClick={() => setOpenNotice('terms')}
                    className="underline decoration-slate-300 underline-offset-2 transition-colors hover:text-slate-700 dark:decoration-slate-600 dark:hover:text-slate-300"
                >
                    Terms and Conditions
                </button>
                <span aria-hidden="true">•</span>
                <button
                    type="button"
                    onClick={() => setOpenNotice('privacy')}
                    className="underline decoration-slate-300 underline-offset-2 transition-colors hover:text-slate-700 dark:decoration-slate-600 dark:hover:text-slate-300"
                >
                    Privacy Notice
                </button>
            </div>

            <About open={aboutOpen} onClose={() => setAboutOpen(false)} />

            <Modal
                open={Boolean(notice)}
                onClose={() => setOpenNotice(null)}
                title={notice?.title}
                icon={Icon}
                size="lg"
            >
                {notice && (
                    <div className="space-y-4 text-sm leading-6 text-slate-600 dark:text-slate-300">
                        <p className="text-xs text-slate-400 dark:text-slate-500">Last updated: January 1, 2027</p>
                        {notice.sections.map((section) => (
                            <section key={section.heading}>
                                <h3 className="mb-1 font-semibold text-slate-900 dark:text-white">{section.heading}</h3>
                                <p>{section.text}</p>
                            </section>
                        ))}
                    </div>
                )}
            </Modal>
        </>
    );
}
