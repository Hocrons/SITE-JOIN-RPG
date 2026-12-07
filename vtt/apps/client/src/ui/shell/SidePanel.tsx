import * as Tabs from '@radix-ui/react-tabs';
import { PanelRightClose } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton } from '../kit/IconButton';
import { t } from '../strings';

export interface PanelTab {
  id: string;
  label: string;
  icon: ReactNode;
  count?: number;
  content: ReactNode;
}

/**
 * Right side panel with tabs (UI-1). Every tab stays mounted (forceMount + hidden), so panels that drive the map
 * (rules overlay) keep working while another tab is shown.
 */
export function SidePanel({ tabs, value, onValue, onCollapse }: { tabs: PanelTab[]; value: string; onValue(id: string): void; onCollapse(): void }) {
  return (
    <Tabs.Root className="sidepanel-inner glass" value={value} onValueChange={onValue} aria-label={t.ui.panelLabel}>
      <div className="side-head">
        <Tabs.List className="tabs-list" aria-label={t.ui.panelLabel}>
          {tabs.map((tab) => (
            <Tabs.Trigger key={tab.id} value={tab.id} className="tab" title={tab.label}>
              {tab.icon}
              <span className="tab-label">{tab.label}</span>
              {tab.count ? <span className="count" aria-hidden>{tab.count}</span> : null}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <IconButton label={t.ui.hidePanel} side="left" icon={<PanelRightClose size={18} />} onClick={onCollapse} />
      </div>
      {tabs.map((tab) => (
        <Tabs.Content key={tab.id} value={tab.id} className="tab-body" forceMount hidden={tab.id !== value}>
          {tab.content}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
