import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

export default function Connexion() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (password.length < 6) return setMsg('Mot de passe : 6 caractères minimum.');
    setBusy(true);
    const creds = { email: email.trim().toLowerCase(), password };
    const { data, error } =
      mode === 'login'
        ? await supabase.auth.signInWithPassword(creds)
        : await supabase.auth.signUp({ ...creds, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
    setBusy(false);
    if (error) setMsg(traduire(error.message));
    else if (mode === 'signup' && !data.session) {
      setMsg('Compte créé : cliquez sur le lien reçu par e-mail, puis connectez-vous.');
      setMode('login');
    }
  }

  return (
    <div className="center-page">
      <div className="logo">🏡</div>
      <h1 className="title">Notre foyer</h1>
      <p className="muted center">Courses et tâches partagées, en temps réel.</p>
      <form className="stack" onSubmit={submit}>
        <input
          className="input"
          type="email"
          autoComplete="email"
          placeholder="E-mail"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className="input"
          type="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          placeholder="Mot de passe"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {msg ? <p className="notice">{msg}</p> : null}
        <button className="btn primary" disabled={busy}>
          {busy ? '…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
        </button>
        <button type="button" className="btn secondary" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'Pas encore de compte ? Inscription' : "J'ai déjà un compte"}
        </button>
      </form>
    </div>
  );
}

function traduire(m: string) {
  if (/invalid login/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/already registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail.';
  if (/not confirmed/i.test(m)) return "Confirmez d'abord votre e-mail (lien reçu par mail).";
  if (/fetch/i.test(m)) return 'Pas de connexion internet.';
  return m;
}
