import { supabase } from './supabase';

export type Contract = {
  id: string;
  household_id: string;
  expense_id: string;
  file_name: string;
  path: string;
  created_at: string;
};

const BUCKET = 'contrats';
export const ACCEPT = 'application/pdf,image/*';
const MAX_BYTES = 10 * 1024 * 1024; // même limite que le bucket (schema.sql)
const LINK_SECONDS = 60 * 60;

/** La table n'existe pas encore : le script supabase/contrats.sql n'a pas été exécuté. */
export const isMissingTable = (e: { code?: string }) => e.code === 'PGRST205' || e.code === '42P01';

const friendly = (message: string) => (/fetch/i.test(message) ? 'Pas de connexion internet.' : message);

/** Les photos de téléphone sont réduites : texte toujours lisible, fichier 5 à 10 fois plus léger. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // fond des PNG transparents
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('conversion'))), 'image/jpeg', 0.85),
  );
}

/** Envoie un contrat (PDF ou photo). Renvoie un message d'erreur, ou null si tout va bien. */
export async function uploadContract(file: File, householdId: string, expenseId: string): Promise<string | null> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  let body: Blob = file;
  if (!isPdf) {
    try {
      body = await shrinkPhoto(file);
    } catch {
      return `« ${file.name} » : format non reconnu, choisissez un PDF ou une photo.`;
    }
  }
  if (body.size > MAX_BYTES) return `« ${file.name} » dépasse 10 Mo.`;

  // Le dossier porte l'identifiant du foyer : c'est lui que vérifient les règles d'accès.
  const path = `${householdId}/${expenseId}/${crypto.randomUUID()}.${isPdf ? 'pdf' : 'jpg'}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, body, { contentType: isPdf ? 'application/pdf' : 'image/jpeg' });
  if (error) return friendly(error.message);

  const { error: rowError } = await supabase
    .from('contracts')
    .insert({ household_id: householdId, expense_id: expenseId, file_name: file.name, path });
  if (rowError) {
    await supabase.storage.from(BUCKET).remove([path]);
    return friendly(rowError.message);
  }
  return null;
}

/** Contrats d'une dépense, avec un lien de lecture valable une heure. */
export async function listContracts(expenseId: string) {
  const { data, error } = await supabase.from('contracts').select('*').eq('expense_id', expenseId).order('created_at');
  if (error) return { contracts: [], urls: {} as Record<string, string>, error };
  const contracts = data as Contract[];
  const urls: Record<string, string> = {};
  if (contracts.length) {
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(
      contracts.map((c) => c.path),
      LINK_SECONDS,
    );
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  }
  return { contracts, urls, error: null };
}

export async function deleteContract(c: Contract): Promise<string | null> {
  const { error } = await supabase.storage.from(BUCKET).remove([c.path]);
  if (error) return friendly(error.message);
  const { error: rowError } = await supabase.from('contracts').delete().eq('id', c.id);
  return rowError ? friendly(rowError.message) : null;
}

/** À appeler avant de supprimer une dépense : sa suppression efface les lignes, mais pas les fichiers. */
export async function deleteContractFiles(expenseId: string): Promise<string | null> {
  const { data, error } = await supabase.from('contracts').select('path').eq('expense_id', expenseId);
  if (error) return isMissingTable(error) ? null : friendly(error.message);
  if (!data.length) return null;
  const { error: fileError } = await supabase.storage.from(BUCKET).remove(data.map((c) => c.path));
  return fileError ? friendly(fileError.message) : null;
}
