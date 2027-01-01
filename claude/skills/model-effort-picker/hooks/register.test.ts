import type { EngineInterface, On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const OPUS_LOW = { model: 'claude-opus-9', effort: 'low' } as const
const SONNET_MEDIUM = { model: 'claude-sonnet-9', effort: 'medium' } as const
const SENT_SONNET = { model: 'sonnet', effort: 'medium' }
const SENT_OPUS = { model: 'opus', effort: 'low' }

// プラグインの下に座るエンジン役。送られた値と、打たれたコマンドを記録する
const engine = (on: On, surfaces: string[] = ['desktop']) => {
  const sent: unknown[] = []
  const commands: string[] = []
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
  $: EngineInterface,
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

const complete = async ($: EngineInterface) => {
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
  ['sonnet / medium', SONNET_MEDIUM, SENT_OPUS, ['/model opus', '/effort low']],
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
  const log = engine(on, [])

  await step($, OPUS_LOW)
  await complete($)
  await step($, OPUS_LOW)

  expect(log.sent).toEqual([SENT_SONNET, SENT_SONNET])
  expect(log.commands).toEqual([])
})
