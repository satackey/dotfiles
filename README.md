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

組織の既定 model が固定されていても、新しいセッションを自分の既定(初期値は Sonnet / medium)で始めるための mod です。

1. 最初のターンだけ、開始画面の picker の値を次のように入れ替えて送ります

   | 開始画面の picker | 実際に送る値 |
   | --- | --- |
   | 組織の既定 | 自分の既定 |
   | 自分の既定 | 組織の既定 |
   | それ以外 | そのまま |

2. 返答が終わると、`/model` と `/effort` で picker を実際に送った値に合わせます
3. それ以降は入れ替えず、picker で選んだ値をそのまま使います

組織の既定は、managed settings の `model`、無ければ管理者コンソールの既定(`~/.claude.json` の `orgModelDefaultCache`)から読みます。
どちらも無い環境では何もしません。後者は Claude Code の内部形式なので、変わると読めなくなることがあります。

自分の既定は `~/.claude/settings.json` で変えられます。

```json
{
  "pluginConfigs": {
    "model-effort-picker@skills-dir": {
      "options": { "model": "sonnet", "effort": "medium" }
    }
  }
}
```

subagent と設定ファイルには触れません。`claude -p` のように画面の無い実行では picker を合わせず、入れ替えだけを続けます。
Desktop 20.12914.0 のコードでは、picker が `/model` に追従するのは Remote Control が有効なセッションだけです。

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
