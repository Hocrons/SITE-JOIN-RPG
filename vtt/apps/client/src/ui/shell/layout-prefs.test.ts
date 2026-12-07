import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, initials, loadPrefs, pickTab, savePrefs } from './layout-prefs';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('shell layout prefs', () => {
  it('round-trips and falls back on bad data', () => {
    const s = memory();
    expect(loadPrefs(s)).toEqual(DEFAULT_PREFS);
    savePrefs(s, { panelOpen: false, focus: true, playTab: 'rules', editTab: 'scene', glass: false });
    expect(loadPrefs(s)).toEqual({ panelOpen: false, focus: true, playTab: 'rules', editTab: 'scene', glass: false });
    s.setItem('vtt.ui.layout.v1', '{bad json');
    expect(loadPrefs(s)).toEqual(DEFAULT_PREFS);
    s.setItem('vtt.ui.layout.v1', JSON.stringify({ panelOpen: 'yes', playTab: 3 }));
    expect(loadPrefs(s)).toEqual(DEFAULT_PREFS);
    expect(loadPrefs(undefined)).toEqual(DEFAULT_PREFS);
  });

  it('picks an available tab and builds initials', () => {
    expect(pickTab('table', ['selection', 'rules'])).toBe('selection');
    expect(pickTab('rules', ['selection', 'rules'])).toBe('rules');
    expect(initials('Agente Ana Souza')).toBe('AS');
    expect(initials('Mestre')).toBe('ME');
    expect(initials('Jogadora A (Ana)')).toBe('JA');
    expect(initials('  ')).toBe('?');
  });
});
