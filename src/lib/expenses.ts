export type ExpenseCategory =
  | 'logement'
  | 'energie'
  | 'telecom'
  | 'assurance'
  | 'abonnement'
  | 'transport'
  | 'banque'
  | 'credit'
  | 'autre';

export type Frequency = 'mensuel' | 'trimestriel' | 'annuel';

export type Expense = {
  id: string;
  household_id: string;
  name: string;
  provider: string | null;
  category: ExpenseCategory;
  amount: number;
  frequency: Frequency;
  paid_by: string | null; // null = compte commun
  contract_end: string | null; // AAAA-MM-JJ
  notes: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string; emoji: string }[] = [
  { value: 'logement', label: 'Logement', emoji: '🏠' },
  { value: 'energie', label: 'Énergie', emoji: '⚡' },
  { value: 'telecom', label: 'Box & mobiles', emoji: '📱' },
  { value: 'assurance', label: 'Assurances', emoji: '🛡️' },
  { value: 'abonnement', label: 'Abonnements', emoji: '🎬' },
  { value: 'transport', label: 'Transport', emoji: '🚗' },
  { value: 'banque', label: 'Banque', emoji: '🏦' },
  { value: 'credit', label: 'Crédits', emoji: '💳' },
  { value: 'autre', label: 'Autre', emoji: '📦' },
];

export const FREQUENCIES: { value: Frequency; label: string; perMonth: number }[] = [
  { value: 'mensuel', label: 'Mensuel', perMonth: 1 },
  { value: 'trimestriel', label: 'Trimestriel', perMonth: 1 / 3 },
  { value: 'annuel', label: 'Annuel', perMonth: 1 / 12 },
];

export const monthly = (e: Pick<Expense, 'amount' | 'frequency'>) =>
  Number(e.amount) * (FREQUENCIES.find((f) => f.value === e.frequency)?.perMonth ?? 1);

export const euros = (n: number, digits = 0) =>
  n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: digits, minimumFractionDigits: digits });

export type Tip = { level: 'action' | 'idee'; text: string; link?: { label: string; url: string } };

const daysUntil = (d: string) => Math.ceil((new Date(d + 'T00:00:00').getTime() - Date.now()) / 86_400_000);

/**
 * Pistes d'économies, par règles simples (pas de prix de marché inventés).
 * `all` = toutes les dépenses du foyer, pour repérer doublons et regroupements.
 */
export function tipsFor(e: Expense, all: Expense[]): Tip[] {
  const tips: Tip[] = [];
  const same = all.filter((x) => x.category === e.category && x.id !== e.id);

  // Règles communes
  if (e.contract_end) {
    const d = daysUntil(e.contract_end);
    if (d >= 0 && d <= 60)
      tips.push({ level: 'action', text: `Fin d'engagement dans ${d} jour(s) : c'est le moment de comparer et de demander un geste commercial, l'opérateur a intérêt à vous garder.` });
    else if (d < 0)
      tips.push({ level: 'action', text: "Vous n'êtes plus engagé : vous pouvez changer d'offre ou de fournisseur sans frais." });
  }
  const reviewedRecently = !!e.reviewed_at && daysUntil(e.reviewed_at) >= -365;
  if (!reviewedRecently)
    tips.push({ level: 'idee', text: "Pas de point fait depuis plus d'un an : les offres changent souvent, une comparaison rapide vaut le coup." });
  const urgent = tips.length; // les pistes ci-dessus dépendent de la situation réelle
  if (e.frequency === 'mensuel' && ['assurance', 'abonnement'].includes(e.category))
    tips.push({ level: 'idee', text: 'Le paiement annuel est souvent moins cher que le mensuel : demandez le tarif.' });

  switch (e.category) {
    case 'energie':
      tips.push({
        level: 'action',
        text: "Comparez les offres avec le comparateur officiel et gratuit du Médiateur national de l'énergie.",
        link: { label: 'energie-info.fr', url: 'https://comparateur.energie-info.fr' },
      });
      tips.push({ level: 'idee', text: "Vérifiez la puissance souscrite (kVA) : trop haute, vous payez un abonnement plus cher pour rien." });
      tips.push({ level: 'idee', text: "L'option heures creuses n'est rentable que si une bonne part de la consommation y est décalée (ballon d'eau chaude, lave-linge…)." });
      break;
    case 'telecom': {
      const providers = new Set([e, ...same].map((x) => (x.provider ?? '').trim().toLowerCase()).filter(Boolean));
      if (same.length > 0 && providers.size > 1)
        tips.push({ level: 'action', text: 'Box et mobiles chez des opérateurs différents : regrouper chez un seul donne souvent droit à une remise « foyer ».' });
      tips.push({ level: 'idee', text: "Comparez votre consommation réelle (Go utilisés) au forfait : un forfait sans engagement plus petit suffit souvent." });
      tips.push({ level: 'idee', text: 'Votre box inclut peut-être déjà des services payés à part (streaming, cloud, presse).' });
      break;
    }
    case 'assurance':
      tips.push({ level: 'action', text: "Auto, habitation : après un an de contrat, vous pouvez résilier à tout moment (loi Hamon), le nouvel assureur s'occupe de tout." });
      tips.push({ level: 'idee', text: "Vérifiez les doublons : la carte bancaire couvre souvent l'annulation de voyage ou la location de voiture, l'assurance habitation couvre parfois la responsabilité civile scolaire." });
      if (same.length >= 2)
        tips.push({ level: 'idee', text: 'Plusieurs contrats chez des assureurs différents : un regroupement ouvre souvent droit à une remise multi-contrats.' });
      break;
    case 'abonnement':
      if (same.length >= 2)
        tips.push({ level: 'action', text: `${same.length + 1} abonnements : alternez-les (un ou deux à la fois selon ce que vous regardez) plutôt que de tout garder toute l'année.` });
      tips.push({ level: 'idee', text: 'Les abonnements en ligne doivent pouvoir se résilier « en 3 clics » depuis le site, sans justification.' });
      tips.push({ level: 'idee', text: 'Vérifiez les offres famille ou incluses avec la box ou le mobile.' });
      break;
    case 'transport':
      tips.push({ level: 'action', text: "L'employeur rembourse obligatoirement au moins 50 % de l'abonnement de transports en commun domicile-travail." });
      tips.push({ level: 'idee', text: 'Assurance auto : la loi Hamon permet aussi de changer après un an, et un kilométrage annuel bas peut faire baisser la prime.' });
      break;
    case 'banque':
      tips.push({ level: 'idee', text: 'Comparez les frais de tenue de compte et de carte : les banques en ligne en facturent souvent peu ou pas.' });
      tips.push({ level: 'idee', text: 'Un compte joint unique pour les dépenses communes évite des virements et parfois des frais en double.' });
      break;
    case 'credit':
      tips.push({ level: 'action', text: "Assurance emprunteur : elle peut être changée à tout moment (loi Lemoine), c'est souvent l'économie la plus importante sur un crédit immobilier." });
      tips.push({ level: 'idee', text: "Si les taux ont baissé depuis la signature, une renégociation ou un rachat peut être intéressant : demandez une simulation à votre banque." });
      break;
    case 'logement':
      tips.push({ level: 'idee', text: 'Vérifiez votre éligibilité aux aides (APL, chèque énergie) sur les simulateurs officiels.' });
      break;
  }
  // Une fois le point fait (moins d'un an), les conseils généraux ne sont plus signalés comme « à faire ».
  if (reviewedRecently) return tips.map((t, i) => (i >= urgent ? { ...t, level: 'idee' as const } : t));
  return tips;
}
