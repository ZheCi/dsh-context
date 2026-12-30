// @vitest-environment jsdom
import assert from 'node:assert/strict'
import {act, createElement as h} from 'react'
import {afterEach, describe, test, vi} from 'vitest'
import {makeTodayUsagePill} from '../../../src/client/components/todayUsage'
import {jsonReply, stubFetch} from '../helpers/fetch'
import {TestClientCtx, asClientCtx} from '../helpers/harness'
import {assertElementCount, assertElementMissing, assertElementText, assertElementTexts, click, flush, keydown, makeKit, mount, query, settle, text, type Mounted} from '../helpers/kit'
import {summaryRaw, summaryValue} from '../helpers/overviewWire'

function triggerOf(m: Mounted): HTMLButtonElement {
  return query<HTMLButtonElement>(m.container, '.lc-today-trigger')
}

function panelOf(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>('.lc-today-panel')
}

async function open(options: {locale?: string; value?: unknown; fail?: boolean} = {}): Promise<{m: Mounted}> {
  if (options.fail === true) stubFetch(() => jsonReply({ok: false}, 500))
  else stubFetch(() => jsonReply({ok: true, value: options.value ?? summaryValue()}))
  const locale = options.locale ?? 'en'
  const ctx = new TestClientCtx({locale})
  const Pill = makeTodayUsagePill(makeKit(locale), asClientCtx(ctx))
  const m = await mount(h(Pill))
  await flush()
  await settle(10)
  return {m}
}

async function openPanel(m: Mounted): Promise<HTMLElement> {
  await click(triggerOf(m))
  const shown = panelOf()
  assert.ok(shown !== null, 'the dialog is portaled to the body')
  return shown
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('TodayUsagePill', () => {
  test('renders nothing until the overview summary arrives, then shows today tokens', async () => {
    let release!: () => void
    const gate = new Promise<void>(resolve => {
      release = resolve
    })
    vi.stubGlobal('fetch', async () => {
      await gate
      return jsonReply({ok: true, value: summaryValue()})
    })
    const ctx = new TestClientCtx({locale: 'en'})
    const Pill = makeTodayUsagePill(makeKit('en'), asClientCtx(ctx))
    const m = await mount(h(Pill))
    assert.equal(text(m.container), '')
    await act(async () => {
      release()
    })
    await flush()
    await settle(10)
    assertElementText(m.container, '.lc-today-label', 'Today 1.8k tok')
    assertElementCount(m.container, '[data-composer-stat="today-usage"]', 1)
    await m.unmount()
  })

  test('a failed overview read leaves no pill', async () => {
    const {m} = await open({fail: true})
    assert.equal(text(m.container), '')
    await m.unmount()
  })

  test('opens a dialog with cost, cache hit, turns and sessions, and closes by trigger, Escape, outside press, scroll and resize', async () => {
    const {m} = await open()
    const trigger = triggerOf(m)
    assert.equal(trigger.tagName, 'BUTTON')
    assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog')
    assert.equal(trigger.getAttribute('aria-expanded'), 'false')
    assert.equal(trigger.getAttribute('aria-controls'), null)
    assertElementText(m.container, '.lc-today-label', 'Today 1.8k tok')
    assertElementMissing(document.body, '.lc-today-panel')

    const shown = await openPanel(m)
    assert.equal(trigger.getAttribute('aria-expanded'), 'true')
    assert.equal(trigger.getAttribute('aria-controls'), 'lc-today-usage-panel')
    assertElementText(shown, '.lc-today-title', "Today's token usage")
    assertElementText(shown, '.lc-today-total', '1.8k')
    assertElementTexts(shown, '.lc-today-rows dt', ['Est. Cost', 'Cache Hit', 'Turns', 'Sessions'])
    assertElementTexts(shown, '.lc-today-rows dd', ['$0.50', '33.33%', '5', '2'])
    assert.equal(document.activeElement, shown)

    await click(trigger)
    assert.equal(panelOf(), null)
    assert.equal(trigger.getAttribute('aria-expanded'), 'false')

    await openPanel(m)
    await keydown('Escape', document.body)
    assert.equal(panelOf(), null)

    await openPanel(m)
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent('pointerdown', {bubbles: true}))
    })
    assert.equal(panelOf(), null)

    await openPanel(m)
    await act(async () => {
      window.dispatchEvent(new Event('scroll'))
    })
    assert.equal(panelOf(), null)

    await openPanel(m)
    await act(async () => {
      window.dispatchEvent(new Event('resize'))
    })
    assert.equal(panelOf(), null)
    await m.unmount()
  })

  test('zero usage and unavailable cost or cache hit stay visible with dashes', async () => {
    const value = summaryValue({summary: summaryRaw({sessions: 0, tokens: 0, turns: 0, costUsd: null, cacheHit: null})})
    const {m} = await open({value})
    assertElementText(m.container, '.lc-today-label', 'Today 0 tok')
    const shown = await openPanel(m)
    assertElementText(shown, '.lc-today-total', '0')
    assertElementTexts(shown, '.lc-today-rows dd', ['—', '—', '0', '0'])
    await m.unmount()
  })

  test('uses the Chinese label and yuan estimate for the zh locale', async () => {
    const {m} = await open({locale: 'zh'})
    assertElementText(m.container, '.lc-today-label', '今天 1.8k tok')
    const shown = await openPanel(m)
    assertElementText(shown, '.lc-today-title', '今日 Token 用量')
    assertElementTexts(shown, '.lc-today-rows dt', ['预估费用', '缓存命中', '轮次', '全部会话'])
    assertElementTexts(shown, '.lc-today-rows dd', ['¥3.33', '33.33%', '5', '2'])
    await m.unmount()
  })
})
