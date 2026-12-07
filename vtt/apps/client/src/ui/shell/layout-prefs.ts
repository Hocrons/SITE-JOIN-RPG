/** Shell layout remembered per browser (UI-1): side panel open/closed, focus mode, active tab per mode. */
export interface LayoutPrefs {
  panelOpen: boolean;
  focus: boolean;
  playTab: string;
  editTab: string;
  /** Translucent blurred islands over the map; off = solid (cheaper on weak GPUs). */
  glass: boolean;
}

export const DEFAULT_PREFS: LayoutPrefs = { panelOpen: true, focus: false, playTab: 'selection', editTab: 'props', glass: true };
const KEY = 'vtt.ui.layout.v1';

export function loadPrefs(storage: Pick<Storage, 'getItem'> | undefined): LayoutPrefs {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? 'null') as Partial<LayoutPrefs> | null;
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
    return {
      panelOpen: typeof raw.panelOpen === 'boolean' ? raw.panelOpen : DEFAULT_PREFS.panelOpen,
      focus: typeof raw.focus === 'boolean' ? raw.focus : DEFAULT_PREFS.focus,
      playTab: typeof raw.playTab === 'string' && raw.playTab.length < 40 ? raw.playTab : DEFAULT_PREFS.playTab,
      editTab: typeof raw.editTab === 'string' && raw.editTab.length < 40 ? raw.editTab : DEFAULT_PREFS.editTab,
      glass: typeof raw.glass === 'boolean' ? raw.glass : DEFAULT_PREFS.glass,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(storage: Pick<Storage, 'setItem'> | undefined, prefs: LayoutPrefs): void {
  try {
    storage?.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* private mode / quota: the layout simply is not remembered */
  }
}

/** The tab to show: the remembered one when it exists in this mode, else the first. */
export function pickTab(wanted: string, available: readonly string[]): string {
  return available.includes(wanted) ? wanted : (available[0] ?? wanted);
}

/** Initials for presence avatars ("Agente Ana" → "AA"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  if (parts.length === 0) return '?';
  const letters = parts.length === 1 ? parts[0]!.slice(0, 2) : parts[0]![0]! + parts[parts.length - 1]![0]!;
  return letters.toUpperCase();
}
