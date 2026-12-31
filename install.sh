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

# Claude Code の mod は ~/.claude/skills/ に置くと自動で読み込まれる
mkdir -p ~/.claude/skills
for mod in "$DOTFILES_DIR"/claude/mods/*; do
    target=~/.claude/skills/"$(basename "$mod")"
    if [[ -e "$target" && ! -L "$target" ]]; then
        echo "$target が実体で存在するためリンクしません。削除してから再実行してください" >&2
    else
        ln -sfn "$mod" "$target"
    fi
done
