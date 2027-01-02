# エージェントスキル

自作スキルの原本は `agent-skills/<skill名>/SKILL.md`、ユーザースコープの配布設定は [apm.yml](apm.yml) に置く。

| スキル | 内容 |
| --- | --- |
| `backlog-based-development` | PBI と SBI に分けて開発する手順 |
| `code-of-conduct` | 作業時の行動規範 |
| `root-agent-supervision` | root エージェントの委任と受け入れの手順 |
| `root-agent-supervision-t3code` | T3 Code での委任と監督の手順 |
| `how-to-manage-skill` | スキルを追加・更新・配布する手順 |
| `writing-skill` | スキルの書き方 |

`apm install -g` は相対ローカルパスに対応していない。自作スキルは `git: satackey/dotfiles` と `path: agent-skills/...` で既定ブランチ上の原本を参照する。外部スキルは submodule で版を固定し、`~/.apm/vendor/...` のパスで参照する([外部の plugin とスキル](../README.md#外部の-plugin-とスキル))。`~/.apm/vendor` は `install.sh` がリポジトリの `vendor/` に張るリンク。`apm install -g` は相対パスを扱えないため、clone の場所は `apm.yml` ではなくこのリンクが持つ。

外部スキルの配布先は `agent-skills` と `antigravity` だけにする。Claude は plugin として読むので、`<user か org 名>:<スキル名>` の呼び名と plugin の agent がそのまま使える。

## セットアップ

リポジトリのルートで `bash install.sh` を実行すると、配布設定が `~/.apm/apm.yml` にリンクされる。リポジトリに `apm.lock.yaml` があれば `~/.apm/apm.lock.yaml` にもリンクされる。その後、`apm install -g` で配布する。

対象の宛先に既存の通常ファイルがある場合は、APM のリンクを作成せずエラーで終了する。内容を必要に応じてリポジトリ側の対応ファイルに統合し、既存ファイルを退避してから再実行する。例えば `mv ~/.apm/apm.yml ~/.apm/apm.yml.bak` で退避できる。

| エージェント | 配置先 |
| --- | --- |
| Claude (`claude`) | `~/.claude/skills/` |
| Codex、DeepSeek Harness (`dsh`)、OpenCode (`agent-skills`) | `~/.agents/skills/` |
| Antigravity (`antigravity`) | `~/.gemini/config/skills/` |

個別の配布対象は [apm.yml](apm.yml) を参照。APM 1.0.2 では `agy` は CLI の `--target` だけで使える Antigravity の別名で、`apm.yml` には `antigravity` と書く。

### npx skills から切り替える場合

APM で配布する前に `npx skills list -g` で既存のユーザースコープの配置を確認する。重複するスキルは必要なローカル変更を退避してから、名前を指定して `npx skills remove -g <skill名>` で取り除く。例えば `npx skills remove -g code-of-conduct` を実行し、確認画面に表示された対象を確認する。

## 確認・更新・復元

- `apm list` で表示対象のスキル配置を確認する。APM 1.0.2 はロックファイルのシンボリックリンクを追わないため、一覧からロックとの一致は確認できない。Antigravity の配置は `~/.gemini/config/skills/` で直接確認する。
- 既定ブランチの自作スキルの変更を取り込むときは `apm update -g` を実行する。`apm install -g` は lock の commit のままになる。
- 外部スキルは submodule を更新したあと `apm install -g` で反映する。
- `apm outdated -g` で更新候補を確認する。ロックもリンクしている場合は、既存のリンクを退避し、リンク先のロックを `~/.apm/apm.lock.yaml` に通常ファイルとしてコピーしてからインストールする。APM 1.0.2 はリンク経由でロックを書き換えない。更新したロックを共有する場合は `agent-skills/` に戻し、`bash install.sh` でリンクを張り直す。
- ロック済みの構成の復元・照合には、対応するマニフェストとロックファイルをそろえて `apm install -g --frozen` を実行し、`Deployed files verified against apm.lock.yaml` を確認する。初回は `apm install -g` でロックファイルが生成される。
