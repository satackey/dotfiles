# .agent

任意のcoding agentで使える、自作の共通設定を置く。特定のagentや実行環境に依存しない書き方にする。

## skills

| skill | 内容 |
| --- | --- |
| `root-agent-supervision` | rootが監督に徹し、実装をsubagentに任せるときの役割・委任・受入の手順 |

配置は `skills/<skill名>/SKILL.md`。この形は、`gh skill` が探す規約(`skills/*/SKILL.md`)に合わせている。

## インストール

このリポジトリでは配置だけを管理する。利用側へのinstallは、各自のマシンでuser-scopeに行う。

### 自作のskill: `gh skill`(GitHub CLI)

`gh skill` はpreviewの機能で、仕様が予告なく変わることがある。ローカルのディレクトリから入れられる。コピーされ、symlinkにはならない。そのため、このリポジトリで直したら入れ直す。

```shell
# skillを一覧する
% gh skill install ~/dev/dotfiles/.agent --from-local

# user-scopeに入れる(agentごとに実行する)
% gh skill install ~/dev/dotfiles/.agent --from-local --all --scope user --agent claude-code
% gh skill install ~/dev/dotfiles/.agent --from-local --all --scope user --agent codex

# 確認
% gh skill list
```

`--agent` の値は `gh skill install --help` で確かめる。`--scope` を省くとproject-scopeになる。

### 外部のskill: `npx skills`(Vercel)

GitHubで公開されているskillは、Vercelの `skills` CLIで入れる。手元では `~/.agents/skills` に置かれ、各agentの `skills` ディレクトリからリンクされる。

```shell
% npx skills add <owner>/<repo>
% npx skills list
% npx skills update
% npx skills find <キーワード>
```

外部のskillは、このリポジトリには置かない。

## 補足

ルートのREADMEの手順(`ln -fs dotfiles/.(*~git~gitmodules~gitignore) .`)で、`.agent` もホームにリンクされる。`~/.agents`(`npx skills` の置き場)とは別のディレクトリである。
