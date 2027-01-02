---
name: how-to-manage-skill
description: このリポジトリでスキルを追加・更新し、APM でユーザー環境に配布する手順。
---

- スキルは `agent-skills/<skill名>/SKILL.md` に置く。`install.sh` はルートのドットファイルやディレクトリをホーム直下へリンクするため、配布前の原本を `.agent/` や `.claude/` の直下に置かない。
- `agent-skills/apm.yml` に依存関係と配布先を書く。既定は `claude`、`codex`、Antigravity (`antigravity`)。配布先を絞る場合は依存関係ごとに `targets` を指定する。
- `apm install -g` は相対ローカルパスに対応していない。自作スキルは `git: satackey/dotfiles` と `path: agent-skills/<skill名>` で参照し、公開済みの既定ブランチから取得する。外部スキルは配布元のコミット SHA を `ref` に指定する。

1. 追加時やマニフェスト変更時は、配布元から取得できる状態にしてから `apm install -g` でユーザースコープに反映する。初回は先に `bash install.sh` を実行する。
2. `apm list` で配置と管理状態を確認する。`apm outdated -g` で更新候補を確認し、`apm update -g` で取り込む。外部スキルの固定先を変えるときは、先に `ref` を更新する。
3. ロック済みの構成を復元するときは、対応するマニフェストと `apm.lock.yaml` をそろえて `apm install -g --frozen` を実行する。
