import { Command } from 'cmdk';
import { Search } from 'lucide-react';
import { matchAction, type Action } from '../actions';
import { t } from '../strings';

/** Ctrl+K: find any map action by name (cmdk filtering; groups and shortcut hints from ui/actions.ts). */
export function CommandPalette({ open, onOpenChange, actions }: { open: boolean; onOpenChange(open: boolean): void; actions: Action[] }) {
  const groups = [...new Set(actions.map((a) => a.group))];
  return (
    <Command.Dialog open={open} onOpenChange={onOpenChange} label={t.palette.title} filter={matchAction} overlayClassName="palette-overlay" contentClassName="palette glass">
      <div className="palette-input">
        <Search size={18} aria-hidden />
        <Command.Input placeholder={t.palette.placeholder} aria-label={t.palette.title} />
      </div>
      <Command.List className="palette-list">
        <Command.Empty className="palette-empty">{t.palette.empty}</Command.Empty>
        {groups.map((group) => (
          <Command.Group key={group} heading={group}>
            {actions
              .filter((a) => a.group === group)
              .map((a) => (
                <Command.Item
                  key={a.id}
                  value={`${a.label} ${a.id}`}
                  keywords={a.keywords}
                  className="menu-item"
                  onSelect={() => {
                    onOpenChange(false);
                    a.run();
                  }}
                >
                  {a.label}
                  {a.keys && <span className="right">{a.keys}</span>}
                </Command.Item>
              ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command.Dialog>
  );
}
