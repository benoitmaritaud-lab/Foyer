import Checklist from '../components/Checklist';
import { shoppingStore } from '../lib/checklist';

export default function Courses() {
  return (
    <Checklist
      store={shoppingStore}
      title="Courses"
      placeholder="Ajouter un article…"
      todoLabel="À acheter"
      doneLabel="Articles habituels"
      empty="La liste est vide. Ajoutez un article dès que vous y pensez 🛒"
      allDone="Tout est acheté 🛒 Touchez un article habituel pour le remettre dans la liste."
      occasionalLabel="Moins habituels"
    />
  );
}
