import { PROFILE } from '../data/profile';

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <span className="mono">
          {PROFILE.handle} · Nord Polar Night / Snow Storm
        </span>
        <span className="num">
          Vite + React + TypeScript · 静态构建
        </span>
      </div>
    </footer>
  );
}
