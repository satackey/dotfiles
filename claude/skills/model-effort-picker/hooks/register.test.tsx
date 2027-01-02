import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const SESSION = {
  plugin: 'model-effort-picker',
  component: 'SessionMode',
  requestId: 'mode',
  props: { modes: ['focus'] },
} as const

const BESIDE = {
  plugin: 'model-effort-picker',
  component: 'BesidePrompt',
  requestId: 'site:beside-prompt',
  props: {
    maxColumns: 0,
    floatRows: 14,
    floatColumns: 80,
    isWorking: false,
    view: {},
  },
} as const

// picker.tsx のマス目の座標(名前 12 桁、1 マス 6 桁)
const at = (row: number, column: number) =>
  ({ type: 'down', x: 12 + column * 6 + 2, y: row, button: 'left' }) as const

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

// managed settings で opus / low に固定しとる組織
const ORG = { model: 'claude-opus-9', effortLevel: 'low' }

// プラグインの下に座るエンジン役。turn.step に渡ってきた値を記録する
const engine = (
  on: On,
  file: string | null = CATALOG,
  answer?: string,
  policy: object = ORG,
) => {
  const requests: Request[] = []
  on('settings.read', () => ({ value: policy as never }))
  on('env.get', () => ({ value: '/home/test' }))
  on('session.id', () => ({ value: 's1' }))
  on('session.model', () => ({ value: 'claude-opus-9' }))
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

test('未選択の opus / low は sonnet / medium に入れ替える', async ($, on) => {
  mock.store(on)
  const requests = engine(on)

  await run($.turn.step(STEP))

  expect(requests).toEqual([{ model: 'claude-sonnet-9', effort: 'medium' }])
})

test('未選択の sonnet / medium は opus / low に入れ替える', async ($, on) => {
  mock.store(on)
  const requests = engine(on)

  await run(
    $.turn.step({ ...STEP, model: 'claude-sonnet-9', effort: 'medium' }),
  )

  expect(requests).toEqual([{ model: 'claude-opus-9', effort: 'low' }])
})

for (const [id, effort] of [
  ['claude-opus-9', 'high'],
  ['claude-sonnet-9', 'low'],
  ['claude-opus-8', 'low'],
] as const) {
  test(`既定の組やなければそのまま送る (${id} / ${effort})`, async ($, on) => {
    mock.store(on)
    const requests = engine(on)

    await run($.turn.step({ ...STEP, model: id, effort }))

    expect(requests).toEqual([{ model: id, effort }])
  })
}

for (const [name, policy, from, to] of [
  ['managed settings が無ければそのまま', {}, ['claude-opus-9', 'low'], ['claude-opus-9', 'low']],
  ['組織の既定に追従する', { model: 'claude-haiku-1', effortLevel: 'high' }, ['claude-haiku-1', 'high'], ['claude-sonnet-9', 'medium']],
  [
    'model ごとの effort を優先する',
    { model: 'opus', effortLevel: 'high', modelSettings: { 'claude-opus-9': { effortLevel: 'low' } } },
    ['claude-opus-9', 'low'],
    ['claude-sonnet-9', 'medium'],
  ],
  ['組織が model だけなら effort はそのまま', { model: 'opus' }, ['claude-sonnet-9', 'medium'], ['opus', 'medium']],
] as const) {
  test(name, async ($, on) => {
    mock.store(on)
    const requests = engine(on, CATALOG, undefined, policy)

    await run($.turn.step({ ...STEP, model: from[0], effort: from[1] }))

    expect(requests[0]?.effort).toBe(to[1])
    // 別名は一覧の ID に読み替わる
    expect(requests[0]?.model).toBe(to[0] === 'opus' ? 'claude-opus-9' : to[0])
  })
}

test(
  '自分の既定は config で変えられる',
  { options: { model: 'claude-haiku-1', effort: 'high' } },
  async ($, on) => {
    mock.store(on)
    const requests = engine(on)

    await run($.turn.step(STEP))

    expect(requests).toEqual([{ model: 'claude-haiku-1', effort: 'high' }])
  },
)

test('毎ターン入れ替えて、/model と /effort は打たへん', async ($, on) => {
  mock.store(on)
  const requests = engine(on)
  const commands: string[] = []
  on('command.run', (_, e) => {
    commands.push(e.command)

    return { text: 'ok' }
  })

  await run($.turn.step(STEP))
  await run($.turn.step({ ...STEP, turnId: 't2' }))

  expect(requests.map(r => r.effort)).toEqual(['medium', 'medium'])
  expect(commands).toEqual([])
})

test('他のセッションや旧版の保存値は引き継がへん', async ($, on) => {
  mock.store(on, {
    choice: { model: 'claude-opus-9', effort: 'max' },
    'choice:s0': { model: 'claude-opus-9', effort: 'max' },
  })
  const requests = engine(on)

  await run($.turn.step(STEP))

  expect(requests).toEqual([{ model: 'claude-sonnet-9', effort: 'medium' }])
})

test('同じセッションの保存値は再開しても使う', async ($, on) => {
  mock.store(on, { 'choice:s1': { model: 'claude-opus-9', effort: 'max' } })
  const requests = engine(on)

  await run($.turn.step(STEP))

  expect(requests).toEqual([{ model: 'claude-opus-9', effort: 'max' }])
})

test('subagent は差し替えない', async ($, on) => {
  mock.store(on, { 'choice:s1': { model: 'claude-sonnet-9', effort: 'max' } })
  const requests = engine(on)

  await run($.turn.step({ ...STEP, agentId: 'a1' }))

  expect(requests).toEqual([{ model: 'claude-opus-9', effort: 'low' }])
})

test('昔の別名の保存値は main の ID に読み替える', async ($, on) => {
  mock.store(on, { 'choice:s1': { model: 'opus', effort: 'xhigh' } })
  const requests = engine(on)

  await run($.turn.step(STEP))

  expect(requests).toEqual([{ model: 'claude-opus-9', effort: 'xhigh' }])
})

test('一覧から消えた ID は既定にする', async ($, on) => {
  mock.store(on, { 'choice:s1': { model: 'claude-old', effort: 'high' } })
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
  test(`チップで開いて、浮いたマス目から1クリックで選ぶ (${surface})`, async ($, on) => {
    mock.store(on)
    const requests = engine(on)
    const chip = await $.ui.mount({ ...SESSION, surface })
    const float = await $.ui.mount({ ...BESIDE, surface })

    // 閉じてる間はチップだけ
    expect(await chip.find({ type: 'Text', text: /focus/ })).toBeDefined()
    expect(
      await chip.find({ type: 'Button', text: /Sonnet 9 · 中/ }),
    ).toBeDefined()
    expect(await float.find({ type: 'Client' })).toBeUndefined()

    // 0 行目 = Opus 9、2 列目 = 高
    await chip.press({ key: 'chip' })
    expect(await float.find({ type: 'Client' })).toBeDefined()
    await float.pointer(at(0, 2))
    expect(await float.find({ type: 'Client' })).toBeUndefined()
    await run($.turn.step(STEP))
    expect(requests).toEqual([{ model: 'claude-opus-9', effort: 'high' }])
    expect(
      await chip.find({ type: 'Button', text: /Opus 9 · 高/ }),
    ).toBeDefined()

    // 他のモデル → effort 非対応の Haiku 1
    await chip.press({ key: 'chip' })
    await float.pointer({ type: 'down', x: 1, y: 2, button: 'left' })
    await float.pointer(at(0, 0))
    await run($.turn.step({ ...STEP, turnId: 't2' }))
    expect(requests[1]?.model).toBe('claude-haiku-1')

    // 既定に戻す(main 2 行 + 選択中の Haiku 1 で、下の行は 3 行目)
    await chip.press({ key: 'chip' })
    await float.pointer({ type: 'down', x: 13, y: 3, button: 'left' })
    await run($.turn.step({ ...STEP, turnId: 't3' }))
    expect(requests[2]).toEqual({ model: 'claude-sonnet-9', effort: 'medium' })
    await chip.unmount()
    await float.unmount()
  })

  test(`チップのクリックで開け閉めできる (${surface})`, async ($, on) => {
    mock.store(on)
    engine(on)
    const chip = await $.ui.mount({ ...SESSION, surface })
    const float = await $.ui.mount({ ...BESIDE, surface })

    await chip.press({ key: 'chip' })
    // マスの無いとこを押しても何も起きひん
    await float.pointer({ type: 'down', x: 2, y: 0, button: 'left' })
    expect(await float.find({ type: 'Client' })).toBeDefined()
    await chip.press({ key: 'chip' })
    expect(await float.find({ type: 'Client' })).toBeUndefined()
    await chip.unmount()
    await float.unmount()
  })
}

test('ターン途中の変更は次のターンから効く', async ($, on) => {
  mock.store(on)
  const requests = engine(on)
  const chip = await $.ui.mount({ ...SESSION, surface: 'desktop' })
  const float = await $.ui.mount({ ...BESIDE, surface: 'desktop' })

  await run($.turn.step(STEP))
  await chip.press({ key: 'chip' })
  await float.pointer(at(0, 4))
  await run($.turn.step({ ...STEP, index: 1 }))
  await run($.turn.step({ ...STEP, turnId: 't2' }))

  expect(requests.map(r => r.effort)).toEqual(['medium', 'medium', 'max'])
  await chip.unmount()
  await float.unmount()
})
