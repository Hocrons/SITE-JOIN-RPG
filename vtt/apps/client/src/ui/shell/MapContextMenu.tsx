import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

export type MenuEntry =
  | { kind: 'item'; id: string; label: string; icon?: ReactNode; danger?: boolean; keepOpen?: boolean; onSelect(): void }
  | { kind: 'sub'; id: string; label: string; icon?: ReactNode; items: MenuEntry[] }
  | { kind: 'sep'; id: string };

function Entries({ items }: { items: MenuEntry[] }) {
  return (
    <>
      {items.map((it) =>
        it.kind === 'sep' ? (
          <DropdownMenu.Separator key={it.id} className="menu-sep" />
        ) : it.kind === 'sub' ? (
          <DropdownMenu.Sub key={it.id}>
            <DropdownMenu.SubTrigger className="menu-item">
              {it.icon}
              {it.label}
              <ChevronRight size={14} className="right" aria-hidden />
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent className="menu menu-scroll" sideOffset={4} collisionPadding={8}>
                <Entries items={it.items} />
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>
        ) : (
          <DropdownMenu.Item
            key={it.id}
            className={`menu-item ${it.danger ? 'danger' : ''}`}
            onSelect={(e) => {
              if (it.keepOpen) e.preventDefault();
              it.onSelect();
            }}
          >
            {it.icon}
            {it.label}
          </DropdownMenu.Item>
        ),
      )}
    </>
  );
}

/** GM map menu at the pointer (UI-1e): a Radix dropdown anchored to an invisible point where the right click was. */
export function MapContextMenu({ at, title, items, onClose }: { at: { x: number; y: number } | null; title: string; items: MenuEntry[]; onClose(): void }) {
  return (
    <DropdownMenu.Root open={!!at} onOpenChange={(o) => !o && onClose()} modal={false}>
      <DropdownMenu.Trigger asChild>
        <span aria-hidden className="menu-anchor" style={{ left: at?.x ?? 0, top: at?.y ?? 0 }} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="start" sideOffset={2} collisionPadding={8} aria-label={title} onCloseAutoFocus={(e) => e.preventDefault()}>
          <DropdownMenu.Label className="menu-label">{title}</DropdownMenu.Label>
          <Entries items={items} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
