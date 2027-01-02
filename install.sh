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
    mkdir -p "$HOME/.apm"
    ln -fs "$DOTFILES_DIR/agent-skills/apm.yml" "$HOME/.apm/apm.yml"
    if [[ -f "$DOTFILES_DIR/agent-skills/apm.lock.yaml" ]]; then
        ln -fs "$DOTFILES_DIR/agent-skills/apm.lock.yaml" "$HOME/.apm/apm.lock.yaml"
    fi
fi
