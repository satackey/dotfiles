#!/usr/bin/env bash

if which apt-get > /dev/null; then
    apt-get install -y zsh
    chsh -s /usr/bin/zsh
fi

pushd "$(dirname ${BASH_SOURCE[0]})";
git submodule update --init --recursive
popd

DOTFILES_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for file in "$DOTFILES_DIR"/.[!.]*; do
    filename="$(basename "$file")"
    # .git, .gitmodules, .gitignore を除外
    if [[ ! "$filename" =~ ^\.git(modules|ignore)?$ ]]; then
        ln -fs "$file" ~/"$filename"
    fi
done

# ~/.claude/skills/ に置いた skill フォルダは、plugin.json があれば plugin として読み込まれる
mkdir -p ~/.claude/skills
for skill in "$DOTFILES_DIR"/claude/skills/*; do
    target=~/.claude/skills/"$(basename "$skill")"
    if [[ -e "$target" && ! -L "$target" ]]; then
        echo "$target が実体で存在するためリンクしません。削除してから再実行してください" >&2
    else
        ln -sfn "$skill" "$target"
    fi
done
