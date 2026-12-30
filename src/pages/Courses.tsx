import Checklist from '../components/Checklist';
import { shoppingStore } from '../lib/checklist';

export default function Courses() {
  return (
    <Checklist
      store={shoppingStore}
      title="Courses"
      placeholder="Ajouter un article…"
      todoLabel="À acheter"
      doneLabel="Dans le caddie"
      empty="La liste est vide. Ajoutez un article dès que vous y pensez 🛒"
      doneAction={{
        kind: 'clear',
        label: 'Vider',
        confirm: 'Courses terminées ? Les articles cochés seront retirés de la liste.',
      }}
    />
  );
}
