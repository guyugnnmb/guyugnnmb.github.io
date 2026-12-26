export interface NowItem {
  category: string;
  title: string;
  detail: string;
  status: '进行中' | '持续维护' | '规划中';
}

export const NOW_META = {
  updatedAt: '2026-12-26',
  summary: '把算法地基、Linux 运维和手头几个工程实验稳步往前推，顺手沉淀成能长期复用的工具。',
};

export const NOW_ITEMS: NowItem[] = [
  {
    category: '算法训练',
    title: 'C/C++ 竞赛题型系统推进',
    detail: '刚刷完二分答案、单调栈/单调队列、二维前缀和与差分、拓扑排序和线性筛；下一阶段重点补多源 BFS 与区间 DP，并按周闭卷复写高频模板。',
    status: '进行中',
  },
  {
    category: '系统与运维',
    title: 'Ubuntu 虚拟机实操与命令排障',
    detail: '在 Parallels Ubuntu ARM64 虚拟机上从重定向、文件描述符和权限位起步，接下来切入进程管理、网络分层与日志排障脚本。',
    status: '进行中',
  },
  {
    category: '工程实验',
    title: '数据系统与小工具收口',
    detail: '把分散在本地的 BIM 查询、量化回测与常用运维/刷题计算收进更清晰的仓库结构里，保证每个项目过半年回来还能一键跑通。',
    status: '持续维护',
  },
  {
    category: '工作环境',
    title: 'macOS Nord 平铺桌面维护',
    detail: '把 Kitty、Neovim、Starship、SketchyBar 与常用 CLI 统一到 Nord 色板，并配有独立一键快照回滚机制。',
    status: '持续维护',
  },
];
