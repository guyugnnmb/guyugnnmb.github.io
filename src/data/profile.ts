export interface ProfileConfig {
  handle: string;
  tagline: string;
  location: string;
  bio: string;
  email: string;
  githubUrl: string;
  githubHandle: string;
  /**
   * 留空则展示内置 Nord 几何标识；
   * 想换自己的图片时，把图片放进 public/avatar.png 并把这里改成 './avatar.png' 即可。
   */
  avatarImage: string | null;
  skills: Array<{ group: string; items: string[] }>;
}

export const PROFILE: ProfileConfig = {
  handle: 'guyugnnmb',
  tagline: 'CS 本科 · 北京',
  location: 'Beijing, UTC+8',
  bio: '日常写 C++ 算法、Python 工具链和小型 Web 系统。喜欢把重复活封装成趁手脚本，也喜欢把终端和桌面拧成干净克制的 Nord。',
  email: 'guyugnnmb@gmail.com',
  githubUrl: 'https://github.com/guyugnnmb',
  githubHandle: '@guyugnnmb',
  avatarImage: null,
  skills: [
    { group: '核心语言', items: ['C++17', 'Python 3', 'TypeScript', 'Bash / Zsh'] },
    { group: '工程与数据', items: ['FastAPI', 'SQLite', 'pandas / LightGBM', 'IfcOpenShell', 'ECharts'] },
    { group: '系统与前端', items: ['Linux (Ubuntu)', 'React / Vite', 'Neovim', 'Git', 'FFmpeg'] },
  ],
};
