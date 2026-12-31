export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

/** effort が null なのは、effort に対応してへんモデルを選んだとき */
export type Choice = { model: string; effort: Effort | null }

export type ModelInfo = {
  id: string
  name: string
  /** main は常に表示、overflow は「他」を押したら表示 */
  section: 'main' | 'overflow'
  efforts: Effort[]
}

/** isFallback はモデル一覧が読めんと別名だけで代用してる状態 */
export type Catalog = { models: ModelInfo[]; isFallback: boolean }

/** 直近にメインスレッドで送ったリクエストの記録 */
export type Sent = Choice & {
  /** 応答を返したモデルの ID。undefined は応答待ち、null は応答なし */
  answered?: string | null
}

declare module 'claude-code' {
  interface PluginState {
    'model-effort-picker': {
      /** null は未読み込み。choice が null なら未選択 */
      picked: { choice: Choice | null } | null
      sent: Sent | null
      catalog: Catalog | null
      isOpen: boolean
      isMore: boolean
    }
  }
}
