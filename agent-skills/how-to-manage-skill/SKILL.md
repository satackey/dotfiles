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

## 外部のスキルを submodule で固定している理由

2027-01-02 の決定です([PR #8](https://github.com/satackey/dotfiles/pull/8))。

- marketplace からの導入をやめた
  - `install.sh` に plugin の名前が増えていくのは、設計として避けたい
  - 版が固定されず、`install.sh` を流し直しても更新されない
- 当時の APM(1.0.2)では、本家の pstack を plugin のまま入れられなかった
  - `plugin.json` が Agent Plugins 形式と判定され、`copilot` 向けにしか配れない
  - 移植版なら APM で入るものもあったが、第三者の独自の変更と hook が含まれる
- submodule と symlink なら、両方の問題を避けられた
  - 本家の中身がそのまま plugin として読み込まれ、agent も使える
  - submodule の commit が lock の代わりになる
  - `install.sh` は `claude/plugins/*` をまとめてリンクするだけで、plugin の名前を持たない
- `unslop` と `unslop-anything` も APM から submodule に移した
  - 呼び名を `<user か org 名>:<スキル名>` にそろえ、同じ名前の衝突を避けるため
  - 版の固定だけなら APM の `ref` でもできていた
- その後に分かったこと
  - plugin のディレクトリではなく `skills/` を指せば、pstack のスキルも APM で配れる。Claude 以外にはこの方法で配っている
  - この方法では agent と `pstack:` などの接頭辞が失われるので、Claude は plugin のままにしている
