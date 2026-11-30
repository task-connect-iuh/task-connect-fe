import React from 'react';
import { Card } from '../core/Card.jsx';
import { Badge } from '../core/Badge.jsx';
import { Icon } from '../core/Icon.jsx';
import { Avatar } from '../core/Avatar.jsx';
import { MoneyAmount } from './MoneyAmount.jsx';
import { StatusPill } from './StatusPill.jsx';
import { TrustScore } from './TrustScore.jsx';

const MONEY_STEPS = [3, 4, 5];

/** One job inside a list of many. Compact enough to scan 6 in a screen, complete enough to act on. */
export function JobListRow({
  title, category, code, place, when, amount, amountLabel, status, stage = 0, stageLabel,
  counterpart, counterpartRole = 'Tasker', needsAction, actions, onClick, style, ...rest
}) {
  const money = MONEY_STEPS.includes(stage);
  const fill = needsAction ? 'var(--money)' : 'var(--brand)';
  return (
    <Card {...rest} tone={needsAction ? 'money' : undefined} interactive={!!onClick} onClick={onClick}
      padding="var(--sp-4) var(--sp-5)" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', ...style }}>
      <div style={{ display: 'flex', gap: 'var(--sp-4)', alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
            {category && <Badge tone="brand">{category}</Badge>}
            {code && <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{code}</span>}
          </div>
          <strong style={{ display: 'block', marginTop: 6, fontSize: 'var(--fs-body-lg)', color: 'var(--text-title)', lineHeight: 1.35 }}>{title}</strong>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-4)', marginTop: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            {place && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="map-pin" size={15} />{place}</span>}
            {when && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="clock" size={15} />{when}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flex: '0 0 auto' }}>
          {amount != null && <MoneyAmount value={amount} size="md" tone={money ? 'money' : undefined} label={amountLabel} style={{ alignItems: 'flex-end' }} />}
          {status && <StatusPill status={status} size="sm" />}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-4)' }}>
        <div style={{ display: 'flex', gap: 3, flex: 1, minWidth: 120 }} aria-hidden="true">
          {Array.from({ length: 7 }).map((_, i) => (
            <span key={i} style={{
              flex: 1, height: 6, borderRadius: 'var(--r-pill)',
              background: i < stage ? 'var(--teal-400)' : i === stage ? fill : 'var(--paper-2)'
            }} />
          ))}
        </div>
        {stageLabel && <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 'var(--fw-bold)', whiteSpace: 'nowrap', color: needsAction ? 'var(--amber-700)' : 'var(--teal-700)' }}>
          <span className="tc-num">{stage + 1}/7</span> · {stageLabel}
        </span>}
      </div>

      {(counterpart || actions) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', paddingTop: 'var(--sp-3)', borderTop: 'var(--bw-hair) solid var(--border-subtle)' }}>
          {counterpart ? (
            <>
              <Avatar name={counterpart.name} size={34} verified={counterpart.verified} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 'var(--fw-semibold)' }}>{counterpart.name}</div>
                <TrustScore score={counterpart.score} reviews={counterpart.reviews} />
              </div>
            </>
          ) : (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
              <Icon name="radar" size={16} />Chưa chọn {counterpartRole}
            </div>
          )}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 'var(--sp-2)' }}>{actions}</div>
        </div>
      )}
    </Card>
  );
}
