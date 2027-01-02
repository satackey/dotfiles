# dotfiles

```shell
% cd
% git clone --recursive https://github.com/satackey/dotfiles.git
% bash dotfiles/install.sh
```

共通スキルの配布は [エージェントスキルのセットアップ](agent-skills/README.md#セットアップ)を参照してください。

## Antigravity (`agy`) の返答の口調

原本は [gemini/config/GEMINI.md](gemini/config/GEMINI.md) です。`install.sh` が `~/.gemini/config/GEMINI.md` にリンクします。
内容の違うファイルがすでにある場合は、エラーで終了します。

## 外部の plugin とスキル

外部のものは `vendor/github.com/<org>/<repo>/` の submodule(commit で版を固定)に置き、`claude/plugins/<user か org 名>/` から参照します。
`install.sh` が `claude/plugins/*` を `~/.claude/skills/` にリンクし、Claude Code は `<plugin名>@skills-dir` として読み込みます。

### submodule で版を固定している理由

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

### 手順

- 追加: `git submodule add --depth 1 <URL> vendor/github.com/<org>/<repo>` のあと、`claude/plugins/<user か org 名>/` に `.claude-plugin/plugin.json` を作り、`skills/<スキル名>` を submodule 内へ相対 symlink する
- Claude 以外にも配る: `agent-skills/apm.yml` に `path: "~/.apm/vendor/github.com/<org>/<repo>/..."` と `targets: [agent-skills, antigravity]` を足して `apm install -g` を実行する。パスは `skills/` 配下を指す(plugin のディレクトリを指すと配布されない)。配置先の名前がぶつかるときは `alias` を付ける
- 更新: `git submodule update --remote vendor/github.com/<org>/<repo>` を実行して commit し、`apm install -g` を実行する
- 取り外し: 先に `apm uninstall -g '<apm.yml の path>'` を実行する(配置したスキルと `apm.yml` の記述が消える。`apm.yml` から行を消すだけでは配置したスキルが残る)。そのあと `claude/plugins/` と `vendor/` から消し、`~/.claude/skills/` のリンクを削除する

## Claude Code の skills

### model-effort-picker

`.claude-plugin/plugin.json` を持つ skill フォルダで、`model-effort-picker@skills-dir` という plugin(mod)として読み込まれます
([公式ドキュメント](https://code.claude.com/docs/en/skills#choose-where-skills-load))。`SKILL.md` は `npx skills` で導入できるようにするためのものです。

入力欄下のチップ(例: `Sonnet 5.6 · 中`)を押すと model × effort のマス目が入力欄の上に浮いて出て、1 クリックで選べます。
ターミナルではフルスクリーン表示のときだけマス目が出ます。
選んだ値は次のセッションにも引き継がれます。差し替えるのはメインスレッドのリクエストだけで、subagent と設定ファイルには触れません。
未選択のときは Sonnet の medium を送ります。

- `npx skills` で導入:

  ```bash
  npx skills add https://github.com/satackey/dotfiles/tree/master/claude/skills/model-effort-picker -g -a claude-code
  ```

- clone 済みの dotfiles から導入: `install.sh` では入りません。使いたいときだけ、dotfiles のフォルダで次を実行します

  ```bash
  mkdir -p ~/.claude/skills && ln -sfn "$PWD/claude/skills/model-effort-picker" ~/.claude/skills/model-effort-picker
  ```

- 取り外し: `rm ~/.claude/skills/model-effort-picker`
- テスト: `claude plugin test claude/skills/model-effort-picker`

モデル一覧は Claude Code の内部キャッシュ(`~/.claude/cache/model-catalog/`)から読みます。公開 API ではないため、
形式が変わって読めなくなった場合は `sonnet` / `opus` / `haiku` の 3 つだけになります。
