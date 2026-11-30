import React from 'react';
import { Card } from '../core/Card.jsx';
import { Badge } from '../core/Badge.jsx';
import { Icon } from '../core/Icon.jsx';
import { MoneyAmount } from './MoneyAmount.jsx';
import { StatusPill } from './StatusPill.jsx';

/** Job row in a feed or dashboard. The budget is the loudest element. */
export function TaskCard({ title, category, budget, distanceKm, when, status, applicants, urgentLabel, onClick, style, ...rest }) {
  return (
    <Card interactive={!!onClick} onClick={onClick} padding="var(--sp-4)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', ...style }} {...rest}>
      <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {category && <Badge tone="brand">{category}</Badge>}
            {urgentLabel && <Badge tone="neutral" icon="clock">{urgentLabel}</Badge>}
          </div>
          <strong style={{ fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)', lineHeight: 1.4 }}>{title}</strong>
        </div>
        {budget != null && <MoneyAmount value={budget} size="md" style={{ alignItems: 'flex-end' }} />}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-4)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
        {distanceKm != null && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="map-pin" size={15} /><span className="tc-num">{distanceKm} km</span></span>}
        {when && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="clock" size={15} />{when}</span>}
        {applicants != null && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="users" size={15} /><span className="tc-num">{applicants}</span> ứng tuyển</span>}
      </div>
      {status && <div><StatusPill status={status} size="sm" /></div>}
    </Card>
  );
}
