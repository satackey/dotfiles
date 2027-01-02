# dotfiles

```shell
% cd
% git clone --recursive https://github.com/satackey/dotfiles.git
% bash dotfiles/install.sh
```

共通スキルの配布は [エージェントスキルのセットアップ](agent-skills/README.md#セットアップ)を参照してください。

## Claude Code の skills

### model-effort-picker

`.claude-plugin/plugin.json` を持つ skill フォルダで、`model-effort-picker@skills-dir` という plugin(mod)として読み込まれます
([公式ドキュメント](https://code.claude.com/docs/en/skills#choose-where-skills-load))。`SKILL.md` は `npx skills` で導入できるようにするためのものです。

組織の既定 model が固定されていても、新しいセッションを自分の既定(初期値は Sonnet / medium)で始めるための mod です。

チップで何も選んでいない間は、毎ターン、純正 picker の値を次のように入れ替えて送ります。

| 純正 picker | 実際に送る値 |
| --- | --- |
| 組織の既定 | 自分の既定 |
| 自分の既定 | 組織の既定 |
| それ以外 | そのまま |

純正 picker の表示は書き換えません。実際の値は入力欄下のチップに出ます(例:`Sonnet 5.6 · 中`)。
チップを押すとマス目が開き、選んだ値はそのセッションの間、純正 picker より優先されます。「既定に戻す」で入れ替えに戻ります。
新しいセッションの開始画面にはチップが出ないので、そこでは上の入れ替えの表で選びます。

組織の既定は、managed settings の `model` と `effortLevel`(`modelSettings` にモデルごとの指定があればそちら)から読みます。
managed settings に `model` が無い環境では入れ替えず、チップでの選択だけが使えます。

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

subagent と設定ファイルには触れません。モデルの一覧は Claude Code の内部キャッシュ(`~/.claude/cache/model-catalog`)から読むので、形が変わると別名(sonnet / opus / haiku)だけになります。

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
