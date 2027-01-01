# dotfiles

```shell
% cd
% git clone --recursive https://github.com/satackey/dotfiles.git
% ln -fs dotfiles/.(*~git~gitmodules~gitignore) .
```

## Claude Code の skills

### model-effort-picker

`.claude-plugin/plugin.json` を持つ skill フォルダで、`model-effort-picker@skills-dir` という plugin(mod)として読み込まれます
([公式ドキュメント](https://code.claude.com/docs/en/skills#choose-where-skills-load))。`SKILL.md` は `npx skills` で導入できるようにするためのものです。

入力欄下のチップ(例: `Sonnet 5.6 · 中`)を押すと model × effort のマス目が入力欄の上に浮いて出て、1 クリックで選べます。
ターミナルではフルスクリーン表示のときだけマス目が出ます。
選んだ値はそのセッション内だけで有効です(新しいセッションには引き継ぎません)。差し替えるのはメインスレッドのリクエストだけで、subagent と設定ファイルには触れません。

チップで何も選んでいない間は、組織の既定と自分の既定を入れ替えて送ります。

| 純正 picker の値 | 実際に送る値 |
| --- | --- |
| Opus / low(組織の既定) | Sonnet / medium |
| Sonnet / medium | Opus / low |
| それ以外 | そのまま |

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
