'use client';

import { useUiStore } from '@/stores/ui.store';

let context: AudioContext | null = null;
let lastPlayed = -Infinity;

export function disableAlertSound(): void {
  const previous = context;
  context = null;
  lastPlayed = -Infinity;
  useUiStore.getState().setAlertSoundEnabled(false);
  if (previous && previous.state !== 'closed') void previous.close().catch(() => undefined);
}

// Called only from a user gesture: browsers may otherwise block audio playback.
export async function enableAlertSound(): Promise<void> {
  if (typeof window === 'undefined' || !window.AudioContext) {
    throw new Error('Trình duyệt này chưa hỗ trợ âm báo.');
  }
  const current = context ?? new window.AudioContext();
  context = current;
  current.onstatechange = () => {
    if (context === current) {
      useUiStore.getState().setAlertSoundEnabled(current.state === 'running');
    }
  };
  try {
    await current.resume();
    if (context !== current) return;
    if (current.state !== 'running') throw new Error('Chưa thể bật âm báo. Vui lòng thử lại.');
    useUiStore.getState().setAlertSoundEnabled(true);
    playAlertSound();
  } catch (error) {
    if (context === current) disableAlertSound();
    throw error;
  }
}

export function playAlertSound(): void {
  if (!context || context.state !== 'running' || !useUiStore.getState().alertSoundEnabled) return;
  const now = context.currentTime;
  // A burst of distinct events should not create overlapping alarm sounds.
  if (now - lastPlayed < 1) return;
  lastPlayed = now;
  try {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0, now);
    for (const offset of [0, 0.22, 0.44]) {
      gain.gain.linearRampToValueAtTime(0.1, now + offset + 0.02);
      gain.gain.linearRampToValueAtTime(0, now + offset + 0.16);
      gain.gain.setValueAtTime(0, now + offset + 0.22);
    }
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(now);
    oscillator.stop(now + 0.66);
  } catch {
    // Visual notifications and cache invalidation must survive audio failures.
    disableAlertSound();
  }
}
