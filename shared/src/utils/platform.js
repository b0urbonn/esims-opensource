// One app for macOS and Windows: only some wording and a few features differ.
export const isWindows = typeof window !== 'undefined' && window.esimsDesktop?.platform === 'win32';
export const computerName = isWindows ? 'PC' : 'Mac';
