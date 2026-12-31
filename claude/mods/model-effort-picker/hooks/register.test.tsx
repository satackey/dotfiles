import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const SESSION = {
  plugin: 'model-effort-picker',
  component: 'SessionMode',
  requestId: 'mode',
  props: { modes: ['focus'] },
} as const

const BAND = {
  plugin: 'model-effort-picker',
  component: 'AbovePrompt',
  requestId: 'above',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 30,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 29 },
    view: {},
  },
} as const

const STEP = {
  turnId: 't1',
  index: 0,
  model: 'claude-opus-9',
  effort: 'low',
  messageCount: 1,
} as const

const ALL = ['low', 'medium', 'high', 'xhigh', 'max']
const model = (id: string, name: string, section: string, levels = ALL) => ({
  id,
  name,
  section,
  runtime: { effort_levels: levels },
})
const CATALOG = JSON.stringify({
  fetchedAt: 1,
  catalog: {
    config: {
      models: [
        model('claude-opus-9', 'Opus 9', 'main'),
        model('claude-sonnet-9', 'Sonnet 9', 'main'),
        model('claude-haiku-1', 'Haiku 1', 'overflow', []),
        { ...model('claude-old', 'Old', 'deprecated'), disabled: true },
      ],
    },
  },
})

type Request = { model: string; effort?: unknown }

// プラグインの下に座るエンジン役。turn.step に渡ってきた値を記録する
const engine = (on: On, file: string | null = CATALOG, answer?: string) => {
  const requests: Request[] = []
  on('env.get', () => ({ value: '/home/test' }))
  on('fs.list', () => {
    if (file === null) {
      throw new Error('ENOENT')
    }

    return { value: [{ name: 'x-ccd.json', kind: 'file' }] as never }
  })
  on('fs.read', () => ({ value: file ?? '' }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>focus</Text>
  })
  on('turn.step', async function* (_, e) {
    requests.push({ model: e.model, effort: e.effort })

    return {
      turnId: e.turnId,
      index: e.index,
      answer: 'ok',
      toolUses: [],
      stopReason: 'end_turn',
      usage: {
        input_tokens: 1,
        output_tokens: 1,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
        model: answer ?? e.model,
      },
    }
  })

  return requests
}

const run = async (stream: AsyncIterable<unknown>) => {
  for await (const _ of stream) {
    // 最後まで読み切る
  }
}

test('未選択なら main の sonnet / medium を送る', async ($, on) => {
  mock.store(on)
  const requests = engine(on)

  await run($.turn.step(STEP))

  expect(requests).toEqual([{ model: 'claude-sonnet-9', effort: 'medium' }])
})

test('subagent は差し替えない', async ($, on) => {
  mock.store(on, { choice: { model: 'claude-sonnet-9', effort: 'max' } })
  const requests = engine(on)

  await run($.turn.step({ ...STEP, agentId: 'a1' }))

  expect(requests).toEqual([{ model: 'claude-opus-9', effort: 'low' }])
})

test('昔の別名の保存値は main の ID に読み替える', async ($, on) => {
  mock.store(on, { choice: { model: 'opus', effort: 'xhigh' } })
  const requests = engine(on)

  await run($.turn.step(STEP))

  expect(requests).toEqual([{ model: 'claude-opus-9', effort: 'xhigh' }])
})

test('一覧から消えた ID は既定にする', async ($, on) => {
  mock.store(on, { choice: { model: 'claude-old', effort: 'high' } })
  const requests = engine(on)

  await run($.turn.step(STEP))

  expect(requests).toEqual([{ model: 'claude-sonnet-9', effort: 'medium' }])
})

for (const file of [null, 'こわれた JSON']) {
  test(`一覧が読めへんときは別名で送る (${file})`, async ($, on) => {
    mock.store(on)
    const requests = engine(on, file)

    await run($.turn.step(STEP))

    expect(requests).toEqual([{ model: 'sonnet', effort: 'medium' }])
  })
}

test('応答モデルがちゃうときはチップに ⚠ が付く', async ($, on) => {
  mock.store(on)
  engine(on, CATALOG, 'claude-opus-9')
  const chip = await $.ui.mount({ ...SESSION, surface: 'desktop' })

  await run($.turn.step(STEP))

  expect(await chip.find({ type: 'Button', text: /⚠ Opus 9/ })).toBeDefined()
  await chip.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`チップで開いて1クリックで選ぶと閉じる (${surface})`, async ($, on) => {
    mock.store(on)
    const requests = engine(on)
    const chip = await $.ui.mount({ ...SESSION, surface })
    const band = await $.ui.mount({ ...BAND, surface })

    // 閉じてる間はチップと元のラベルだけ
    expect(await chip.find({ type: 'Text', text: /focus/ })).toBeDefined()
    expect(
      await chip.find({ type: 'Button', text: /Sonnet 9 · medium/ }),
    ).toBeDefined()
    expect(await band.find({ type: 'Button' })).toBeUndefined()

    await chip.press({ key: 'chip' })
    expect(await band.find({ type: 'Text', text: /Haiku 1/ })).toBeUndefined()
    await band.press({ key: 'claude-opus-9:high' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()

    await run($.turn.step(STEP))
    expect(requests).toEqual([{ model: 'claude-opus-9', effort: 'high' }])
    expect(
      await chip.find({ type: 'Button', text: /Opus 9 · high/ }),
    ).toBeDefined()

    // overflow の effort 非対応モデル
    await chip.press({ key: 'chip' })
    await band.press({ key: 'more' })
    await band.press({ key: 'claude-haiku-1:none' })
    await run($.turn.step({ ...STEP, turnId: 't2' }))
    expect(requests[1]?.model).toBe('claude-haiku-1')

    await chip.press({ key: 'chip' })
    await band.press({ key: 'reset' })
    await run($.turn.step({ ...STEP, turnId: 't3' }))
    expect(requests[2]).toEqual({ model: 'claude-sonnet-9', effort: 'medium' })
    await chip.unmount()
    await band.unmount()
  })
}

test('ターン途中の変更は次のターンから効く', async ($, on) => {
  mock.store(on)
  const requests = engine(on)
  const chip = await $.ui.mount({ ...SESSION, surface: 'desktop' })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await run($.turn.step(STEP))
  await chip.press({ key: 'chip' })
  await band.press({ key: 'claude-opus-9:max' })
  await run($.turn.step({ ...STEP, index: 1 }))
  await run($.turn.step({ ...STEP, turnId: 't2' }))

  expect(requests.map(r => r.effort)).toEqual(['medium', 'medium', 'max'])
  await chip.unmount()
  await band.unmount()
})
