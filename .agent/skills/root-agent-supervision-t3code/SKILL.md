---
name: root-agent-supervision-t3code
description: root-agent-supervision に加えて適用する、T3 Code(delegate_task / t3_thread_send / schedule_task などの T3 ツール)でsubagentを動かすときの追加ルール。T3 Code 上で委任・監督するときに使う。
---
先に root-agent-supervision を適用する。このskillは、T3 Code 固有の追加ルールだけを書く。

## 委任する(delegate_task)

- 委任先には、`/goal <完了条件>` をtaskの冒頭に付けて渡すのを既定にする。goalは、完了条件だけを簡潔に書く(上限は4000文字。超えると適用されずに失敗する)。完了条件は、外部で確認できる形で書く(結果の記録、一時設定の復元、読み返しの確認まで含める)。
  - 背景: goalの無い委任先は、「続けて実行します」と宣言しただけでターンを終えることがある。goalは、完了条件を満たすまで動き続けさせる。
- 詳細は、task本文に全部書かず、PR・issue・docsなど、読み手のために書かれた永続的な場所を指して渡す。加えて、必要に応じて親スレッドを読んでよいことを明示し、親スレッドのIDと、依頼の前の関連する区間の開始位置(`t3_thread_read` の `afterPosition` に渡す位置)を添える。委任先は、全文を読むことは避け、足りなければ全文を読むか、親に質問する。
  - 背景: 詳細を全部書いた依頼では、委任先が依頼にない作業を足すことが増えたように見えた。親スレッドは長く、古い決定や撤回した話も混ざるため、読む範囲を指すようにする。
- 利用者の追加の指定がない限り、子subagentのmodelは、Codexのlunaの最新を、reasoning effort maxで使う。「最新」は、`orchestrator_capabilities` が提示する名前から選び、版番号を決め打ちしない。
- 他のprojectの作業sessionを新規に作るとき、そのsessionのroot agentには、ClaudeのSonnetの最新を、effort mediumで使う。

## 待つ

- `[completed]`・`[interrupted]`・`[failed]` の通知は、そのターンが止まったという意味で、仕事が終わったという意味ではない。(「Child task completed without an assistant result」を含む。)
  - 背景: 「続けて実行します」という報告のまま `[completed]` になったものを進捗と読み違え、長時間、何も動かない状態を見逃した。`[completed]` は、外部の状態を見なくても、通知だけでターンの終わりと分かる。
- 通知を受けたら、まず仕事が終わったかを報告から読む。終わっていなければ(未来形や途中経過の報告を含む)、その場で続きを送って詰める。goalがあれば、完了条件を添えて言い直す。
