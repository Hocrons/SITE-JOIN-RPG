import * as Tooltip from '@radix-ui/react-tooltip';
import type { ReactNode } from 'react';

/** Tooltip with an optional shortcut, for icon-only controls (UI-1). The label is also the accessible name. */
export function Tip({ label, keys, side = 'right', children }: { label: string; keys?: string; side?: 'top' | 'right' | 'bottom' | 'left'; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tooltip" side={side} sideOffset={8} collisionPadding={8}>
          {label}
          {keys && <kbd>{keys}</kbd>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export interface IconButtonProps {
  /** Accessible name and tooltip (keep the old button texts: tests and screen readers rely on them). */
  label: string;
  icon: ReactNode;
  onClick(): void;
  keys?: string;
  pressed?: boolean;
  disabled?: boolean;
  side?: 'top' | 'right' | 'bottom' | 'left';
  className?: string;
  /** Small shortcut hint drawn in the corner. */
  badge?: string;
}

export function IconButton({ label, icon, onClick, keys, pressed, disabled, side, className, badge }: IconButtonProps) {
  return (
    <Tip label={label} keys={keys} side={side}>
      <button type="button" className={`icon-btn ${className ?? ''}`} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
        {icon}
        {badge && (
          <span className="key" aria-hidden>
            {badge}
          </span>
        )}
      </button>
    </Tip>
  );
}
