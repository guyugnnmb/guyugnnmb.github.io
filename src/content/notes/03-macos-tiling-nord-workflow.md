---
title: macOS 平铺窗口与 Nord 终端折腾手记
date: 2026-12-26
tags: [macOS, Nord, Neovim, 效率]
summary: 记录把 macOS 上的 AeroSpace、Kitty、Neovim、SketchyBar 与常用 CLI 统一到 Nord 色板时的配置心得与两个真实冷门坑。
---

桌面折腾最容易掉进两个极端：要么配色东拼西凑像圣诞树，要么折腾完改坏核心配置连恢复都恢复不了。这轮把整台 Mac 的工具链统一收口到 **Nord**，顺手把踩过的几个真坑记下来。

## 先立一条铁律：改配置前必须有快照

不管动 `~/.zshrc`、Neovim 还是窗口管理器，先把现有配置打包留一份可一键回滚的基线快照，验证零报错后再拍终态快照。哪怕哪天升级工具出兼容问题，一条命令就能退回上一个干净状态，心理负担直接清零。

## 工具链与配色统一清单

整套桌面坚持 **90% Polar Night 中性暗底 + 单一 Frost 冰蓝聚焦高亮**：

- **窗口与状态栏**：`AeroSpace` 平铺 + `JankyBorders` 仅在当前焦点窗口画一条极细 `#88C0D0` 边 + `SketchyBar` 替代系统默认顶栏。
- **终端与现代 CLI**：`Kitty`（默认左右分屏）+ `Starship` + `eza` / `bat` / `git-delta` / `fzf` / `lazygit` / `bottom` / `yazi`，全部指向同一组 Nord 色值。
- **编辑器**：`Neovim`（IceNvim + `blink.cmp`），把空置的 `<leader>c` 键位组挂给 C++ 单文件编译对拍与 AddressSanitizer 越界检查，零侵入原插件体系。

## 两个很有价值的 macOS 实操冷坑

### 1. macOS 下的 `clangd` 压根不读 `~/.config/clangd/config.yaml`

在 Linux 习惯把全局参数放 `~/.config/clangd/config.yaml`，但 macOS 上的 `clangd` 默认读取的是 `~/Library/Preferences/clangd/config.yaml`。如果没做软链接，Neovim 里写 C++17 就吃不到 `-std=c++17 -Wall -Wextra` 的实时告警：

```bash
mkdir -p ~/Library/Preferences/clangd
ln -sf ~/.config/clangd/config.yaml ~/Library/Preferences/clangd/config.yaml
clangd --check=main.cpp
```

### 2. macOS BSD `diff` 没有 GNU 的 `-Z`

写本地对拍脚本忽略行尾空白时，Linux 下常用的 `diff -u -Z` 在 macOS 自带 BSD `diff` 上会直接报非法选项。跨平台更稳的做法是先用 `awk '{sub(/[ \t\r]+$/, "")}1'` 清洗行尾空白再做 `diff -u`，这样在 macOS 和 Ubuntu 虚拟机上行为完全一致。

> 如果你也在调自己的终端或界面配色，可以切到本站「工具箱 → Nord 色板与对比度实验室」，直接挑前景色/背景色校验 WCAG AA/AAA 可读性。
