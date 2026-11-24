import React from 'react';
import { Card } from '../core/Card.jsx';
import { Avatar } from '../core/Avatar.jsx';
import { Badge } from '../core/Badge.jsx';
import { Icon } from '../core/Icon.jsx';
import { MoneyAmount } from './MoneyAmount.jsx';
import { TrustScore } from './TrustScore.jsx';

/** Matched Tasker: distance, skill fit, trust score, verification, indicative rate. */
export function TaskerCard({ name, avatar, verified, score, reviews, distanceKm, matchPct, rate, rateUnit = '/giờ', skills = [], action, onClick, style, ...rest }) {
  return (
    <Card interactive={!!onClick} onClick={onClick} padding="var(--sp-4)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', ...style }} {...rest}>
      <div style={{ display: 'flex', gap: 'var(--sp-3)' }}>
        <Avatar name={name} src={avatar} size={52} verified={verified} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)' }}>{name}</strong>
            {verified && <Badge tone="brand" icon="badge-check">Đã xác minh</Badge>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', flexWrap: 'wrap' }}>
            <TrustScore score={score} reviews={reviews} />
            {distanceKm != null && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
              <Icon name="map-pin" size={14} /><span className="tc-num">{distanceKm} km</span></span>}
          </div>
        </div>
        {rate != null && (
          <div style={{ textAlign: 'right' }}>
            <MoneyAmount value={rate} size="sm" label="Giá tham khảo" style={{ alignItems: 'flex-end' }} />
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{rateUnit}</span>
          </div>
        )}
      </div>
      {matchPct != null && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
          <div style={{ flex: 1, height: 8, borderRadius: 'var(--r-pill)', background: 'var(--paper-2)', overflow: 'hidden' }}>
            <div style={{ width: matchPct + '%', height: '100%', background: 'var(--brand)', transition: 'width var(--dur-slow) var(--ease-out)' }} />
          </div>
          <span className="tc-num" style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-bold)', color: 'var(--teal-700)' }}>{matchPct}% khớp kỹ năng</span>
        </div>
      )}
      {skills.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {skills.map(s => <Badge key={s} tone="neutral">{s}</Badge>)}
        </div>
      )}
      {action}
    </Card>
  );
}
