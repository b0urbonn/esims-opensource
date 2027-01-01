# eSIMS

Offline-first class record and grading app for teachers, on **macOS and Windows**. Electron, React, Vite and Tailwind CSS.

No account, no internet, no cloud. Records are saved on your own computer, with daily backups and JSON export and import.

Prefer your browser? [eSIMS Online](https://esims.marsu-cics.com/login) is a separate, paid version. Its code is not part of this repository.

Website and downloads: https://esims.marsu-cics.com/download/

## What it does

- Courses, sections, students, attendance and a grading hub
- 30-30-40 grading with parts, or your own categories
- Points, rubric, pass or fail, bonus and recitation scoring
- Printable class record with PDF preview; Excel, Word and CSV export
- Analytics, leaderboard, schedule, recycle bin, undo and redo
- On Macs with Apple Intelligence, an on-device assistant

## Folders

| Folder | What is inside |
| --- | --- |
| [`esims-mac/`](esims-mac) | Mac only: installer settings, icon, Apple Intelligence helper |
| [`esims-win/`](esims-win) | Windows only: installer settings and icon |
| [`shared/`](shared) | The app itself, used by both. A fix here fixes both. |
| [`website/`](website) | Landing page and motion video |

## Build

You need [Node.js](https://nodejs.org) 22 or later.

```bash
cd esims-mac     # or: cd esims-win
npm run setup    # once, installs dependencies
npm start        # run the app
npm run build    # make the installer, in release/
```

If npm blocked the install scripts, run `node node_modules/electron/install.js` and `node node_modules/esbuild/install.js` inside `shared/`.

Tests: `cd shared && npm test`

## Where your records are

- Mac: `~/Library/Application Support/eSIMS/eSIMS-Data`
- Windows: `%APPDATA%\eSIMS\eSIMS-Data`

## License

[MIT](LICENSE) © 2026 Raphael Dale Ogbac. Icons and fonts keep their own licenses: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Made by **Raphael Dale Ogbac** · [b0urbonn.github.io](https://b0urbonn.github.io)
