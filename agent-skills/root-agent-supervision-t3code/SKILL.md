---
name: root-agent-supervision-t3code
description: root-agent-supervision に加えて適用する、T3 Code(delegate_task / t3_thread_send / schedule_task などの T3 ツール)でsubagentを動かすときの追加ルール。T3 Code 上で委任・監督するときに使う。
---
先に root-agent-supervision を適用する。このskillは、T3 Code 固有の追加ルールだけを書く。

## 委任する(delegate_task)

child にタスクを任せる際は、次の方法が推奨される。特筆の理由がない限り、次の方法に従う。

- 完了条件を書いた `/goal` を使用する。goalのメッセージには完了条件だけを書き、状況の説明は含めない。状況は、goalを送信した直後に、別のメッセージをsteerで送って伝える。
- task依頼文に詳細を詰め込むのではなく、概要と詳細も含めて書かれた issue / ticket の link を渡す。
- childが必要に応じて追加の文脈を得られるように、親スレッドのIDと、依頼の前の関連区間の開始位置(`t3_thread_read` の `afterPosition` に渡す位置)を添える。

- 利用者の追加の指定がない限り、`delegate_task` の子subagentのmodelは、DeepSeekのflashの最新をreasoning effort highで優先し、次にCodexのsolの最新をreasoning effort lowで使う。「最新」は、`orchestrator_capabilities` が提示する名前から選び、版番号を決め打ちしない。
- 利用者の追加の指定がない限り、他のprojectの作業sessionを新規に作るとき、そのsessionのroot agentには、Antigravity (`agy`) のheliumの最新をeffort mediumで優先し、次にClaudeのSonnetの最新をeffort mediumで使う。

## 待つ

- `[completed]`・`[interrupted]`・`[failed]` の通知は、そのターンが止まったという意味で、仕事が終わったという意味ではない。(「Child task completed without an assistant result」を含む。)
  - 背景: 「続けて実行します」という報告のまま `[completed]` になったものを進捗と読み違え、長時間、何も動かない状態を見逃した。`[completed]` は、外部の状態を見なくても、通知だけでターンの終わりと分かる。
- 通知を受けたら、まず仕事が終わったかを報告から読む。終わっていなければ(未来形や途中経過の報告を含む)、その場で続きを送って詰める。goalがあれば、完了条件を添えて言い直す。
