---
name: model-effort-picker
description: 新しいセッションを Sonnet / medium で始め、純正の model picker を実際の値に合わせる Claude Code の mod。
disable-model-invocation: true
---

# model-effort-picker

本体は同じフォルダの `.claude-plugin/plugin.json` と `hooks/` にある mod(plugin)です。この `SKILL.md` は `npx skills` で導入できるようにするためのもので、手順は含みません。

最初のターンだけ組織の既定(Opus / low)と自分の既定(Sonnet / medium)を入れ替えて送り、返答のあとに picker を実際の値に合わせます。それ以降は picker で選んだ値をそのまま使います。
