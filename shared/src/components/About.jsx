import { version } from '../../package.json';
import changelog from '../../../CHANGELOG.md?raw';
import supportQr from '../../../website/assets/support-qr.png';
import Modal from './Modal';

// The newest entry of CHANGELOG.md: its "###" groups and "-" items.
const latest = (changelog.split(/^## /m)[1] || '')
    .split(/^### /m)
    .slice(1)
    .map((group) => {
        const [heading, ...lines] = group.trim().split('\n');
        return { heading, items: lines.filter((line) => line.startsWith('- ')).map((line) => line.slice(2)) };
    });

export default function About({ open, onClose }) {
    return (
        <Modal open={open} onClose={onClose} title="About eSIMS" size="lg">
            <div className="space-y-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
                <p>
                    <span className="font-semibold text-slate-900 dark:text-white">eSIMS {version}</span>
                    {' · '}A free, open-source class record and grading app for teachers, made by Raphael Dale Ogbac.{' '}
                    <a href="https://github.com/b0urbonn/esims-opensource" target="_blank" rel="noreferrer" className="underline">GitHub</a>
                </p>

                <p>
                    Prefer your browser?{' '}
                    <a href="https://esims.marsu-cics.com/login" target="_blank" rel="noreferrer" className="underline">eSIMS Online</a> is the paid version.
                </p>

                <section>
                    <h3 className="mb-2 font-semibold text-slate-900 dark:text-white">What is new in {version}</h3>
                    {latest.map((group) => (
                        <div key={group.heading} className="mb-2">
                            <p className="text-xs font-bold uppercase tracking-wider">{group.heading}</p>
                            <ul className="list-disc pl-5">
                                {group.items.map((item) => <li key={item}>{item}</li>)}
                            </ul>
                        </div>
                    ))}
                </section>

                <section className="text-center">
                    <h3 className="mb-1 font-semibold text-slate-900 dark:text-white">Support eSIMS</h3>
                    <p>eSIMS is free. Donations through InstaPay are welcome; transfer fees may apply.</p>
                    <img src={supportQr} alt="GoTyme InstaPay QR code for Raphael Dale Ogbac" className="mx-auto mt-3 w-56 rounded-xl" />
                </section>
            </div>
        </Modal>
    );
}
