import type { ReactNode } from 'react';

export function SettingGroup({ children }: { children: ReactNode }) {
  return <div className="setting-group"><div className="setting-items">{children}</div></div>;
}

export function SettingItem({ name, description, children }: { name: ReactNode, description?: ReactNode, children?: ReactNode }) {
  return (
    <div className="setting-item">
      <div className="setting-item-info">
        <div className="setting-item-name">{name}</div>
        {description != null && <div className="setting-item-description">{description}</div>}
      </div>
      <div className="setting-item-control">{children}</div>
    </div>
  );
}
