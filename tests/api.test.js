// Tests de la logique serveur, avec un faux stockage en mémoire.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  creerEvenement, lireOrganisateur, lireParticipant,
  marquerOuvert, enregistrerIdees, nettoyerIdees,
} from "../lib/api.js";

/** Imite le stockage Netlify Blobs avec une simple Map. */
function fauxStockage() {
  const donnees = new Map();
  return {
    donnees,
    async get(cle) {
      return donnees.has(cle) ? structuredClone(donnees.get(cle)) : null;
    },
    async setJSON(cle, valeur) {
      donnees.set(cle, structuredClone(valeur));
    },
  };
}

const FAMILLE = {
  nom: "Noël chez Mamie",
  participants: ["Alice", "Bob", "Chloé", "David", "Emma"],
  exclusions: [["Alice", "Bob"]],
};

async function preparer() {
  const store = fauxStockage();
  const creation = await creerEvenement(store, FAMILLE);
  assert.equal(creation.statut, 200);
  const orga = await lireOrganisateur(store, creation.donnees.cleOrganisateur);
  assert.equal(orga.statut, 200);
  return { store, cleOrga: creation.donnees.cleOrganisateur, participants: orga.donnees.participants };
}

test("créer un Secret Santa renvoie un lien organisateur", async () => {
  const { participants, cleOrga } = await preparer();
  assert.match(cleOrga, /^[A-Za-z0-9_-]{12}\.[A-Za-z0-9_-]{22}$/);
  assert.deepEqual(participants.map((p) => p.nom), FAMILLE.participants);
  // Chaque participant a sa propre clé, différente des autres
  assert.equal(new Set(participants.map((p) => p.cle)).size, 5);
});

test("l'organisateur ne reçoit jamais le tirage", async () => {
  const { store, cleOrga } = await preparer();
  const orga = await lireOrganisateur(store, cleOrga);
  const json = JSON.stringify(orga.donnees);
  assert.ok(!json.includes("tirage"));
  assert.ok(!json.includes("cible"));
});

test("chaque participant découvre une cible cohérente avec le tirage", async () => {
  const { store, participants } = await preparer();
  const cibles = [];
  for (const p of participants) {
    const r = await lireParticipant(store, p.cle);
    assert.equal(r.statut, 200);
    assert.equal(r.donnees.moi.nom, p.nom);
    assert.equal(r.donnees.evenement, "Noël chez Mamie");
    assert.notEqual(r.donnees.cible.nom, p.nom);
    cibles.push(r.donnees.cible.nom);
  }
  // Tout le monde reçoit exactement un cadeau
  assert.deepEqual(cibles.sort(), [...FAMILLE.participants].sort());
});

test("l'exclusion Alice / Bob est respectée", async () => {
  for (let i = 0; i < 50; i++) {
    const { store, participants } = await preparer();
    const alice = await lireParticipant(store, participants[0].cle);
    const bob = await lireParticipant(store, participants[1].cle);
    assert.notEqual(alice.donnees.cible.nom, "Bob");
    assert.notEqual(bob.donnees.cible.nom, "Alice");
  }
});

test("les idées d'une personne sont visibles par celle qui lui offre", async () => {
  const { store, participants } = await preparer();
  const alice = participants[0];
  const r = await enregistrerIdees(store, alice.cle, [
    { texte: "Un livre de cuisine", lien: "" },
    { texte: "Des chaussettes", lien: "www.exemple.fr/chaussettes" },
    { texte: "   ", lien: "" },
  ]);
  assert.equal(r.statut, 200);
  assert.equal(r.donnees.idees.length, 2);
  assert.equal(r.donnees.idees[1].lien, "https://www.exemple.fr/chaussettes");

  // On cherche qui offre à Alice
  for (const p of participants) {
    const vue = await lireParticipant(store, p.cle);
    if (vue.donnees.cible.nom === "Alice") {
      assert.deepEqual(vue.donnees.cible.idees.map((i) => i.texte), ["Un livre de cuisine", "Des chaussettes"]);
      return;
    }
  }
  assert.fail("personne n'offre à Alice");
});

test("l'organisateur voit qui a ouvert son lien et combien d'idées sont notées", async () => {
  const { store, cleOrga, participants } = await preparer();
  await marquerOuvert(store, participants[2].cle);
  await enregistrerIdees(store, participants[2].cle, [{ texte: "Un puzzle" }]);
  const orga = await lireOrganisateur(store, cleOrga);
  const chloe = orga.donnees.participants.find((p) => p.nom === "Chloé");
  assert.equal(chloe.aOuvert, true);
  assert.equal(chloe.nombreIdees, 1);
  assert.equal(orga.donnees.participants[0].aOuvert, false);
});

test("ouvrir son lien deux fois garde la première date", async () => {
  const { store, participants } = await preparer();
  await marquerOuvert(store, participants[0].cle);
  const cle = [...store.donnees.keys()].find((k) => k.startsWith("profils/"));
  const premiere = store.donnees.get(cle).ouvertLe;
  await new Promise((r) => setTimeout(r, 5));
  await marquerOuvert(store, participants[0].cle);
  assert.equal(store.donnees.get(cle).ouvertLe, premiere);
});

test("une clé fausse, tronquée ou vide est refusée", async () => {
  const { store, cleOrga, participants } = await preparer();
  const vraie = participants[0].cle;
  for (const mauvaise of [vraie.slice(0, -1), vraie + "x", "", null, "abc", "../../etc.x", cleOrga]) {
    const r = await lireParticipant(store, mauvaise);
    assert.equal(r.statut, 404, `clé acceptée à tort : ${mauvaise}`);
  }
  // Une clé participant n'ouvre pas la page organisateur
  assert.equal((await lireOrganisateur(store, vraie)).statut, 404);
});

test("un tirage impossible renvoie un message clair", async () => {
  const r = await creerEvenement(fauxStockage(), {
    participants: ["Alice", "Bob", "Chloé"],
    exclusions: [["Alice", "Bob"]],
  });
  assert.equal(r.statut, 400);
  assert.match(r.donnees.erreur, /Aucun tirage possible/);
});

test("les prénoms vides sont ignorés et les données invalides refusées", async () => {
  const store = fauxStockage();
  const r = await creerEvenement(store, { participants: ["Alice", "", "Bob", "  ", "Chloé"] });
  assert.equal(r.statut, 200);
  assert.equal((await creerEvenement(store, null)).statut, 400);
  assert.equal((await creerEvenement(store, { participants: "Alice" })).statut, 400);
  assert.equal((await creerEvenement(store, { participants: ["A", "B", "C"], exclusions: [["A"]] })).statut, 400);
});

test("nettoyerIdees refuse les liens dangereux ou invalides", () => {
  assert.throws(() => nettoyerIdees([{ texte: "x", lien: "javascript:alert(1)" }]), /pas une adresse web valide/);
  assert.throws(() => nettoyerIdees([{ texte: "x", lien: "pas un lien" }]), /pas une adresse web valide/);
  assert.throws(() => nettoyerIdees("n'importe quoi"), /mal formée/);
  assert.throws(() => nettoyerIdees(Array.from({ length: 16 }, () => ({ texte: "idée" }))), /15 idées maximum/);
  assert.deepEqual(nettoyerIdees([{ lien: "https://exemple.fr" }]), [{ texte: "Voir le lien", lien: "https://exemple.fr/" }]);
});
