import { useEffect, useState } from 'react';
import { configured } from './lib/supabase';
import { useSession } from './lib/session';
import Bienvenue from './pages/Bienvenue';
import Connexion from './pages/Connexion';
import Courses from './pages/Courses';
import Depenses from './pages/Depenses';
import Foyer from './pages/Foyer';
import Taches from './pages/Taches';

const TABS = [
  { id: 'courses', label: 'Courses', icon: '🛒' },
  { id: 'taches', label: 'Tâches', icon: '✅' },
  { id: 'depenses', label: 'Dépenses', icon: '💶' },
  { id: 'foyer', label: 'Foyer', icon: '🏡' },
] as const;
type TabId = (typeof TABS)[number]['id'];

function initialTab(): TabId {
  const t = new URLSearchParams(location.search).get('onglet');
  return (TABS.find((x) => x.id === t)?.id ?? localStorage.getItem('foyer:onglet') ?? 'courses') as TabId;
}

export default function App() {
  const { loading, session, household } = useSession();
  const [tab, setTab] = useState<TabId>(initialTab);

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
        {tab === 'courses' && <Courses />}
        {tab === 'taches' && <Taches />}
        {tab === 'depenses' && <Depenses />}
        {tab === 'foyer' && <Foyer />}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
            <span className="tab-icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
