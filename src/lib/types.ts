export type Household = { id: string; name: string; invite_code: string };

export type Member = { household_id: string; user_id: string; display_name: string };

/** Élément à cocher : article de courses ou affaire à mettre dans la valise. */
export type ChecklistItem = {
  id: string;
  household_id: string;
  name: string;
  quantity: string | null;
  checked: boolean;
  created_by: string | null;
  created_at: string;
  checked_at: string | null;
  /** Courses seulement : article rangé dans « Moins habituels ». */
  occasional?: boolean;
};

export type TaskCategory = 'admin' | 'maison' | 'sante' | 'autre';

export type Task = {
  id: string;
  household_id: string;
  title: string;
  notes: string | null;
  category: TaskCategory;
  assigned_to: string | null; // null = nous deux
  due_at: string | null;
  remind_days_before: number | null;
  done: boolean;
  done_at: string | null;
  created_by: string | null;
  created_at: string;
};

export const CATEGORIES: { value: TaskCategory; label: string; emoji: string }[] = [
  { value: 'admin', label: 'Administratif', emoji: '📄' },
  { value: 'maison', label: 'Maison', emoji: '🏠' },
  { value: 'sante', label: 'Santé', emoji: '🩺' },
  { value: 'autre', label: 'Autre', emoji: '📌' },
];

export const REMINDER_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Aucun' },
  { value: 0, label: 'Le jour même' },
  { value: 1, label: '1 jour avant' },
  { value: 3, label: '3 jours avant' },
  { value: 7, label: '1 semaine avant' },
  { value: 14, label: '2 semaines avant' },
  { value: 30, label: '1 mois avant' },
];
