---
name: model-effort-picker
description: 入力欄下のチップから model × effort を選び、メインスレッドのリクエストだけを差し替える Claude Code の mod。
disable-model-invocation: true
---

# model-effort-picker

本体は同じフォルダの `.claude-plugin/plugin.json` と `hooks/` にある mod(plugin)です。この `SKILL.md` は `npx skills` で導入できるようにするためのもので、手順は含みません。

チップで何も選んでいない間は、組織の既定(Opus / low)と自分の既定(Sonnet / medium)を入れ替えて送ります。

新しいセッションを開くと、入力欄の下にチップ(例: `Sonnet 5.6 · 中`)が出ます。押すとマス目が開き、1 クリックで選べます。
