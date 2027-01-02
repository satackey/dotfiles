# エージェントスキル

自作スキルの原本は `agent-skills/<skill名>/SKILL.md`、ユーザースコープの配布設定は [apm.yml](apm.yml) に置く。

| スキル | 内容 |
| --- | --- |
| `backlog-based-development` | PBI と SBI に分けて開発する手順 |
| `code-of-conduct` | 作業時の行動規範 |
| `root-agent-supervision` | root エージェントの委任と受け入れの手順 |
| `root-agent-supervision-t3code` | T3 Code での委任と監督の手順 |
| `how-to-manage-skill` | スキルを追加・更新・配布する手順 |

`apm install -g` は相対ローカルパスに対応していない。自作スキルは `git: satackey/dotfiles` と `path: agent-skills/...` で既定ブランチ上の原本を参照する。外部スキルはコミット SHA を `ref` に指定する。

## セットアップ

リポジトリのルートで `bash install.sh` を実行すると、配布設定が `~/.apm/apm.yml` にリンクされる。リポジトリに `apm.lock.yaml` があれば `~/.apm/apm.lock.yaml` にもリンクされる。その後、`apm install -g` で配布する。

対象の宛先に既存の通常ファイルがある場合は、APM のリンクを作成せずエラーで終了する。内容を必要に応じてリポジトリ側の対応ファイルに統合し、既存ファイルを退避してから再実行する。例えば `mv ~/.apm/apm.yml ~/.apm/apm.yml.bak` で退避できる。

| エージェント | 配置先 | スキル数 |
| --- | --- | --- |
| Claude (`claude`) | `~/.claude/skills/` | 7 |
| Codex (`codex`) | `~/.agents/skills/` | 4 |
| Antigravity (`antigravity`) | `~/.gemini/config/skills/` | 4 |

`root-agent-supervision-t3code`、`unslop`、`unslop-anything` の配布先は Claude。残りの 4 スキルは 3 つの配布先すべてに入る。APM 1.0.2 ではマニフェストの `targets` に `antigravity` を書く。`agy` は CLI の `--target` で使える別名。

### npx skills から切り替える場合

APM で配布する前に `npx skills list -g` で既存のユーザースコープの配置を確認する。重複するスキルは必要なローカル変更を退避してから、名前を指定して `npx skills remove -g <skill名>` で取り除く。例えば `npx skills remove -g code-of-conduct` を実行し、確認画面に表示された対象を確認する。

## 確認・更新・復元

- `apm list` で表示対象のスキル配置を確認する。APM 1.0.2 はロックファイルのシンボリックリンクを追わないため、一覧からロックとの一致は確認できない。Antigravity の配置は `~/.gemini/config/skills/` で直接確認する。
- `apm outdated -g` で更新候補を確認する。外部スキルを更新するときは、リポジトリの `agent-skills/apm.yml` で対象の `ref` を新しいコミット SHA に変更し、`apm install -g` で反映する。リンク構成では `apm update -g` がマニフェストの固定 SHA を書き換えようとすると失敗する。ロックもリンクしている場合は、既存のリンクを退避し、リンク先のロックを `~/.apm/apm.lock.yaml` に通常ファイルとしてコピーしてからインストールする。APM 1.0.2 はリンク経由でロックを書き換えない。更新したロックを共有する場合は `agent-skills/` に戻し、`bash install.sh` でリンクを張り直す。
- ロック済みの構成の復元・照合には、対応するマニフェストとロックファイルをそろえて `apm install -g --frozen` を実行し、`Deployed files verified against apm.lock.yaml` を確認する。初回は `apm install -g` でロックファイルが生成される。
