---
name: how-to-manage-skill
description: このリポジトリでスキルを追加・更新し、APM でユーザー環境に配布する手順。
---

- スキルは `agent-skills/<skill名>/SKILL.md` に置く。`install.sh` はルートのドットファイルやディレクトリをホーム直下へリンクするため、配布前の原本を `.agent/` や `.claude/` の直下に置かない。
- `agent-skills/apm.yml` に依存関係と配布先を書く。既定は `claude`、`agent-skills`、Antigravity (`antigravity`)。配布先を絞る場合は依存関係ごとに `targets` を指定する。
- `apm install -g` は相対ローカルパスに対応していない。自作スキルは `git: satackey/dotfiles` と `path: agent-skills/<skill名>` で参照し、公開済みの既定ブランチから取得する。外部のスキルは `vendor/github.com/<org>/<repo>/` の submodule で版を固定する。Claude には `claude/plugins/<user か org 名>/` の plugin で読ませ、`<user か org 名>:<スキル名>` で呼び出せるようにする。他のエージェントには `apm.yml` に `~/.apm/vendor/...` のパスと `targets: [agent-skills, antigravity]` を書いて配る(手順はリポジトリの `README.md`)。

1. 追加時やマニフェスト変更時は、配布元から取得できる状態にしてから `apm install -g` でユーザースコープに反映する。初回は先に `bash install.sh` を実行する。既存の自作スキルの内容を直した場合は、lock が古い commit を固定しているため、`apm update -g` で反映する。
2. `apm list` で表示対象の配置を確認する。APM 1.0.2 はロックファイルのシンボリックリンクを追わない。Antigravity の配置は `~/.gemini/config/skills/` で直接確認する。
3. `apm outdated -g` で更新候補を確認する。ロックもリンクしている場合は、既存のリンクを退避し、リンク先のロックを `~/.apm/apm.lock.yaml` に通常ファイルとしてコピーしてからインストールする。APM 1.0.2 はリンク経由でロックを書き換えない。更新したロックを共有する場合は `agent-skills/` に戻し、`bash install.sh` でリンクを張り直す。
4. ロック済みの構成の復元・照合には、対応するマニフェストとロックファイルをそろえて `apm install -g --frozen` を実行し、`Deployed files verified against apm.lock.yaml` を確認する。

## 外部のスキルを submodule で固定する理由

- 版を固定して、どのマシンでも同じ中身にする
  - submodule の commit が lock の代わりになる
  - marketplace からの導入では版が固定されない
  - どのエージェントも同じ commit を読む
- Claude には plugin として丸ごと読ませる
  - `<user か org 名>:<スキル名>` の呼び名で、同じ名前のスキルを区別できる
  - plugin の agent も使える
  - APM 1.0.2 は pstack の `plugin.json` を Agent Plugins 形式と判定し、`copilot` にしか配れない
- `install.sh` に plugin の名前を持たせない
  - `claude/plugins/*` をまとめてリンクする
