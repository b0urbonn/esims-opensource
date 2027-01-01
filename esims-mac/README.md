# eSIMS for Mac

For Macs with Apple silicon.

```bash
npm run setup    # once
npm start        # run the app
npm run build    # .app, .dmg and .zip in release/
```

The Assistant is compiled from `apple-ai/` and needs the macOS 26 SDK or later. Without it the app still builds, with no Assistant.

The app is ad-hoc signed, not notarized (that needs an Apple Developer ID). On another Mac, open it once, then go to **System Settings → Privacy & Security** and choose **Open Anyway**.
