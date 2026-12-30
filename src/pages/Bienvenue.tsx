import { useState, type FormEvent } from 'react';
import { Chips, Field } from '../components/ui';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';

export default function Bienvenue() {
  const { refreshHousehold } = useSession();
  const [mode, setMode] = useState<'create' | 'join'>(() =>
    new URLSearchParams(location.search).get('code') ? 'join' : 'create',
  );
  const [displayName, setDisplayName] = useState('');
  const [houseName, setHouseName] = useState('');
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('code') ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } =
      mode === 'create'
        ? await supabase.rpc('create_household', { p_name: houseName, p_display_name: displayName })
        : await supabase.rpc('join_household', { p_code: code, p_display_name: displayName });
    history.replaceState(null, '', location.pathname);
    // Même en cas d'erreur (ex. double appui), on recharge : si le foyer existe déjà, on y entre.
    await refreshHousehold();
    setBusy(false);
    if (error && !/household_members_user_id_key/.test(error.message)) setMsg(error.message);
  }

  return (
    <div className="center-page">
      <h1 className="title">Bienvenue 👋</h1>
      <p className="muted">
        L'un de vous crée le foyer, l'autre le rejoint avec le code d'invitation affiché dans l'écran Foyer (bouton ⚙️ en haut).
      </p>
      <Chips
        options={[
          { value: 'create' as const, label: 'Créer notre foyer' },
          { value: 'join' as const, label: "J'ai un code" },
        ]}
        value={mode}
        onChange={setMode}
      />
      <form className="stack" onSubmit={submit}>
        <Field label="Votre prénom">
          <input className="input" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </Field>
        {mode === 'create' ? (
          <Field label="Nom du foyer">
            <input className="input" placeholder="La maison" value={houseName} onChange={(e) => setHouseName(e.target.value)} />
          </Field>
        ) : (
          <Field label="Code d'invitation">
            <input
              className="input code-input"
              required
              minLength={4}
              placeholder="ABC123"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </Field>
        )}
        {msg ? <p className="notice">{msg}</p> : null}
        <button className="btn primary" disabled={busy}>
          {mode === 'create' ? 'Créer le foyer' : 'Rejoindre'}
        </button>
        <button type="button" className="btn secondary" onClick={() => supabase.auth.signOut()}>
          Se déconnecter
        </button>
      </form>
    </div>
  );
}
