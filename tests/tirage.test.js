// Tests du tirage au sort.
// Lancer avec :  npm test
//
// Le tirage étant aléatoire, on le répète de nombreuses fois
// et on vérifie à chaque fois que les règles sont respectées.

import { test } from "node:test";
import assert from "node:assert/strict";
import { tirerAuSort } from "../lib/tirage.js";

const FAMILLE = ["Alice", "Bob", "Chloé", "David", "Emma", "Farid"];
const COUPLES = [["Alice", "Bob"], ["Chloé", "David"]];

// Vérifie les 3 règles d'or sur un résultat de tirage.
function verifierTirage(resultat, participants, exclusions = []) {
  const donneurs = Object.keys(resultat);
  const receveurs = Object.values(resultat);

  // Règle 1 : chacun offre une fois et reçoit une fois.
  assert.deepEqual([...donneurs].sort(), [...participants].sort());
  assert.deepEqual([...receveurs].sort(), [...participants].sort());

  // Règle 2 : personne ne se tire soi-même.
  for (const [donneur, receveur] of Object.entries(resultat)) {
    assert.notEqual(donneur, receveur, `${donneur} s'est tiré lui-même !`);
  }

  // Règle 3 : les exclusions sont respectées, dans les deux sens.
  for (const [a, b] of exclusions) {
    assert.notEqual(resultat[a], b, `${a} a tiré ${b} malgré l'exclusion`);
    assert.notEqual(resultat[b], a, `${b} a tiré ${a} malgré l'exclusion`);
  }
}

test("un tirage simple respecte les règles (répété 500 fois)", () => {
  for (let i = 0; i < 500; i++) {
    verifierTirage(tirerAuSort(FAMILLE), FAMILLE);
  }
});

test("les couples ne se tirent jamais (répété 500 fois)", () => {
  for (let i = 0; i < 500; i++) {
    verifierTirage(tirerAuSort(FAMILLE, COUPLES), FAMILLE, COUPLES);
  }
});

test("le tirage est bien aléatoire (plusieurs résultats différents)", () => {
  const resultats = new Set();
  for (let i = 0; i < 200; i++) {
    resultats.add(JSON.stringify(tirerAuSort(FAMILLE)));
  }
  assert.ok(resultats.size > 50, `seulement ${resultats.size} tirages différents`);
});

test("les espaces autour des prénoms sont ignorés", () => {
  const resultat = tirerAuSort(["  Alice", "Bob  ", " Chloé ", "David"], [[" Alice ", "Bob"]]);
  verifierTirage(resultat, ["Alice", "Bob", "Chloé", "David"], [["Alice", "Bob"]]);
});

test("3 personnes dont un couple : impossible (les 2 devraient offrir à la 3e)", () => {
  assert.throws(
    () => tirerAuSort(["Alice", "Bob", "Chloé"], [["Alice", "Bob"]]),
    /Aucun tirage possible/
  );
});

test("erreur si moins de 3 participants", () => {
  assert.throws(() => tirerAuSort(["Alice", "Bob"]), /au moins 3/);
});

test("erreur si un prénom est en double (même avec une majuscule différente)", () => {
  assert.throws(() => tirerAuSort(["Alice", "Bob", "alice"]), /deux fois/);
});

test("erreur si un prénom est vide", () => {
  assert.throws(() => tirerAuSort(["Alice", "Bob", "  "]), /pas de prénom/);
});

test("erreur si une exclusion cite un inconnu", () => {
  assert.throws(() => tirerAuSort(FAMILLE, [["Alice", "Zoé"]]), /pas dans la liste/);
});

test("erreur si quelqu'un est exclu de tout le monde", () => {
  // Alice ne peut offrir ni à Bob ni à Chloé : elle est bloquée.
  assert.throws(
    () => tirerAuSort(["Alice", "Bob", "Chloé"], [["Alice", "Bob"], ["Alice", "Chloé"]]),
    /Alice ne peut offrir/
  );
});

test("erreur si le tirage est impossible même si chacun a une option", () => {
  // Alice, Bob et Chloé s'excluent entre eux : ils ne peuvent offrir qu'à David…
  // mais David ne peut recevoir qu'un seul cadeau !
  const exclusions = [["Alice", "Bob"], ["Alice", "Chloé"], ["Bob", "Chloé"]];
  assert.throws(
    () => tirerAuSort(["Alice", "Bob", "Chloé", "David"], exclusions),
    /Aucun tirage possible/
  );
});
