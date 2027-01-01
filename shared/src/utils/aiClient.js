import { getDesktopBridge } from './desktopStorage';

let cachedAppleStatus = null;
let cachedAppleStatusAt = 0;
const APPLE_STATUS_TTL_MS = 10000;

export async function getAppleIntelligenceStatus({ forceRefresh = false } = {}) {
  const bridge = getDesktopBridge();
  if (!bridge?.getAppleAIStatus) {
    return {
      available: false,
      provider: 'apple-intelligence',
      model: 'Apple Intelligence (On-Device)',
      reason: 'Apple Intelligence requires the native macOS desktop app.',
    };
  }

  const now = Date.now();
  if (!forceRefresh && cachedAppleStatus && now - cachedAppleStatusAt < APPLE_STATUS_TTL_MS) {
    return cachedAppleStatus;
  }

  try {
    const status = await bridge.getAppleAIStatus();
    cachedAppleStatus = {
      available: Boolean(status?.available),
      provider: 'apple-intelligence',
      model: status?.model || 'Apple Intelligence (On-Device)',
      reason: status?.reason || null,
      contextSize: Number(status?.contextSize) || null,
    };
    cachedAppleStatusAt = Date.now();
    return cachedAppleStatus;
  } catch (err) {
    return {
      available: false,
      provider: 'apple-intelligence',
      model: 'Apple Intelligence (On-Device)',
      reason: err?.message || 'Unable to query Apple Intelligence availability.',
    };
  }
}

/**
 * One assistant turn on the on-device model. Nothing leaves the Mac.
 * Returns the reply plus any changes the model prepared; the caller decides whether to apply them.
 */
export async function runAssistant(request) {
  const status = await getAppleIntelligenceStatus();
  const bridge = getDesktopBridge();
  if (!status.available || !bridge?.generateAppleAI) {
    throw new Error(status.reason || 'Apple Intelligence is unavailable on this Mac.');
  }
  const res = await bridge.generateAppleAI(request);
  if (!res?.ok) throw new Error(res?.error || 'Apple Intelligence failed to generate a response.');
  return { text: res.text || '', actions: res.actions || [] };
}
