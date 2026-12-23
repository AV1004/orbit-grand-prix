/**
 * Remembered visitor choices (localStorage, prefix "vo."). Every read and
 * write survives blocked storage (private mode, strict cookie settings).
 */
export type Theme = 'white' | 'cyan';
export type Speed = 'pause' | 'slow' | 'normal' | 'fast';

export const SPEEDS: Speed[] = ['pause', 'slow', 'normal', 'fast'];
export const SPEED_FACTOR: Record<Speed, number> = { pause: 0, slow: 0.3, normal: 1, fast: 3.5 };

function read(key: string): string | null {
  try { return localStorage.getItem('vo.' + key); } catch { return null; }
}
function write(key: string, value: string): void {
  try { localStorage.setItem('vo.' + key, value); } catch { /* storage blocked */ }
}

export const prefs = {
  theme(): Theme { return read('theme') === 'cyan' ? 'cyan' : 'white'; },
  setTheme(t: Theme): void { write('theme', t); },
  speed(reducedMotion: boolean): Speed {
    const v = read('speed');
    return (SPEEDS as string[]).includes(v ?? '') ? (v as Speed) : reducedMotion ? 'slow' : 'normal';
  },
  setSpeed(s: Speed): void { write('speed', s); },
  tod(): 'night' | 'morning' { return read('tod') === 'morning' ? 'morning' : 'night'; },
  setTod(t: 'night' | 'morning'): void { write('tod', t); },
  hinted(): boolean { return read('hinted') === '1'; },
  setHinted(): void { write('hinted', '1'); },
};
