# guyugnnmb · 个人主页与工程工具箱

基于 `Vite + React + TypeScript` 构建的纯静态极客主页，采用 **Nord** 深浅双主题（`Polar Night` / `Snow Storm`），数据配置与页面完全解耦，零后端依赖。

## 本地运行与测试

```bash
# 安装依赖
npm install

# 启动本地开发服务器
npm run dev

# 运行工具核心算法单元测试
npm test

# 类型检查 + 打包纯静态产物（输出到 dist/）
npm run build
npm run preview
```

## 怎么自己改内容（零门槛维护）

| 想改什么 | 直接编辑哪个文件 |
| --- | --- |
| 个人网名、简介、邮箱、GitHub、头像 | `src/data/profile.ts`（换自定义图片把图放到 `public/avatar.png` 再改 `avatarImage`） |
| `Now` 最近在折腾什么 | `src/data/now.ts` |
| `Uses` 桌面与工具链清单 | `src/data/uses.ts` |
| 项目墙增删改 | `src/data/projects.ts` |
| 新增一篇 Markdown 技术笔记 | 直接在 `src/content/notes/` 新建 `.md` 文件，顶部写 `title / date / tags / summary` frontmatter，打包自动收录 |

### 新笔记模板示例

```markdown
---
title: 我的新笔记标题
date: 2026-12-30
tags: [Linux, 排障]
summary: 一句话摘要，会显示在笔记列表卡片里。
---

正文直接写标准 Markdown 和代码块即可。
```

## 内置 4 个纯前端交互工具

所有核心计算引擎都抽离在 `src/tools/logic/` 并配有自动化单元测试（`src/tools/logic/tools.test.ts`）：

1. **OI / C++ 算力与位运算台**（`oiCalc.ts`）：按 `n` 与时限反推复杂度、估算数组空间与 macOS 8MB 局部栈溢出、`BigInt` 校验 `int32`/`int64` 溢出与 32 位可点击位掩码。
2. **Linux 运维速算台**（`linuxOps.ts`）：`rwx` + `SUID` / `SGID` / 粘滞位 `t` 双向生成 `chmod` 命令、标准 5 段 Cron 语义翻译与未来 5 次触发时间推算。
3. **量化复利与回撤沙盒**（`quantMath.ts`）：胜率、盈亏比、双边手续费拖累、半凯利仓位、平滑 SVG 净值与 P25-P75 蒙特卡洛区间图、回撤与回本涨幅换算。
4. **Nord 色板与对比度实验室**（`nordColor.ts`）：Nord 16 色实时前背景配对、WCAG 2.1 AA/AAA 对比度实时测算、一键复制 CSS 变量与当前底色最佳前景色排行。

## 部署到 GitHub Pages

已内置 `.github/workflows/deploy.yml`，且 `vite.config.ts` 使用相对路径 `base: './'`，同时兼容根域名仓库（`guyugnnmb.github.io`）和普通项目仓库（`guyugnnmb.github.io/<repo>`）：

1. 在 GitHub 建好仓库后，本地手动执行 `git init` / `git add` / `git commit` / `git push` 到 `main` 分支。
2. 在 GitHub 仓库的 **Settings → Pages → Source** 选择 **GitHub Actions**。
3. 之后每次推送到 `main`，Action 会自动跑单测、构建并发布静态站。
