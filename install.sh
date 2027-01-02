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

if [[ -f "$DOTFILES_DIR/agent-skills/apm.yml" ]]; then
    mkdir -p "$HOME/.apm" || exit 1
    for filename in apm.yml apm.lock.yaml; do
        source_file="$DOTFILES_DIR/agent-skills/$filename"
        destination="$HOME/.apm/$filename"
        if [[ -d "$destination" ]]; then
            printf 'APM のリンク先がディレクトリです: %s\n' "$destination" >&2
            exit 1
        fi
        if [[ -f "$source_file" ]]; then
            ln -fs "$source_file" "$destination" || exit 1
        fi
    done
fi
