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

## Claude Code の plugins

### pstack(poteto-mode)

[cursor/plugins の pstack](https://github.com/cursor/plugins/tree/main/pstack) を、`install.sh` が `pstack@cursor-plugins` として入れます
(`claude` コマンドがある場合のみ)。使うときは `/pstack:poteto-mode` です。

- 更新: `claude plugin update pstack@cursor-plugins`
- 取り外し: `claude plugin uninstall pstack@cursor-plugins`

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
