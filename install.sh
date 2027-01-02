#!/usr/bin/env bash

DOTFILES_DIR="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)" || exit 1

# ~/.config は実ディレクトリのままにして、管理しているものだけをリンクする。
# 途中まで書き換えないように、宛先は最初にすべて確認する。
if [[ -L "$HOME/.config" ]]; then
    printf '%s が symlink です。中身を実ディレクトリの ~/.config へ移してから再実行してください。\n' "$HOME/.config" >&2
    exit 1
fi
destination="$HOME/.config/git/ignore"
if [[ -d "$destination" ]] || { [[ -e "$destination" && ! -L "$destination" ]] && ! cmp -s "$DOTFILES_DIR/.config/git/ignore" "$destination"; }; then
    printf 'git の ignore のリンクを作成できません: %s\n内容を .config/git/ignore に統合して宛先を空けてから再実行してください。\n' "$destination" >&2
    exit 1
fi
destination="$HOME/.config/karabiner"
if [[ -e "$destination" && ! -L "$destination" ]]; then
    printf 'Karabiner の設定のリンクを作成できません: %s\n必要な設定を .config/karabiner に統合し、宛先を退避してから再実行してください。\n' "$destination" >&2
    exit 1
fi

if which apt-get > /dev/null; then
    apt-get install -y zsh || exit 1
    chsh -s /usr/bin/zsh || exit 1
fi

git -C "$DOTFILES_DIR" submodule update --init --recursive || exit 1

for file in "$DOTFILES_DIR"/.[!.]*; do
    filename="$(basename "$file")"
    # .git, .gitmodules, .gitignore と、Claude Code が checkout 内に作る .claude を除外。
    # .config は下で個別にリンクする
    if [[ ! "$filename" =~ ^\.(git(modules|ignore)?|claude|config)$ ]]; then
        destination="$HOME/$filename"
        if [[ -L "$destination" ]]; then
            if [[ "$(readlink "$destination")" == "$file" ]]; then
                continue
            fi
        elif [[ -d "$destination" ]]; then
            printf 'ドットファイルのリンク先がディレクトリです: %s\n' "$destination" >&2
            exit 1
        fi
        ln -sfn "$file" "$destination" || exit 1
    fi
done

mkdir -p "$HOME/.config/git" || exit 1
ln -sfn "$DOTFILES_DIR/.config/git/ignore" "$HOME/.config/git/ignore" || exit 1
# Karabiner-Elements は karabiner.json 単体の symlink だと変更を検知できないため、ディレクトリごとリンクする
ln -sfn "$DOTFILES_DIR/.config/karabiner" "$HOME/.config/karabiner" || exit 1

if [[ -f "$DOTFILES_DIR/agent-skills/apm.yml" ]]; then
    for filename in apm.yml apm.lock.yaml; do
        source_file="$DOTFILES_DIR/agent-skills/$filename"
        destination="$HOME/.apm/$filename"
        [[ -f "$source_file" ]] || continue
        if [[ -d "$destination" || ( -e "$destination" && ! -L "$destination" ) ]]; then
            printf 'APM のリンクを作成できません: %s\n既存の宛先を退避するか、ファイルの内容を agent-skills/%s に統合して宛先を空けてから再実行してください。\n' "$destination" "$filename" >&2
            exit 1
        fi
    done

    destination="$HOME/.apm/vendor"
    if [[ -e "$destination" && ! -L "$destination" ]]; then
        printf 'APM のリンクを作成できません: %s\n既存の宛先を退避してから再実行してください。\n' "$destination" >&2
        exit 1
    fi

    mkdir -p "$HOME/.apm" || exit 1
    # apm.yml が外部スキルを clone の場所によらず参照できるようにする
    ln -sfn "$DOTFILES_DIR/vendor" "$HOME/.apm/vendor" || exit 1
    for filename in apm.yml apm.lock.yaml; do
        source_file="$DOTFILES_DIR/agent-skills/$filename"
        if [[ -f "$source_file" ]]; then
            ln -fs "$source_file" "$HOME/.apm/$filename" || exit 1
        fi
    done
fi

if [[ -f "$DOTFILES_DIR/gemini/config/GEMINI.md" ]]; then
    source_file="$DOTFILES_DIR/gemini/config/GEMINI.md"
    destination="$HOME/.gemini/config/GEMINI.md"
    if [[ -d "$destination" ]] || { [[ -e "$destination" && ! -L "$destination" ]] && ! cmp -s "$source_file" "$destination"; }; then
        printf 'GEMINI.md のリンクを作成できません: %s\n内容を gemini/config/GEMINI.md に統合して宛先を空けてから再実行してください。\n' "$destination" >&2
        exit 1
    fi
    mkdir -p "$HOME/.gemini/config" || exit 1
    ln -fs "$source_file" "$destination" || exit 1
fi

# 外部の plugin とスキルは claude/plugins/ に置き、skills-dir plugin として読み込ませる
for plugin in "$DOTFILES_DIR"/claude/plugins/*; do
    [[ -d "$plugin" ]] || continue
    destination="$HOME/.claude/skills/$(basename "$plugin")"
    if [[ -e "$destination" && ! -L "$destination" ]]; then
        printf 'plugin のリンクを作成できません: %s\n既存の宛先を退避してから再実行してください。\n' "$destination" >&2
        exit 1
    fi
    mkdir -p "$HOME/.claude/skills" || exit 1
    ln -sfn "$plugin" "$destination" || exit 1
done
