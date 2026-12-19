let sharedAudioCtx: AudioContext | null = null;

/**
 * Synthesizes a subtle tactile mechanical latch click via Web Audio API.
 * Fails silently in headless or restricted audio environments.
 */
export function playMechanicalClick(kind: 'latch' | 'sfp' | 'snap' = 'latch'): void {
  if (typeof window === 'undefined') return;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();

    const startFreq = kind === 'sfp' ? 920 : kind === 'snap' ? 1450 : 1220;
    const endFreq = kind === 'sfp' ? 240 : 320;
    const duration = kind === 'sfp' ? 0.055 : 0.038;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);

    osc.start(now);
    osc.stop(now + duration);
  } catch {
    // Ignore audio context restrictions in headless/automated browsers
  }
}
