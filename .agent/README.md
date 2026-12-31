# .agent

coding agent(Claude Code、Codexなど)向けの、自作の共通設定を置く。

## skills

| skill | 内容 |
| --- | --- |
| `root-agent-code-of-conduct` | rootがsubagentへ委任するときの待ち方・介入の契機・コストの考え方 |
| `root-agent-supervision` | rootが監督に徹し、実装をsubagentに任せるときの役割・委任・受入の手順 |

## インストール

このリポジトリでは配置だけを管理する。利用側へのinstallは、各自のマシンでuser-scopeに行う。

例(symlink)

```shell
% ln -s ~/dev/dotfiles/.agent/skills/<skill名> ~/.claude/skills/
% ln -s ~/dev/dotfiles/.agent/skills/<skill名> ~/.codex/skills/
```

なお、ルートのREADMEの手順(`ln -fs dotfiles/.(*~git~gitmodules~gitignore) .`)で、`.agent` もホームにリンクされる。
