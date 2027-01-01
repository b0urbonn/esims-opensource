# eSIMS for Mac

For Macs with Apple silicon.

```bash
npm run setup
npm start
npm run build
```

`setup` is needed once, `start` runs the app, and `build` puts the .app, .dmg and .zip in `release/`. Quit eSIMS first: a copy started this way uses the same records as the installed app.

The Assistant is compiled from `apple-ai/` and needs the macOS 26 SDK or later. Without it the app still builds, but the Assistant does not work.

The app is ad-hoc signed, not notarized (that needs an Apple Developer ID). On another Mac, open it once, then go to **System Settings → Privacy & Security** and choose **Open Anyway**.
