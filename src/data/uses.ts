export interface UsesGroup {
  title: string;
  items: Array<{
    name: string;
    detail: string;
    tag?: string;
  }>;
}

export const USES_GROUPS: UsesGroup[] = [
  {
    title: '机器与系统',
    items: [
      { name: 'MacBook (Apple Silicon)', detail: '主力开发机，macOS 下平铺窗口 + 全键盘流工作方式', tag: 'Host' },
      { name: 'Parallels Ubuntu 24.04 ARM64', detail: '通过 ssh vm 直连的 Linux 实操环境，所有运维与网络排障都在里面验证', tag: 'VM' },
    ],
  },
  {
    title: '桌面与终端',
    items: [
      { name: 'AeroSpace + JankyBorders', detail: 'macOS 原生平铺窗口管理，聚焦窗口保留极细 Nord 冰蓝高亮边', tag: 'WM' },
      { name: 'SketchyBar', detail: '替代系统默认菜单栏的极简状态栏，全盘对齐 Nord 色值', tag: 'Bar' },
      { name: 'Kitty + Zsh + Starship', detail: '默认左右分屏；搭配 eza、bat、git-delta、fzf、bottom、lazygit 与 yazi', tag: 'Terminal' },
    ],
  },
  {
    title: '编辑器与开发链',
    items: [
      { name: 'Neovim (IceNvim)', detail: 'blink.cmp 补全 + clangd C++17 实时诊断 + 自定义刷题一键编译对拍键位', tag: 'Editor' },
      { name: 'Python 3.14 / C++17 / Node', detail: '按项目严格隔离 .venv，C++ 统一 -std=c++17 -O2 与 AddressSanitizer 查越界', tag: 'Runtime' },
      { name: 'Nord Color System', detail: 'Polar Night (#2E3440) 与 Frost (#88C0D0) 贯穿终端、编辑器、主题插件和本网站', tag: 'Theme' },
    ],
  },
];
