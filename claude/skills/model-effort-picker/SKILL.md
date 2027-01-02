---
name: model-effort-picker
description: 入力欄下のチップから model と effort を選び、選んでいない間は組織の既定と自分の既定を入れ替える Claude Code の mod。
disable-model-invocation: true
---

# model-effort-picker

本体は同じフォルダの `.claude-plugin/plugin.json` と `hooks/` にある mod(plugin)です。この `SKILL.md` は `npx skills` で導入できるようにするためのもので、手順は含みません。

入力欄下のチップから model と effort を選べます。選んでいない間は、組織の既定と自分の既定(初期値は Sonnet / medium)を毎ターン入れ替えて送ります。
