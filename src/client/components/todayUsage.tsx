import {useEffect, useRef, useState, type ReactElement} from 'react'
import {createPortal} from 'react-dom'
import type {OverviewScope} from '../../shared/types'
import {displayCurrencyOf, formatCost, toCurrency} from '../cost'
import {useOverviewSummary} from '../overviewSource'
import {IconDatabase} from '../primitives'
import type {ClientCtx} from '../services'
import type {ViewKit} from '../viewkit'
import {HIDDEN_PANEL, useAnchoredPanel} from './anchoredPanel'
import {useEscapeClose} from './escapeClose'

const TODAY_SCOPE: OverviewScope = {range: 'today'}

const PANEL_ID = 'lc-today-usage-panel'

export function makeTodayUsagePill(kit: ViewKit, ctx: ClientCtx): () => ReactElement | null {
  const {t, fmt: formatTokens} = kit
  return function TodayUsagePill(): ReactElement | null {
    kit.useLocaleTick()
    const state = useOverviewSummary(TODAY_SCOPE, true)
    const summary = state.data?.summary ?? null
    const [open, setOpen] = useState(false)
    const triggerRef = useRef<HTMLButtonElement | null>(null)
    const panelRef = useRef<HTMLDivElement | null>(null)
    const close = (): void => {
      setOpen(false)
    }
    useEscapeClose(open, close)
    const spot = useAnchoredPanel(open, triggerRef, panelRef, close)
    const measured = spot !== null
    useEffect(() => {
      if (open && measured) panelRef.current?.focus()
    }, [open, measured])
    if (summary === null) return null
    const label = t('composer.todayUsage', {tokens: formatTokens(summary.tokens)})
    const currency = displayCurrencyOf(ctx.locale)
    const cost = summary.costUsd === null ? '—' : formatCost(toCurrency(summary.costUsd, currency), currency)
    const cacheHit = summary.cacheHit === null ? '—' : `${summary.cacheHit}%`
    return (
      <span className="lc-today" data-composer-stat="today-usage">
        <button
          ref={triggerRef}
          type="button"
          className="lc-today-trigger"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? PANEL_ID : undefined}
          aria-label={label}
          title={label}
          onClick={() => {
            setOpen(current => !current)
          }}
        >
          <IconDatabase size={14} />
          <span className="lc-today-label">{label}</span>
        </button>
        {open
          ? createPortal(
              <div ref={panelRef} id={PANEL_ID} tabIndex={-1} className="lc-today-panel" role="dialog" aria-label={t('composer.todayTitle')} style={spot ?? HIDDEN_PANEL}>
                <div className="lc-today-head">
                  <span className="lc-today-title">
                    <IconDatabase size={14} />
                    {t('composer.todayTitle')}
                  </span>
                  <span className="lc-today-total">{formatTokens(summary.tokens)}</span>
                </div>
                <div className="lc-today-rule" aria-hidden />
                <dl className="lc-today-rows">
                  <dt>{t('stats.cost')}</dt>
                  <dd>{cost}</dd>
                  <dt>{t('stats.cacheHit')}</dt>
                  <dd>{cacheHit}</dd>
                  <dt>{t('stats.turns')}</dt>
                  <dd>{formatTokens(summary.turns)}</dd>
                  <dt>{t('ov.kpi.allSessions')}</dt>
                  <dd>{String(summary.sessions)}</dd>
                </dl>
              </div>,
              document.body,
            )
          : null}
      </span>
    )
  }
}
