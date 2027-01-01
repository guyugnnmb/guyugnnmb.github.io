let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Synthesizes a soft acoustic bell chime via Web Audio API without external audio files.
 */
export function playChime(kind: 'focusDone' | 'breakDone' = 'focusDone'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes =
    kind === 'focusDone'
      ? [
          { freq: 523.25, delay: 0, dur: 0.55, gain: 0.14 },
          { freq: 659.25, delay: 0.14, dur: 0.65, gain: 0.12 },
          { freq: 783.99, delay: 0.28, dur: 0.9, gain: 0.11 },
        ]
      : [
          { freq: 587.33, delay: 0, dur: 0.45, gain: 0.12 },
          { freq: 440.0, delay: 0.16, dur: 0.7, gain: 0.11 },
        ];

  for (const n of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, now + n.delay);

    gain.gain.setValueAtTime(0.0001, now + n.delay);
    gain.gain.exponentialRampToValueAtTime(n.gain, now + n.delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + n.delay);
    osc.stop(now + n.delay + n.dur + 0.05);
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function sendDesktopNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, silent: true });
  } catch {
    // Ignore browser restriction errors
  }
}
