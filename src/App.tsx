import { useCallback, useEffect, useRef, useState } from 'react';
import { CommandPalette, type PaletteView } from './components/CommandPalette';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { TetrisModal } from './components/TetrisModal';
import { ToastBar } from './components/ToastBar';
import { recordPaletteOpen } from './easter/easterStore';
import { isImeComposing } from './lib/modalA11y';
import { useTheme } from './lib/theme';
import { HomePage } from './pages/HomePage';
import { NotesPage } from './pages/NotesPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { TomatoPage } from './pages/TomatoPage';
import { ToolsPage, type ToolId } from './pages/ToolsPage';

export type RoutePage = 'home' | 'tomato' | 'projects' | 'notes' | 'tools';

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
  if (head === 'tomato') return { page: 'tomato', toolId: 'oi' };
  if (head === 'projects') return { page: 'projects', toolId: 'oi' };
  if (head === 'notes') {
    return { page: 'notes', noteSlug: sub ? decodeURIComponent(sub) : undefined, toolId: 'oi' };
  }
  if (head === 'tools') {
    if (sub === 'tomato') return { page: 'tomato', toolId: 'oi' };
    const t = VALID_TOOLS.includes(sub as ToolId) ? (sub as ToolId) : 'oi';
    return { page: 'tools', toolId: t };
  }
  return { page: 'home', toolId: 'oi' };
}

export function App() {
  const { theme, themeId, activeTheme, preference, themes, setPreference, toggleTheme } = useTheme();
  const [route, setRoute] = useState<ParsedRoute>(() => parseHash(window.location.hash));
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteView, setPaletteView] = useState<PaletteView>('commands');
  const [tetrisOpen, setTetrisOpen] = useState(false);
  const [petSignal, setPetSignal] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const pendingSectionRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const openPalette = useCallback((view: PaletteView = 'commands') => {
    setPaletteView(view);
    setPaletteOpen(true);
    recordPaletteOpen();
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHash(window.location.hash));
      if (!pendingSectionRef.current) {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Scroll to deferred section anchor once route has rendered
  useEffect(() => {
    const targetId = pendingSectionRef.current;
    if (!targetId) return;
    pendingSectionRef.current = null;
    requestAnimationFrame(() => {
      const el = document.getElementById(targetId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [route]);

  const paletteOpenRef = useRef(paletteOpen);
  paletteOpenRef.current = paletteOpen;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isImeComposing(e) || e.repeat) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (paletteOpenRef.current) {
          setPaletteOpen(false);
        } else {
          setPaletteView('commands');
          setPaletteOpen(true);
          recordPaletteOpen();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigate = useCallback((hash: string, sectionId?: string) => {
    if (sectionId) {
      pendingSectionRef.current = sectionId;
    }
    if (window.location.hash === hash || (hash === '#/' && window.location.hash === '')) {
      setRoute(parseHash(hash));
      if (sectionId) {
        requestAnimationFrame(() => {
          const el = document.getElementById(sectionId);
          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      } else {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      return;
    }
    window.location.hash = hash;
  }, []);

  const handlePetCatFromPalette = useCallback(() => {
    const catEl = document.getElementById('section-pantry-cat');
    catEl?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    setPetSignal((n) => n + 1);
  }, []);

  return (
    <div className="app-shell">
      <Navbar
        activePage={route.page}
        activeTheme={activeTheme}
        preference={preference}
        themes={themes}
        onNavigate={navigate}
        onSelectPreference={setPreference}
        onOpenPalette={() => openPalette('commands')}
        onNotify={notify}
      />

      <main className="main-content">
        <div className="container">
          {route.page === 'home' && <HomePage onNavigate={navigate} />}
          {route.page === 'tomato' && <TomatoPage />}
          {route.page === 'projects' && <ProjectsPage />}
          {route.page === 'notes' && <NotesPage slug={route.noteSlug} onNavigate={navigate} />}
          {route.page === 'tools' && (
            <ToolsPage
              activeTool={route.toolId}
              onSelectTool={(id) => navigate(`#/tools/${id}`)}
              onOpenTetris={() => setTetrisOpen(true)}
            />
          )}
        </div>
      </main>

      <Footer
        petSignal={petSignal}
        onOpenTetris={() => setTetrisOpen(true)}
        onOpenPalette={() => openPalette('commands')}
        onOpenStats={() => openPalette('stats')}
      />

      <TetrisModal
        open={tetrisOpen}
        suspended={paletteOpen}
        onClose={() => setTetrisOpen(false)}
      />

      <CommandPalette
        open={paletteOpen}
        initialView={paletteView}
        theme={theme}
        themeId={themeId}
        activeTheme={activeTheme}
        themePreference={preference}
        themes={themes}
        tetrisOpen={tetrisOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={navigate}
        onToggleTheme={toggleTheme}
        onSetThemePreference={setPreference}
        onToggleTetris={() => setTetrisOpen((prev) => !prev)}
        onPetCat={handlePetCatFromPalette}
        onNotify={notify}
      />

      <ToastBar message={toastMsg} />
    </div>
  );
}

export default App;
