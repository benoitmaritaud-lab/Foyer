import Checklist from '../components/Checklist';
import { packingStore } from '../lib/checklist';

export default function Valise() {
  return (
    <Checklist
      store={packingStore}
      title="Valise"
      placeholder="Ajouter une affaire…"
      todoLabel="À emporter"
      doneLabel="Dans la valise"
      empty="La liste est vide. Ajoutez ce qu'il ne faut pas oublier avant de partir 🧳"
      allDone="Tout est dans la valise, bon voyage 🧳"
      doneAction={{
        kind: 'uncheck',
        label: 'Tout décocher',
        confirm: 'Préparer un nouveau départ ? Toutes les affaires seront décochées et resteront dans la liste.',
      }}
    />
  );
}
