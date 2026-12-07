import {
  AppWindow,
  BrickWall,
  Crosshair,
  DoorOpen,
  Focus,
  Ghost,
  Lamp,
  Maximize2,
  Minimize2,
  Mountain,
  MousePointer2,
  Move3d,
  Pencil,
  RotateCw,
  Ruler,
  SquareDashed,
  StairsArrowUpRight,
  UserRound,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { EditorTool } from '../../editor/actions';
import { BUILD_TOOLS, TRANSFORM_TOOLS } from '../../editor/EditorPanel';
import { IconButton } from '../kit/IconButton';
import { t } from '../strings';

const ICON = 20;
const EDITOR_ICONS: Record<Exclude<EditorTool, 'place'>, ReactNode> = {
  translate: <Move3d size={ICON} />,
  rotate: <RotateCw size={ICON} />,
  wall: <BrickWall size={ICON} />,
  room: <SquareDashed size={ICON} />,
  door: <DoorOpen size={ICON} />,
  window: <AppWindow size={ICON} />,
  stairs: <StairsArrowUpRight size={ICON} />,
  light: <Lamp size={ICON} />,
  character: <UserRound size={ICON} />,
  creature: <Ghost size={ICON} />,
  terrain: <Mountain size={ICON} />,
};
/** "Parede (1)" → label "Parede", key "1" (the tooltip shows the key). */
const split = (text: string) => {
  const m = /^(.*) \((.+)\)$/.exec(text);
  return m ? { label: m[1]!, key: m[2]! } : { label: text, key: undefined };
};

export interface ToolRailProps {
  editing: boolean;
  isGm: boolean;
  tool: EditorTool;
  onTool(tool: EditorTool): void;
  ruler: boolean;
  onRuler(): void;
  onFocusSelection(): void;
  canFocusSelection: boolean;
  onEnterEditor(): void;
  focusMode: boolean;
  onFocusMode(): void;
}

/** Vertical tool rail on the left of the map (Roll20/Figma pattern): play tools, or the editor's build tools. */
export function ToolRail(p: ToolRailProps) {
  return (
    <nav className="toolrail glass" aria-label={p.editing ? t.ui.editorTools : t.ui.playTools}>
      {p.editing ? (
        <>
          {TRANSFORM_TOOLS.map((k) => {
            const { key } = split(t.editor.tools[k]);
            return <IconButton key={k} label={t.editor.tools[k]} keys={key} badge={key} icon={EDITOR_ICONS[k]} pressed={p.tool === k} onClick={() => p.onTool(k)} />;
          })}
          <span className="sep" />
          {BUILD_TOOLS.map((k) => {
            const { key } = split(t.editor.tools[k]);
            return <IconButton key={k} label={t.editor.tools[k]} keys={key} badge={key} icon={EDITOR_ICONS[k]} pressed={p.tool === k} onClick={() => p.onTool(k)} />;
          })}
        </>
      ) : (
        <>
          <IconButton label={t.ui.select} icon={<MousePointer2 size={ICON} />} pressed={!p.ruler} onClick={() => p.ruler && p.onRuler()} />
          <IconButton label={p.ruler ? t.ui.rulerClose : t.ui.ruler} icon={<Ruler size={ICON} />} pressed={p.ruler} onClick={p.onRuler} />
          <IconButton label={t.focusShort} keys="F" icon={<Crosshair size={ICON} />} disabled={!p.canFocusSelection} onClick={p.onFocusSelection} />
          {p.isGm && (
            <>
              <span className="sep" />
              <IconButton label={t.editor.enter} icon={<Pencil size={ICON} />} className="accent" onClick={p.onEnterEditor} />
            </>
          )}
        </>
      )}
      <span className="grow" />
      <IconButton
        label={p.focusMode ? t.ui.exitFocus : t.ui.focusMode}
        keys="\"
        icon={p.focusMode ? <Minimize2 size={ICON} /> : p.editing ? <Maximize2 size={ICON} /> : <Focus size={ICON} />}
        pressed={p.focusMode}
        onClick={p.onFocusMode}
      />
    </nav>
  );
}
