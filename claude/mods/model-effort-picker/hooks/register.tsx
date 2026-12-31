import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Catalog, Choice, Effort, ModelInfo, Sent } from '../types'

const EFFORTS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
// 純正の picker に合わせた日本語表記
const LABEL: Record<Effort, string> = {
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '超高',
  max: '最大',
}
const STORE_KEY = 'choice'

// モデル一覧が読めへんときの代役
const FALLBACK: Catalog = {
  isFallback: true,
  models: ['sonnet', 'opus', 'haiku'].map(id => ({
    id,
    name: id[0]!.toUpperCase() + id.slice(1),
    section: 'main',
    efforts: [...EFFORTS],
  })),
}

const picked = atom(
  { plugin: 'model-effort-picker', key: 'picked' } as const,
  null,
)
const sent = atom({ plugin: 'model-effort-picker', key: 'sent' } as const, null)
const catalog = atom(
  { plugin: 'model-effort-picker', key: 'catalog' } as const,
  null,
)
const isOpen = atom(
  { plugin: 'model-effort-picker', key: 'isOpen' } as const,
  false,
)
const isMore = atom(
  { plugin: 'model-effort-picker', key: 'isMore' } as const,
  false,
)

type RawModel = {
  id?: unknown
  name?: unknown
  section?: unknown
  disabled?: unknown
  runtime?: { effort_levels?: unknown }
}

const toModel = (raw: RawModel): ModelInfo | null => {
  const { id, name, section, disabled } = raw

  if (typeof id !== 'string' || typeof name !== 'string' || disabled) {
    return null
  }

  if (section !== 'main' && section !== 'overflow') {
    return null
  }

  const levels = raw.runtime?.effort_levels

  return {
    id,
    name,
    section,
    efforts: Array.isArray(levels)
      ? EFFORTS.filter(effort => levels.includes(effort))
      : [],
  }
}

// Claude Code が手元に持っとるモデル一覧(内部ファイル)を読む。
// 形が変わっとっても差し替えは止めたないので、失敗は全部 FALLBACK にする。
const loadCatalog = async (
  $: EngineInterface,
  surface?: string | null,
): Promise<Catalog> => {
  try {
    const dir = `${await $.env.get('HOME')}/.claude/cache/model-catalog`
    const names = (await $.fs.list(dir))
      .map(entry => entry.name)
      .filter(name => name.endsWith('.json'))
    const suffix = surface === 'desktop' ? '-ccd.json' : '-cc.json'
    const matched = names.filter(name => name.endsWith(suffix))
    let newest: { at: number; models: ModelInfo[] } | undefined

    for (const name of matched.length > 0 ? matched : names) {
      try {
        const data = JSON.parse(await $.fs.read(`${dir}/${name}`))
        const at = Number(data.fetchedAt) || 0
        const models = (data.catalog.config.models as RawModel[])
          .map(toModel)
          .filter(model => model !== null)

        if (models.length > 0 && (!newest || at > newest.at)) {
          newest = { at, models }
        }
      } catch {
        // 壊れたファイルは飛ばす
      }
    }

    return newest ? { models: newest.models, isFallback: false } : FALLBACK
  } catch {
    return FALLBACK
  }
}

const getCatalog = async ($: EngineInterface): Promise<Catalog> =>
  (await read($, catalog)) ?? (await loadCatalog($))

const mainOf = (list: Catalog, family: string): ModelInfo | undefined =>
  list.models.find(m => m.section === 'main' && m.id.includes(family))

const defaultChoice = (list: Catalog): Choice => ({
  model: mainOf(list, 'sonnet')?.id ?? 'sonnet',
  effort: 'medium',
})

// 保存値が壊れてたり、一覧から消えとったりしたら「未選択」扱いにする
const resolve = (value: unknown, list: Catalog): Choice | null => {
  const { model, effort = null } = (value ?? {}) as Partial<Choice>

  if (typeof model !== 'string') {
    return null
  }

  // 昔の版が保存した別名(sonnet など)は、同じ系統の main に読み替える
  const info =
    list.models.find(m => m.id === model) ??
    (/^(sonnet|opus|haiku)$/.test(model) ? mainOf(list, model) : undefined)

  if (!info) {
    // 代役の一覧しかないときは、保存済みの ID をそのまま信じる
    const isKnownId = list.isFallback && model.startsWith('claude-')

    return isKnownId && (effort === null || EFFORTS.includes(effort))
      ? { model, effort }
      : null
  }

  if (info.efforts.length === 0) {
    return { model: info.id, effort: null }
  }

  return effort !== null && info.efforts.includes(effort)
    ? { model: info.id, effort }
    : null
}

const current = async (
  $: EngineInterface,
  list: Catalog,
): Promise<Choice | null> => {
  const held = await read($, picked)

  return resolve(held ? held.choice : await $.store.get(STORE_KEY), list)
}

const pick = async ($: EngineInterface, choice: Choice | null) => {
  await update($, picked, () => ({ choice }))
  await update($, isOpen, () => false)
  await update($, isMore, () => false)

  if (choice) {
    await $.store.set(STORE_KEY, choice)
  } else {
    await $.store.delete(STORE_KEY)
  }
}

// チップの文言。送ったあとは実際に応答したモデルを出す
const chipLabel = (
  list: Catalog,
  active: Choice,
  last: Sent | null,
): string => {
  const nameOf = (id: string) => list.models.find(m => m.id === id)?.name ?? id
  const isSent = last?.model === active.model && last.effort === active.effort
  const answered = isSent ? last.answered : undefined
  const isOther = !!answered && !answered.includes(active.model)
  const name = nameOf(answered || active.model)
  const effort = active.effort ? ` · ${LABEL[active.effort]}` : ''

  return `${isOther ? '⚠ ' : ''}${name}${effort}`
}

export const register: Register = on => {
  // ターン途中のクリックで表示と実際の送信がズレへんように、ターンごとに値を固定する
  let turn: { turnId: string; choice: Choice } | undefined

  on('session.start', async ($, e, next) => {
    const list = await loadCatalog($, e.surface)
    await update($, catalog, () => list)
    // reload でも呼ばれるので、このセッションで選んだ値は上書きしない
    const stored = await $.store.get(STORE_KEY)
    await update($, picked, held => held ?? { choice: resolve(stored, list) })

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    // subagent は対象外
    if (e.agentId !== undefined) {
      return yield* next(e)
    }

    // 読み書きに失敗しても、組織デフォルト(opus / low)には落とさない
    let choice = turn?.turnId === e.turnId ? turn.choice : undefined
    try {
      if (!choice) {
        const list = await getCatalog($)
        choice = (await current($, list)) ?? defaultChoice(list)
      }
    } catch (error) {
      $.ui.log(`model-effort-picker: 選択値の読み込みに失敗: ${error}`)
    }

    const used = choice ?? defaultChoice(FALLBACK)
    turn = { turnId: e.turnId, choice: used }

    const record = async (answered?: string | null) => {
      try {
        await update($, sent, () => ({ ...used, answered }))
      } catch (error) {
        $.ui.log(`model-effort-picker: 送信記録の保存に失敗: ${error}`)
      }
    }

    await record()
    const result = yield* next(
      used.effort
        ? { ...e, model: used.model, effort: used.effort }
        : { ...e, model: used.model },
    )
    await record(result.usage?.model ?? null)

    return result
  })

  // ふだんは入力欄下の行に小さいチップだけ。乗せる(か押す)とマス目が浮く。
  // 浮かせる Box は流れの外なので、開閉しても周りは 1 行も動かへん。
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const list = await getCatalog($)
    const choice = await current($, list)
    const active = choice ?? defaultChoice(list)
    const open = await read($, isOpen)
    const more = await read($, isMore)
    const hasOverflow = list.models.some(m => m.section === 'overflow')
    const rows = list.models.filter(
      m => m.section === 'main' || more || m.id === active.model,
    )
    const { Box, Button, Text } = $.ui.resolve(e)

    const cell = (model: string, effort: Effort | null, label: string) => {
      const isActive = active.model === model && active.effort === effort

      return (
        <Button
          key={`${model}:${effort ?? 'none'}`}
          label={label}
          plain
          dimColor={!isActive}
          variant={isActive ? 'primary' : 'secondary'}
          onPress={() => pick($, { model, effort })}
        />
      )
    }

    return (
      <Box gap={1}>
        {await next(e)}
        <Box key="picker">
          <Button
            key="chip"
            plain
            label={chipLabel(list, active, await read($, sent))}
            onPress={async () => {
              const fresh = await loadCatalog($, e.surface)
              await update($, catalog, () => fresh)
              await update($, isOpen, v => !v)
            }}
          />
          <Box
            position="absolute"
            bottom={1}
            right={0}
            // hover で出せるのは隠れてる Box だけ。開いてる間に付けると描画ごと弾かれる
            {...(open
              ? {}
              : { display: 'none' as const, hover: { display: 'flex' as const } })}
            flexDirection="column"
            borderStyle="round"
            borderColor="promptBorder"
            backgroundColor="userMessageBackground"
            paddingX={1}
          >
            {rows.map(model => (
              <Box key={`row-${model.id}`} gap={1}>
                <Box width={12}>
                  <Text bold={model.id === active.model}>{model.name}</Text>
                </Box>
                {model.efforts.length === 0 ? (
                  <Box width={6}>
                    {cell(
                      model.id,
                      null,
                      active.model === model.id ? '●—' : '—',
                    )}
                  </Box>
                ) : (
                  EFFORTS.map(effort => (
                    <Box key={`slot-${model.id}-${effort}`} width={6}>
                      {model.efforts.includes(effort)
                        ? cell(
                            model.id,
                            effort,
                            active.model === model.id && active.effort === effort
                              ? `●${LABEL[effort]}`
                              : LABEL[effort],
                          )
                        : null}
                    </Box>
                  ))
                )}
              </Box>
            ))}
            <Box gap={2}>
              {hasOverflow ? (
                <Button
                  key="more"
                  plain
                  dimColor
                  label={more ? '他のモデルを隠す' : '他のモデル'}
                  onPress={() => update($, isMore, v => !v)}
                />
              ) : null}
              {choice ? (
                <Button
                  key="reset"
                  plain
                  dimColor
                  label="既定に戻す"
                  onPress={() => pick($, null)}
                />
              ) : null}
            </Box>
          </Box>
        </Box>
      </Box>
    )
  })
}
