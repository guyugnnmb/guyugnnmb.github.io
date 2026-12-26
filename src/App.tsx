import { useCallback, useEffect, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { useTheme } from './lib/theme';
import { HomePage } from './pages/HomePage';
import { NotesPage } from './pages/NotesPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ToolsPage, type ToolId } from './pages/ToolsPage';

export type RoutePage = 'home' | 'projects' | 'notes' | 'tools';

interface ParsedRoute {
  page: RoutePage;
  noteSlug?: string;
  toolId: ToolId;
}

const VALID_TOOLS: ToolId[] = ['oi', 'linux', 'quant', 'nord'];

function parseHash(rawHash: string): ParsedRoute {
  const cleaned = rawHash.replace(/^#\/?/, '').trim();
  if (!cleaned) return { page: 'home', toolId: 'oi' };

  const [head, sub] = cleaned.split('/');
  if (head === 'projects') return { page: 'projects', toolId: 'oi' };
  if (head === 'notes') {
    return { page: 'notes', noteSlug: sub ? decodeURIComponent(sub) : undefined, toolId: 'oi' };
  }
  if (head === 'tools') {
    const t = VALID_TOOLS.includes(sub as ToolId) ? (sub as ToolId) : 'oi';
    return { page: 'tools', toolId: t };
  }
  return { page: 'home', toolId: 'oi' };
}

export function App() {
  const [theme, toggleTheme] = useTheme();
  const [route, setRoute] = useState<ParsedRoute>(() => parseHash(window.location.hash));
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigate = useCallback((hash: string) => {
    if (window.location.hash === hash) {
      setRoute(parseHash(hash));
      return;
    }
    window.location.hash = hash;
  }, []);

  return (
    <div className="app-shell">
      <Navbar
        activePage={route.page}
        theme={theme}
        onNavigate={navigate}
        onToggleTheme={toggleTheme}
        onOpenPalette={() => setPaletteOpen(true)}
      />

      <main className="main-content">
        <div className="container">
          {route.page === 'home' && <HomePage onNavigate={navigate} />}
          {route.page === 'projects' && <ProjectsPage />}
          {route.page === 'notes' && <NotesPage slug={route.noteSlug} onNavigate={navigate} />}
          {route.page === 'tools' && (
            <ToolsPage
              activeTool={route.toolId}
              onSelectTool={(id) => navigate(`#/tools/${id}`)}
            />
          )}
        </div>
      </main>

      <Footer />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={navigate}
        onToggleTheme={toggleTheme}
      />
    </div>
  );
}

export default App;
