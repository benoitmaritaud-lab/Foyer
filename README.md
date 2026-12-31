# 🏡 Notre foyer (appli web installable)

Une appli web qu'on ajoute à l'écran d'accueil de l'iPhone ou d'Android : elle s'ouvre en plein écran comme une vraie appli, sans App Store, sans frais Apple, et chaque mise à jour arrive toute seule.

- **Courses** : ajout au fil de l'eau, on coche/décoche en magasin (fonctionne même sans réseau, tout se synchronise au retour du réseau). Les articles achetés rejoignent les « Articles habituels », par ordre alphabétique : un appui les remet dans la liste suivante, ↓ les descend dans « Moins habituels », où ✕ les supprime un par un.
- **Valise** : ce qu'il faut emporter en week-end ou en vacances, sur le même principe que les courses. « Tout décocher » garde la liste pour le départ suivant.
- **Tâches** : administratif, maison, santé… affectées à l'un, à l'autre ou aux deux, avec échéance et rappel par notification (le jour même → 1 mois avant).
- **Dépenses** : forfaits, énergie, assurances, abonnements, crédits… total mensuel/annuel, répartition, et **pistes d'économies** pour chaque dépense (fin d'engagement, regroupement d'opérateurs, loi Hamon, loi Lemoine, comparateur officiel de l'énergie, abonnements en doublon…). Bouton pour créer une tâche de rappel avant une fin d'engagement.
- **Foyer** (bouton ⚙️ en haut de chaque écran) : membres, lien d'invitation, activation des notifications, déconnexion.

Technique : React + Vite (site statique publié par GitHub Pages) et Supabase (comptes, base de données, temps réel, fonction d'envoi des rappels). Tout tient dans les offres gratuites.

---

## 1. Base de données Supabase (10 min)

1. Créez un compte sur <https://supabase.com> → **New project** (région Paris).
2. **SQL Editor** → **New query** → collez tout [`supabase/schema.sql`](supabase/schema.sql) → **Run**. (Le script peut être relancé sans risque.)
3. Conseillé : **Authentication → Sign In / Providers → Email** → désactivez *Confirm email*. Sinon, mettez l'adresse de votre site dans **Authentication → URL Configuration → Site URL** pour que le lien de confirmation y ramène.
4. **Project Settings → API Keys** : notez l'**URL du projet** et la clé **publishable** (`sb_publishable_…`).

Base installée avant l'ajout de la valise : exécutez seulement [`supabase/valise.sql`](supabase/valise.sql).
Base installée avant les articles « Moins habituels » : exécutez seulement [`supabase/courses.sql`](supabase/courses.sql).

## 2. Mettre le site en ligne (GitHub Pages, gratuit)

Le dépôt contient un workflow (`.github/workflows/deploy.yml`) qui publie le site à chaque modification de la branche `main`.

1. Sur GitHub, dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
2. Onglet **Actions** : attendez que « Publier sur GitHub Pages » soit vert (1 à 2 min).
3. Le site est à l'adresse `https://<votre-compte>.github.io/notre-foyer/`.

L'adresse Supabase et la clé publique sont déjà dans `.env.production` (aucun secret dans le dépôt).

En local : `npm install` puis `npm run dev`.

## 3. Installer sur les téléphones

- **iPhone** : ouvrez l'adresse dans **Safari** → bouton **Partager** → **Sur l'écran d'accueil**. Ouvrez ensuite l'appli depuis l'icône.
- **Android** : ouvrez l'adresse dans **Chrome** → menu **⋮** → **Installer l'application** / **Ajouter à l'écran d'accueil**.

Chacun crée son compte. Le premier choisit **Créer notre foyer**, puis envoie le **lien d'invitation** (bouton ⚙️) à l'autre : le code est prérempli.

## 4. Rappels par notification (15 min)

Les rappels sont envoyés par le serveur toutes les 15 minutes, même si l'appli est fermée.

1. **Clés de notification (VAPID)** : sur un ordinateur avec Node.js, lancez `npx web-push generate-vapid-keys`. Vous obtenez une clé publique et une clé privée.
2. **Fonction d'envoi** : Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**, nommez-la exactement `send-reminders`, collez le contenu de [`supabase/functions/send-reminders/index.ts`](supabase/functions/send-reminders/index.ts) → **Deploy**. Dans ses **Settings**, **désactivez « Verify JWT »** (la fonction vérifie elle-même qui l'appelle).
   (Avec la CLI : `npx supabase functions deploy send-reminders --no-verify-jwt`.)
3. **Edge Functions → Secrets**, ajoutez :
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` : les clés de l'étape 1
   - `VAPID_SUBJECT` : `mailto:` suivi de votre e-mail
   - `CRON_SECRET` : une longue chaîne au hasard de votre choix
4. **Database → Extensions** : activez **pg_cron** et **pg_net**. Puis, dans le **SQL Editor**, exécutez [`supabase/cron.sql`](supabase/cron.sql) après y avoir remplacé `VOTRE-PROJET` et `VOTRE-SECRET`.
5. Mettez la clé publique dans `VITE_VAPID_PUBLIC_KEY` du fichier `.env.production` et poussez la modification : le site se republie tout seul.
6. Dans l'appli, bouton **⚙️** → **Activer les notifications** → **Envoyer une notification de test**.

Chacun reçoit les rappels des tâches qui lui sont affectées. Pour les tâches « nous deux », les deux sont prévenus. Le rappel arrive N jours avant l'échéance, à la même heure (à 15 minutes près). Si on modifie l'échéance, le délai ou la personne, le rappel est reprogrammé.

> Sur iPhone, les notifications web demandent iOS 16.4 ou plus récent et ne marchent que depuis l'icône de l'écran d'accueil (pas dans un onglet Safari).

---

## Organisation du code

```
supabase/valise.sql                       liste de la valise (mise à jour d'une base existante)
supabase/schema.sql                       tables, sécurité par foyer, invitation, dépenses, notifications
supabase/functions/send-reminders/        envoi des rappels (+ notification de test)
supabase/cron.sql                         planification toutes les 15 min
public/manifest.webmanifest, public/sw.js installation sur l'écran d'accueil, hors-ligne, notifications
src/App.tsx                               connexion → foyer → onglets
src/pages/                                Courses, Tâches (+ éditeur), Dépenses (+ éditeur), Valise, Foyer
src/lib/checklist.ts                      listes à cocher hors ligne : courses, valise (boîte d'envoi)
src/lib/expenses.ts                       calculs et règles des pistes d'économies
src/lib/push.ts                           abonnement aux notifications
```
