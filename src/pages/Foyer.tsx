import { useEffect, useState } from 'react';
import { disablePush, enablePush, isIOS, isStandalone, pushState, sendTestPush, type PushState } from '../lib/push';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';

export default function Foyer() {
  const { household, members, userId, session } = useSession();
  const [push, setPush] = useState<PushState | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const h = household!;
  const inviteUrl = `${location.origin}${location.pathname}?code=${h.invite_code}`;

  useEffect(() => {
    pushState().then(setPush).catch(() => setPush('unsupported'));
  }, []);

  async function share() {
    const text = `Rejoins notre foyer « ${h.name} » : ${inviteUrl} (code ${h.invite_code})`;
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else {
      await navigator.clipboard.writeText(text);
      setMsg('Lien copié ✅');
    }
  }

  async function togglePush() {
    setMsg(null);
    try {
      if (push === 'on') {
        await disablePush();
        setPush('off');
      } else setPush(await enablePush());
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function test() {
    setMsg('Envoi…');
    try {
      const r = await sendTestPush();
      setMsg(r.sent ? 'Notification envoyée, elle arrive dans quelques secondes.' : 'Aucun appareil abonné.');
    } catch (e) {
      setMsg(`Échec : ${(e as Error).message}`);
    }
  }

  return (
    <div className="page">
      <h1 className="h1 beside-btn">{h.name}</h1>

      <div className="card stack">
        <div className="label">Membres</div>
        {members.map((m) => (
          <div key={m.user_id} className="member">
            👤 {m.display_name}
            {m.user_id === userId ? ' (moi)' : ''}
          </div>
        ))}
        {members.length < 2 ? <p className="muted">Invitez votre conjoint(e) avec le lien ci-dessous.</p> : null}
      </div>

      <div className="card stack">
        <div className="label">Code d'invitation</div>
        <div className="code">{h.invite_code}</div>
        <p className="muted">Ouvrir le lien, créer un compte : le code est déjà rempli.</p>
        <button className="btn secondary" onClick={share}>
          Partager le lien d'invitation
        </button>
      </div>

      <div className="card stack">
        <div className="label">Rappels de tâches</div>
        {push === 'needs-install' ? (
          <p className="muted">
            Sur iPhone, ajoutez d'abord l'appli à l'écran d'accueil : bouton Partager <b>⎋</b> de Safari puis{' '}
            <b>« Sur l'écran d'accueil »</b>, et ouvrez-la depuis l'icône.
          </p>
        ) : push === 'unsupported' ? (
          <p className="muted">Ce navigateur ne gère pas les notifications. Essayez Chrome (Android) ou Safari (iPhone).</p>
        ) : push === 'not-configured' ? (
          <p className="muted">Les notifications ne sont pas encore configurées sur le serveur (voir le guide d'installation).</p>
        ) : push === 'denied' ? (
          <p className="muted">Notifications refusées : réactivez-les dans les réglages du téléphone pour cette appli.</p>
        ) : (
          <>
            <p className="muted">
              Vous recevrez sur cet appareil les rappels des tâches qui vous sont affectées ou affectées à « nous deux ».
            </p>
            <button className={push === 'on' ? 'btn secondary' : 'btn primary'} onClick={togglePush}>
              {push === 'on' ? 'Désactiver sur cet appareil' : 'Activer les notifications'}
            </button>
            {push === 'on' ? (
              <button className="btn secondary" onClick={test}>
                Envoyer une notification de test
              </button>
            ) : null}
          </>
        )}
        {msg ? <p className="notice">{msg}</p> : null}
      </div>

      {!isStandalone ? (
        <div className="card stack">
          <div className="label">Installer l'appli</div>
          <p className="muted">
            {isIOS
              ? "Safari → bouton Partager → « Sur l'écran d'accueil »."
              : 'Chrome → menu ⋮ → « Ajouter à l’écran d’accueil » (ou « Installer l’application »).'}
          </p>
        </div>
      ) : null}

      <div className="card stack">
        <div className="label">Compte</div>
        <p className="muted">{session?.user.email}</p>
        <button className="btn danger" onClick={() => supabase.auth.signOut()}>
          Se déconnecter
        </button>
      </div>
    </div>
  );
}
