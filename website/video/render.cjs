// Renders video.html to ../assets/esims.mp4, one frame at a time. Needs ffmpeg.
//   From the repo root: shared/node_modules/.bin/electron website/video/render.cjs
const path = require('node:path');
const { once } = require('node:events');
const { spawn, execFileSync } = require('node:child_process');
const { app, BrowserWindow } = require('electron');

const FPS = 30;
const assets = path.join(__dirname, '..', 'assets');
app.commandLine.appendSwitch('force-device-scale-factor', '1');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1920, height: 1080, useContentSize: true, show: false, webPreferences: { offscreen: true } });
  await win.loadFile(path.join(__dirname, 'video.html'));
  const page = (code) => win.webContents.executeJavaScript(code);
  await page('document.fonts.ready.then(() => Promise.all([...document.images].map((image) => image.decode()))).then(() => true)');
  const frame = async (seconds) => {
    await page(`seek(${seconds}); new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))`);
    return win.webContents.capturePage();
  };

  const music = path.join(require('node:os').tmpdir(), 'esims-music.wav');
  execFileSync('python3', [path.join(__dirname, 'music.py'), music]);

  const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-i', music,
    '-vf', 'scale=1920:1080', '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '160k', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-shortest',
    path.join(assets, 'esims.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const total = FPS * (await page('DURATION'));
  for (let i = 0; i < total; i += 1) {
    const image = await frame(i / FPS);
    if (!ffmpeg.stdin.write(image.toJPEG(94))) await once(ffmpeg.stdin, 'drain');
  }
  ffmpeg.stdin.end();
  const [code] = await once(ffmpeg, 'close');
  require('node:fs').writeFileSync(path.join(assets, 'poster.jpg'), (await frame(14.5)).resize({ width: 1920 }).toJPEG(86));
  app.exit(code);
});
