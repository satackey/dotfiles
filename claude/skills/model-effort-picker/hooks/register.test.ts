import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, mock, test } from 'claude-code/testing'

const OPUS_LOW = { model: 'claude-opus-9', effort: 'low' } as const
const SONNET_MEDIUM = { model: 'claude-sonnet-9', effort: 'medium' } as const
const SENT_SONNET = { model: 'sonnet', effort: 'medium' }
const SENT_OPUS = { model: 'claude-opus-9', effort: 'low' }

// 管理者コンソールの既定が opus / low の組織
const ORG: unknown = {
  oauthAccount: { organizationUuid: 'o1' },
  orgModelDefaultCache: {
    name: 'claude-opus-9',
    default_effort_level: 'low',
    orgUuid: 'o1',
  },
}
type Setup = { surfaces?: string[]; config?: unknown; policy?: object }

// プラグインの下に座るエンジン役。送られた値と、打たれたコマンドを記録する
const engine = (
  on: On,
  { surfaces = ['desktop'], config = ORG, policy = {} }: Setup = {},
) => {
  const sent: unknown[] = []
  const commands: string[] = []
  on('env.get', (_, e) => ({
    value: e.name === 'HOME' ? '/home/test' : undefined,
  }))
  on('fs.read', (_, e) => {
    if (e.path !== '/home/test/.claude.json') {
      throw new Error(`ENOENT: ${e.path}`)
    }

    return { value: JSON.stringify(config) }
  })
  on('settings.read', () => ({ value: policy as never }))
  on('session.id', () => ({ value: 's1' }))
  on('session.surfaces', () => ({ value: surfaces as never }))
  on('command.run', (_, e) => {
    commands.push(`/${e.command} ${e.args}`)

    return { text: 'ok' }
  })
  on('turn.complete', () => ({ text: 'ok' }))
  on('turn.step', async function* (_, e) {
    sent.push({ model: e.model, effort: e.effort })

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
        model: e.model,
      },
    }
  })

  return { sent, commands }
}

declare const setTimeout: (fn: (value?: unknown) => void, ms: number) => void

const step = async (
  $: Engine,
  value: { model: string; effort: 'low' | 'medium' | 'high' },
  agentId?: string,
) => {
  const stream = $.turn.step({
    turnId: 't',
    index: 0,
    messageCount: 1,
    ...value,
    ...(agentId && { agentId }),
  })
  for await (const _ of stream) {
    // 最後まで読み切る
  }
}

const complete = async ($: Engine) => {
  await $.turn.complete({
    turnId: 't',
    reason: 'answer',
    answer: 'ok',
    durationMs: 1,
  } as never)
  // await されへん同期が終わるのを待つ
  await new Promise(resolve => setTimeout(resolve, 50))
}

for (const [name, from, to, commands] of [
  ['opus / low', OPUS_LOW, SENT_SONNET, ['/model sonnet', '/effort medium']],
  ['sonnet / medium', SONNET_MEDIUM, SENT_OPUS, ['/model claude-opus-9', '/effort low']],
] as const) {
  test(`最初のターンは入れ替えて、picker を合わせる (${name})`, async ($, on) => {
    mock.store(on)
    const log = engine(on)

    await step($, from)
    await step($, from)
    await complete($)

    expect(log.sent).toEqual([to, to])
    expect(log.commands).toEqual([...commands])
  })
}

test('合わせたあとは picker の値をそのまま送る', async ($, on) => {
  mock.store(on)
  const log = engine(on)

  await step($, OPUS_LOW)
  await complete($)
  await step($, SONNET_MEDIUM)
  await step($, OPUS_LOW)
  await complete($)

  expect(log.sent).toEqual([SENT_SONNET, SONNET_MEDIUM, OPUS_LOW])
  expect(log.commands.length).toBe(2)
})

test('既定の組やなければ最初から入れ替えへん', async ($, on) => {
  mock.store(on)
  const log = engine(on)
  const high = { model: 'claude-opus-9', effort: 'high' } as const

  await step($, high)
  await complete($)
  await step($, OPUS_LOW)

  expect(log.sent).toEqual([high, OPUS_LOW])
  expect(log.commands).toEqual([])
})

test('最初のターン中に picker を変えたら、そっちに従う', async ($, on) => {
  mock.store(on)
  const log = engine(on)
  const haiku = { model: 'claude-haiku-9', effort: 'low' } as const

  await step($, OPUS_LOW)
  await step($, haiku)
  await complete($)

  expect(log.sent).toEqual([SENT_SONNET, haiku])
  expect(log.commands).toEqual([])
})

test('合わせ済みのセッションを再開しても入れ替えへん', async ($, on) => {
  mock.store(on, { 'settled:s1': true })
  const log = engine(on)

  await step($, OPUS_LOW)
  await complete($)

  expect(log.sent).toEqual([OPUS_LOW])
  expect(log.commands).toEqual([])
})

test('subagent は入れ替えへん', async ($, on) => {
  mock.store(on)
  const log = engine(on)

  await step($, OPUS_LOW, 'a1')

  expect(log.sent).toEqual([OPUS_LOW])
})

test('画面が無いときは入れ替えだけ続ける', async ($, on) => {
  mock.store(on)
  const log = engine(on, { surfaces: [] })

  await step($, OPUS_LOW)
  await complete($)
  await step($, OPUS_LOW)

  expect(log.sent).toEqual([SENT_SONNET, SENT_SONNET])
  expect(log.commands).toEqual([])
})

for (const [name, config] of [
  ['設定なし', {}],
  ['null', { orgModelDefaultCache: null }],
  [
    '別の組織の値',
    {
      oauthAccount: { organizationUuid: 'o2' },
      orgModelDefaultCache: { name: 'claude-opus-9', orgUuid: 'o1' },
    },
  ],
] as const) {
  test(`組織の既定が無ければ何もせえへん (${name})`, async ($, on) => {
    mock.store(on)
    const log = engine(on, { config })

    await step($, OPUS_LOW)
    await complete($)
    await step($, SONNET_MEDIUM)

    expect(log.sent).toEqual([OPUS_LOW, SONNET_MEDIUM])
    expect(log.commands).toEqual([])
  })
}

test('組織の既定が変わったら追従する', async ($, on) => {
  mock.store(on)
  const log = engine(on, {
    config: {
      orgModelDefaultCache: {
        name: 'claude-haiku-9',
        default_effort_level: 'high',
      },
    },
  })

  await step($, { model: 'claude-haiku-9', effort: 'high' })

  expect(log.sent).toEqual([SENT_SONNET])
})

test('managed settings の model を優先する', async ($, on) => {
  mock.store(on)
  const log = engine(on, {
    policy: {
      model: 'opus',
      effortLevel: 'high',
      modelSettings: { 'claude-opus-9': { effortLevel: 'medium' } },
    },
  })

  await step($, { model: 'claude-opus-9', effort: 'medium' })

  expect(log.sent).toEqual([SENT_SONNET])
})

test('組織が model だけ決めとるときは effort を問わへん', async ($, on) => {
  mock.store(on)
  const log = engine(on, { policy: { model: 'opus' } })

  await step($, SONNET_MEDIUM)
  await complete($)

  expect(log.sent).toEqual([{ model: 'opus', effort: 'medium' }])
  expect(log.commands).toEqual(['/model opus'])
})

test(
  '自分の既定は config で変えられる',
  { options: { model: 'claude-haiku-9', effort: 'high' } },
  async ($, on) => {
    mock.store(on)
    const log = engine(on)

    await step($, OPUS_LOW)
    await complete($)

    expect(log.sent).toEqual([{ model: 'claude-haiku-9', effort: 'high' }])
    expect(log.commands).toEqual(['/model claude-haiku-9', '/effort high'])
  },
)
