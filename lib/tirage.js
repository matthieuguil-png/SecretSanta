// ============================================================
//  tirage.js — Le cœur du Secret Santa : le tirage au sort
// ============================================================
//
// Entrée :
//   participants : ["Alice", "Bob", "Chloé", "David"]
//   exclusions   : [["Alice", "Bob"]]   → Alice et Bob ne peuvent pas se tirer
//                                         (dans un sens comme dans l'autre)
//
// Sortie :
//   { Alice: "Chloé", Bob: "David", Chloé: "Bob", David: "Alice" }
//   → « Alice offre un cadeau à Chloé », etc.
//
// Règles garanties :
//   1. chacun offre exactement un cadeau, et en reçoit exactement un ;
//   2. personne ne se tire soi-même ;
//   3. les exclusions sont respectées.
// ============================================================

/**
 * Mélange un tableau, comme on secoue les papiers dans un chapeau.
 * Algorithme de Fisher-Yates : on parcourt le tableau de la fin vers le début
 * et on échange chaque case avec une case choisie au hasard avant elle.
 * Chaque ordre possible a exactement la même probabilité de sortir.
 * On travaille sur une copie pour ne pas modifier le tableau d'origine.
 */
function melanger(tableau) {
  const copie = [...tableau];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]]; // échange des deux cases
  }
  return copie;
}

/**
 * Fait le tirage au sort.
 * Lance une erreur (avec un message lisible en français) si c'est impossible.
 */
export function tirerAuSort(participants, exclusions = []) {
  // ---------- 1. Vérifier les données ----------
  const noms = participants.map((nom) => String(nom).trim());

  if (noms.length < 3) {
    throw new Error("Il faut au moins 3 participants pour garder la surprise.");
  }

  const dejaVus = new Set();
  for (const nom of noms) {
    if (nom === "") {
      throw new Error("Un des participants n'a pas de prénom.");
    }
    const cle = nom.toLowerCase(); // « alice » et « Alice » = même personne
    if (dejaVus.has(cle)) {
      throw new Error(`Le prénom « ${nom} » apparaît deux fois.`);
    }
    dejaVus.add(cle);
  }

  // ---------- 2. Qui ne peut PAS offrir à qui ? ----------
  // Pour chaque personne, un Set (ensemble) des receveurs interdits.
  // Au départ, chacun s'interdit lui-même.
  const interdits = new Map();
  for (const nom of noms) {
    interdits.set(nom, new Set([nom]));
  }

  for (const paire of exclusions) {
    const [a, b] = paire.map((nom) => String(nom).trim());
    if (!interdits.has(a) || !interdits.has(b)) {
      throw new Error(`Exclusion « ${a} / ${b} » : ce prénom n'est pas dans la liste.`);
    }
    if (a === b) {
      throw new Error(`Exclusion « ${a} / ${b} » : il faut deux personnes différentes.`);
    }
    // L'exclusion marche dans les deux sens.
    interdits.get(a).add(b);
    interdits.get(b).add(a);
  }

  // ---------- 3. Qui PEUT offrir à qui ? ----------
  const possibles = new Map();
  for (const nom of noms) {
    const liste = noms.filter((receveur) => !interdits.get(nom).has(receveur));
    if (liste.length === 0) {
      throw new Error(`${nom} ne peut offrir de cadeau à personne : retirez une de ses exclusions.`);
    }
    possibles.set(nom, liste);
  }

  // ---------- 4. Le tirage, avec « retour en arrière » ----------
  // On prend les donneurs un par un (dans un ordre au hasard).
  // Pour chacun, on essaie un receveur au hasard parmi ceux encore libres.
  // Si plus loin quelqu'un se retrouve coincé (plus aucun receveur libre),
  // on revient en arrière et on essaie un autre choix.
  // Avantage : si une solution existe, on la trouve forcément ;
  // et si aucune n'existe, on le sait avec certitude.
  const donneurs = melanger(noms);
  const resultat = new Map();   // donneur → receveur
  const dejaPris = new Set();   // receveurs déjà attribués

  // Garde-fou : avec beaucoup de monde et des exclusions très tordues,
  // la recherche pourrait durer longtemps. On s'arrête au-delà d'un certain nombre d'essais.
  let essais = 0;
  const ESSAIS_MAX = 200_000;

  function attribuer(index) {
    // Tous les donneurs ont un receveur : c'est gagné !
    if (index === donneurs.length) return true;

    if (++essais > ESSAIS_MAX) {
      throw new Error("Trop d'exclusions pour trouver un tirage : essayez d'en retirer quelques-unes.");
    }

    const donneur = donneurs[index];
    for (const receveur of melanger(possibles.get(donneur))) {
      if (dejaPris.has(receveur)) continue; // déjà tiré par quelqu'un d'autre

      // On essaie ce choix…
      resultat.set(donneur, receveur);
      dejaPris.add(receveur);

      // …et on passe au donneur suivant.
      if (attribuer(index + 1)) return true;

      // Ça n'a pas marché plus loin : on annule ce choix et on essaie le suivant.
      resultat.delete(donneur);
      dejaPris.delete(receveur);
    }
    return false; // aucun choix ne marche pour ce donneur
  }

  if (!attribuer(0)) {
    throw new Error("Aucun tirage possible avec ces exclusions : essayez d'en retirer une.");
  }

  // On renvoie un objet simple { donneur: receveur }, facile à enregistrer en JSON.
  return Object.fromEntries(resultat);
}
