# .agent

任意のcoding agentで使える、自作の共通設定を置く。

## skills

| skill | 内容 |
| --- | --- |
| `root-agent-supervision` | rootが監督に徹し、実装をsubagentに任せるときの役割・委任・受入の手順 |
| `code-of-conduct` | 作業すべてで常に従う行動規範 |
| `acceptance-driven-development` | 成果をPBI、1PR分の作業をSBIに分けて進める開発の手順(ACの変更権限、独立レビューによる受け入れを含む) |

配置は `skills/<skill名>/SKILL.md`。

## インストール

このリポジトリでは配置だけを管理する。利用側へのinstallは、各自のマシンでuser-scopeに行う。

ローカルのディレクトリから入れられるCLIは、次の2つがある。どちらを使ってもよい。以下の `<dotfiles>` は、このリポジトリをcloneした場所。

### `gh skill`(GitHub CLI)

previewの機能で、仕様が予告なく変わることがある。skillはコピーされ、symlinkにはならない。このリポジトリで直したら、入れ直す。

```shell
# skillを一覧する
% gh skill install <dotfiles>/.agent --from-local

# user-scopeに入れる(agentごとに実行する)
% gh skill install <dotfiles>/.agent --from-local --all --scope user --agent claude-code
% gh skill install <dotfiles>/.agent --from-local --all --scope user --agent codex

# 確認と更新
% gh skill list
% gh skill update --all
```

`--agent` の値は `gh skill install --help` で確かめる。`--scope` を省くとproject-scopeになる。

### `npx skills`(Vercel)

```shell
# skillを一覧する
% npx skills add <dotfiles>/.agent --list

# 確認と更新
% npx skills list
% npx skills update
```

オプションは `npx skills --help` で確かめる。

## 補足

ルートのREADMEの手順(`ln -fs dotfiles/.(*~git~gitmodules~gitignore) .`)で、`.agent` もホームにリンクされる。`~/.agents`(`npx skills` の置き場)とは別のディレクトリである。
