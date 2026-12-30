import { useEffect, useState } from 'react';
import { configured } from './lib/supabase';
import { useSession } from './lib/session';
import Bienvenue from './pages/Bienvenue';
import Connexion from './pages/Connexion';
import Courses from './pages/Courses';
import Depenses from './pages/Depenses';
import Foyer from './pages/Foyer';
import Taches from './pages/Taches';
import Valise from './pages/Valise';

const TABS = [
  { id: 'courses', label: 'Courses', icon: '🛒' },
  { id: 'taches', label: 'Tâches', icon: '✅' },
  { id: 'depenses', label: 'Dépenses', icon: '💶' },
  { id: 'valise', label: 'Valise', icon: '🧳' },
] as const;
type TabId = (typeof TABS)[number]['id'];

function initialTab(): TabId {
  const isTab = (x: string | null) => TABS.find((t) => t.id === x)?.id;
  // L'onglet mémorisé peut être l'ancien onglet « foyer », devenu le bouton ⚙️.
  return isTab(new URLSearchParams(location.search).get('onglet')) ?? isTab(localStorage.getItem('foyer:onglet')) ?? 'courses';
}

/** Écran Foyer (⚙️) : ouvert par-dessus les onglets, le bouton retour du téléphone le ferme. */
function useFoyerScreen() {
  const [open, setOpen] = useState(
    () => !!history.state?.foyer || new URLSearchParams(location.search).get('onglet') === 'foyer',
  );
  useEffect(() => {
    const onPop = () => setOpen(!!history.state?.foyer);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  return {
    open,
    show() {
      history.pushState({ foyer: true }, '');
      setOpen(true);
    },
    close() {
      if (history.state?.foyer) history.back();
      setOpen(false);
    },
  };
}

export default function App() {
  const { loading, session, household } = useSession();
  const [tab, setTab] = useState<TabId>(initialTab);
  const foyer = useFoyerScreen();

  useEffect(() => {
    localStorage.setItem('foyer:onglet', tab);
  }, [tab]);

  if (!configured)
    return (
      <div className="center-page">
        <p className="notice">Configuration manquante : renseignez VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY.</p>
      </div>
    );
  if (loading) return <div className="center-page spinner" />;
  if (!session) return <Connexion />;
  if (!household) return <Bienvenue />;

  return (
    <div className="app">
      <main className="content">
        {foyer.open ? (
          <>
            <button className="settings-btn" aria-label="Fermer" onClick={foyer.close}>
              ✕
            </button>
            <Foyer />
          </>
        ) : (
          <>
            <button className="settings-btn" aria-label="Foyer et réglages" onClick={foyer.show}>
              ⚙️
            </button>
            {tab === 'courses' && <Courses />}
            {tab === 'taches' && <Taches />}
            {tab === 'depenses' && <Depenses />}
            {tab === 'valise' && <Valise />}
          </>
        )}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={!foyer.open && tab === t.id ? 'active' : ''}
            onClick={() => {
              if (foyer.open) foyer.close();
              setTab(t.id);
            }}
          >
            <span className="tab-icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
