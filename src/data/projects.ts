export interface ProjectItem {
  id: string;
  name: string;
  subtitle: string;
  year: string;
  category: '数据与系统' | 'AI 与自动化' | '量化与算法' | '教学与工具';
  status: '已成型' | '持续迭代' | '本地实验';
  summary: string;
  highlights: string[];
  stack: string[];
  repoUrl?: string;
  note?: string;
}

export const PROJECTS: ProjectItem[] = [
  {
    id: 'ifc-query-learn',
    name: 'IFC Query Learn',
    subtitle: 'BIM 建筑模型属性解析与轻量化问答系统',
    year: '2026',
    category: '数据与系统',
    status: '已成型',
    summary:
      '基于 Python、FastAPI 与 IfcOpenShell 实现的 IFC 文件读取与查询原型，支持构件分类统计、楼层空间层级挂接、面积字段提取和网页端固定模板问答。',
    highlights: [
      '解决老版本 IFC 构件兼容（IfcWall 与 IfcWallStandardCase 合并）与空间父级楼层反查',
      '面积读取严格回退 Qto_SpaceBaseQuantities 的 NetFloorArea / GrossFloorArea，不瞎补假值',
      '前后端分离的极简页面，支持模型文件白名单切换与接口即时响应',
    ],
    stack: ['Python', 'FastAPI', 'IfcOpenShell', 'HTML / JS'],
    repoUrl: 'https://github.com/guyugnnmb/ifc_query-learn',
  },
  {
    id: 'baiwanzhuang-analysis',
    name: '片区民意数据与路网可视化',
    subtitle: '多源公开民意采集、清洗与交互式地理分析报告',
    year: '2026',
    category: '数据与系统',
    status: '已成型',
    summary:
      '围绕城市街区停车与通行治理场景，打通公开留言板、OSM 道路路网、停车场底数与多源舆情清洗，最终产出离线可打开的 ECharts 交互式分析报告。',
    highlights: [
      '单线程限速采集与断点续传落盘，兼容高德 / 百度实时路况自动降级与坐标系转换',
      '自动化主题归类（交通 / 停车 / 物业 / 环境）并生成数据驱动的现状观察与治理建议',
      '本地 ECharts 离线打包，附带可选的报告数据检索问答服务',
    ],
    stack: ['Python', 'ECharts', 'OSM GeoJSON', 'Playwright'],
    repoUrl: 'https://github.com/guyugnnmb/Baiwanzhaung',
  },
  {
    id: 'ml-quant-lab',
    name: 'ML Quant & ETF Rotation',
    subtitle: '从单股机器学习回测到沪深 300 多因子与 ETF 动量轮动',
    year: '2026',
    category: '量化与算法',
    status: '持续迭代',
    summary:
      '系统记录了从单股预测踩坑（未来函数、过拟合、频繁交易手续费吞噬收益）一步步演进到 300 只股票横截面排序、以及 7 只大类资产 ETF 双周动量轮动的完整实验。',
    highlights: [
      '沪深 300 23 因子 + LightGBM / Ridge 滚动训练（留 30 天 Purge Gap），5 分组单调性清晰',
      '7 只旗舰 ETF 池采用 R^2 加权年化斜率动量 + 60 日均线避险阀，8 年回测年化 17.41%、最大回撤 -17.68%',
      '附带本地每日收盘信号计算脚本，支持仓位缓冲防抖降低无效换手',
    ],
    stack: ['Python', 'pandas', 'scikit-learn', 'LightGBM', 'akshare'],
    note: '本地量化研究仓库，仅供学习复盘，不构成任何投资建议。',
  },
  {
    id: 'python-oj-lite',
    name: 'Python Online Judge Lite',
    subtitle: '零第三方依赖的入门教学网页与命令行判题器',
    year: '2026',
    category: '教学与工具',
    status: '已成型',
    summary:
      '为新生 Python 带练亲手搭的轻量判题工具，纯 Python 3 标准库驱动，既支持局域网浏览器交题评测，也支持终端 CLI 一键批量校验 14 道精选入门题。',
    highlights: [
      '纯标准库实现，免配 Docker 与数据库，一条命令起服务即可在机房局域网开练',
      '区分学生模式与教师模式：教师模式自动展示隐藏测试点 diff，机房场景支持锁定学生视图',
      '标准化题包目录结构（meta.json / statement / editorial / std / tests），加新题与全量验标程一步完成',
    ],
    stack: ['Python 3 stdlib', 'HTTP Server', 'Subprocess', 'HTML / CSS'],
    note: '面向教学场景的本地开源工具原型。',
  },
  {
    id: 'health-video-pipeline',
    name: '科普视频自动化 AI 管线',
    subtitle: '分镜解析、配音、生图、图生视频到横竖屏包装的多期引擎',
    year: '2026',
    category: 'AI 与自动化',
    status: '持续迭代',
    summary:
      '把科普视频生产拆解为 5 步可重复执行的 CLI 管线，支持跨期复用公共资产、dry-run 成本预演、横竖屏自动字幕混音包装，并探索 Remotion 代码渲染方案。',
    highlights: [
      '从分镜 Markdown 自动解析镜头表，批量 TTS 配音并回写精准音画时长避免口型漂移',
      '多供应商图/视频接口统一编排，支持按单镜精细返修与断点续跑',
      '隔离项目公共引擎与单期专题资产，配套 Remotion TypeScript 动效实验工程',
    ],
    stack: ['Python', 'FFmpeg', 'Pillow', 'Remotion', 'TypeScript'],
    repoUrl: 'https://github.com/guyugnnmb/healthVideo',
  },
  {
    id: 'richi-ai-review',
    name: 'Richi AI Review',
    subtitle: '立直麻将牌谱本地 Mortal 引擎复盘报告生成器',
    year: '2026',
    category: 'AI 与自动化',
    status: '本地实验',
    summary:
      '输入天凤或雀魂牌谱，在本地编排开源 Mortal 引擎逐打评估期望段位点差值与动作概率，自动按立直/副露/攻守/牌效分类输出中文 HTML 复盘页。',
    highlights: [
      '自动化串联牌谱抓取、tenhou/6 转换、Mortal 推理与问题手（恶手 / 准恶手）分级统计',
      '在 macOS Apple Silicon 上完成 libriichi 本地构建与动态库桥接适配',
      '生成带一致率、恶手分布与逐打对比的离线中文复盘报告',
    ],
    stack: ['Python', 'Rust / libriichi', 'Shell', 'HTML Report'],
    note: '依赖 Mortal（AGPL-3.0），严格限定个人本地离线复盘使用，不对外提供在线推理服务。',
  },
];
