import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Box, ChevronDown, ChevronUp, Eye, Grid3x3, House, Layers, Settings2, View } from 'lucide-react';
import type { Floor } from '@vtt/world-core';
import type { CameraPreset, ViewSettings, WallMode } from '../../scene/view-settings';
import { IconButton, Tip } from '../kit/IconButton';
import { t } from '../strings';

const PRESET_ICON: Record<CameraPreset, React.ReactNode> = { top: <Grid3x3 size={17} />, iso: <Box size={17} />, perspective: <View size={17} /> };
const WALL_ICON: Record<WallMode, React.ReactNode> = { up: <Layers size={17} />, cutaway: <Eye size={17} />, down: <ChevronDown size={17} /> };

/** Floating view dock at the bottom of the map: floor, camera preset, walls, roof and more view options. */
export function ViewDock({ floors, view, onView, glass, onGlass }: { floors: Floor[]; view: ViewSettings; onView(patch: Partial<ViewSettings>): void; glass: boolean; onGlass(on: boolean): void }) {
  const idx = floors.findIndex((f) => f.index === view.floorIndex);
  return (
    <div className="dock-wrap">
    <div className="dock glass" role="toolbar" aria-label={t.ui.view}>
      {floors.length > 1 && (
        <>
          <IconButton label={`${t.ui.floor} abaixo`} keys="PgDn" side="top" icon={<ChevronDown size={17} />} disabled={idx <= 0} onClick={() => onView({ floorIndex: floors[idx - 1]!.index })} />
          <div className="seg" role="group" aria-label={t.floors}>
            {floors.map((f) => (
              <button key={f.id} aria-pressed={view.floorIndex === f.index} onClick={() => onView({ floorIndex: f.index })}>
                {f.name}
              </button>
            ))}
          </div>
          <IconButton label={`${t.ui.floor} acima`} keys="PgUp" side="top" icon={<ChevronUp size={17} />} disabled={idx >= floors.length - 1} onClick={() => onView({ floorIndex: floors[idx + 1]!.index })} />
          <span className="sep" />
        </>
      )}
      <div className="seg" role="group" aria-label={t.camera}>
        {(Object.keys(t.presets) as CameraPreset[]).map((p) => (
          <IconButton key={p} side="top" label={t.presets[p]} icon={PRESET_ICON[p]} pressed={view.preset === p} onClick={() => onView({ preset: p })} />
        ))}
      </div>
      <span className="sep" />
      <div className="seg" role="group" aria-label={t.walls}>
        {(Object.keys(t.wallModes) as WallMode[]).map((m) => (
          <IconButton key={m} side="top" label={`${t.ui.wallsShort}: ${t.wallModes[m]}`} keys={m === 'cutaway' ? 'W' : undefined} icon={WALL_ICON[m]} pressed={view.wallMode === m} onClick={() => onView({ wallMode: m })} />
        ))}
      </div>
      <IconButton side="top" label={t.roof} icon={<House size={17} />} pressed={view.showRoof} onClick={() => onView({ showRoof: !view.showRoof })} />
      <DropdownMenu.Root>
        <Tip label={t.ui.viewOptions} side="top">
          <DropdownMenu.Trigger asChild>
            <button type="button" className="icon-btn" aria-label={t.ui.viewOptions}>
              <Settings2 size={17} />
            </button>
          </DropdownMenu.Trigger>
        </Tip>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className="menu" side="top" sideOffset={10} align="end">
            <DropdownMenu.CheckboxItem className="menu-item" checked={view.reducedMotion} onCheckedChange={(c) => onView({ reducedMotion: c === true })}>
              <input type="checkbox" readOnly checked={view.reducedMotion} tabIndex={-1} aria-hidden /> {t.reducedMotion}
            </DropdownMenu.CheckboxItem>
            <DropdownMenu.CheckboxItem className="menu-item" checked={glass} onCheckedChange={(c) => onGlass(c === true)}>
              <input type="checkbox" readOnly checked={glass} tabIndex={-1} aria-hidden /> {t.ui.glass}
            </DropdownMenu.CheckboxItem>
            <DropdownMenu.Separator className="menu-sep" />
            <DropdownMenu.Label className="menu-label">{t.ui.shortcutsTitle}</DropdownMenu.Label>
            {t.ui.shortcutList.map(([k, what]) => (
              <div key={k} className="menu-item" style={{ cursor: 'default' }}>
                {what}
                <span className="right">{k}</span>
              </div>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
    </div>
  );
}
