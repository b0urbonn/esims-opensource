# eSIMS for Windows

64-bit Windows. Build on a Windows PC, or let the **Windows build** GitHub Action do it.

```bash
npm run setup
npm start
npm run build
```

`setup` is needed once, `start` runs the app, and `build` puts the installer, `eSIMS-Setup-<version>.exe`, in `release/`. Quit eSIMS first: a copy started this way uses the same records as the installed app.

The installer is unsigned, so Windows may warn on first run: choose **More info**, then **Run anyway**. The Assistant is Mac only.
