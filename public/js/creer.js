// Page d'accueil : l'organisateur saisit les prénoms et les exclusions, puis lance le tirage.
import { api, memoire, el } from "./commun.js";

const champEvenement = document.querySelector("#nom-evenement");
const listeParticipants = document.querySelector("#participants");
const selectA = document.querySelector("#exclusion-a");
const selectB = document.querySelector("#exclusion-b");
const listeExclusions = document.querySelector("#exclusions");
const messageErreur = document.querySelector("#erreur");
const boutonTirage = document.querySelector("#lancer");

const MEMOIRE_ORGA = "secret-santa:organisateur";

// Chaque ligne de participant a un identifiant interne : ainsi, si on corrige
// l'orthographe d'un prénom, ses exclusions sont conservées.
let compteur = 0;
let exclusions = []; // [{ a: idLigne, b: idLigne }]

const lignes = () => [...listeParticipants.querySelectorAll(".ligne")];
const nomDe = (id) => listeParticipants.querySelector(`[data-id="${id}"] input`)?.value.trim() ?? "";
const participantsRemplis = () =>
  lignes()
    .map((ligne) => ({ id: ligne.dataset.id, nom: ligne.querySelector("input").value.trim() }))
    .filter((p) => p.nom);

function afficherErreur(message) {
  messageErreur.textContent = message;
}

// ---------- Participants ----------

function ajouterParticipant({ focus = false } = {}) {
  const id = String(++compteur);
  const champ = el("input", {
    className: "champ champ-nom",
    type: "text",
    maxLength: 40,
    autocomplete: "off",
    spellcheck: false,
  });
  const retirer = el("button", { type: "button", className: "bouton bouton-icone", textContent: "×" });
  const ligne = el("div", { className: "ligne" }, champ, retirer);
  ligne.dataset.id = id;

  champ.addEventListener("input", () => {
    afficherErreur("");
    majExclusions();
  });

  champ.addEventListener("keydown", (evenement) => {
    if (evenement.key !== "Enter") return;
    evenement.preventDefault();
    const toutes = lignes();
    const suivante = toutes[toutes.indexOf(ligne) + 1];
    if (suivante) suivante.querySelector("input").focus();
    else if (champ.value.trim()) ajouterParticipant({ focus: true });
  });

  retirer.addEventListener("click", () => {
    const voisine = ligne.nextElementSibling ?? ligne.previousElementSibling;
    ligne.remove();
    exclusions = exclusions.filter((x) => x.a !== id && x.b !== id);
    numeroter();
    majExclusions();
    voisine?.querySelector("input")?.focus();
  });

  listeParticipants.append(ligne);
  numeroter();
  majExclusions();
  if (focus) champ.focus();
}

function numeroter() {
  lignes().forEach((ligne, index) => {
    const champ = ligne.querySelector("input");
    champ.placeholder = `Prénom ${index + 1}`;
    champ.setAttribute("aria-label", `Participant ${index + 1}`);
    ligne.querySelector("button").setAttribute("aria-label", `Retirer le participant ${index + 1}`);
  });
}

document.querySelector("#ajouter-participant").addEventListener("click", () => ajouterParticipant({ focus: true }));

// ---------- Exclusions ----------

function remplirSelect(select, participants) {
  const avant = select.value;
  select.replaceChildren(
    el("option", { value: "", textContent: "Choisir…" }),
    ...participants.map((p) => el("option", { value: p.id, textContent: p.nom }))
  );
  if (participants.some((p) => p.id === avant)) select.value = avant;
}

function majExclusions() {
  const participants = participantsRemplis();
  remplirSelect(selectA, participants);
  remplirSelect(selectB, participants);

  listeExclusions.replaceChildren(
    ...exclusions.map((exclusion) => {
      const retirer = el("button", { type: "button", className: "bouton-lien", textContent: "Retirer" });
      retirer.addEventListener("click", () => {
        exclusions = exclusions.filter((x) => x !== exclusion);
        majExclusions();
      });
      return el(
        "li",
        {},
        el("span", {},
          el("span", { className: "nom-ecrit", textContent: nomDe(exclusion.a) || "?" }),
          " et ",
          el("span", { className: "nom-ecrit", textContent: nomDe(exclusion.b) || "?" })
        ),
        retirer
      );
    })
  );
}

document.querySelector("#ajouter-exclusion").addEventListener("click", () => {
  const a = selectA.value;
  const b = selectB.value;
  if (!a || !b) return afficherErreur("Choisissez deux personnes pour créer une exclusion.");
  if (a === b) return afficherErreur("Choisissez deux personnes différentes.");
  const existe = exclusions.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  if (!existe) exclusions.push({ a, b });
  afficherErreur("");
  selectA.value = "";
  selectB.value = "";
  majExclusions();
});

// ---------- Lancer le tirage ----------

document.querySelector("#formulaire").addEventListener("submit", async (evenement) => {
  evenement.preventDefault();
  afficherErreur("");

  const participants = participantsRemplis();
  if (participants.length < 3) return afficherErreur("Ajoutez au moins 3 participants.");

  const dejaVus = new Set();
  for (const p of participants) {
    const cle = p.nom.toLowerCase();
    if (dejaVus.has(cle)) {
      return afficherErreur(`Le prénom « ${p.nom} » apparaît deux fois. Ajoutez une initiale pour les distinguer.`);
    }
    dejaVus.add(cle);
  }

  const paires = exclusions.map((x) => [nomDe(x.a), nomDe(x.b)]).filter(([a, b]) => a && b);

  boutonTirage.disabled = true;
  boutonTirage.textContent = "Tirage en cours…";
  try {
    const { cleOrganisateur } = await api("/api/evenements", {
      methode: "POST",
      corps: { nom: champEvenement.value, participants: participants.map((p) => p.nom), exclusions: paires },
    });
    const anciens = memoire.lire(MEMOIRE_ORGA, []);
    memoire.ecrire(
      MEMOIRE_ORGA,
      [{ cle: cleOrganisateur, nom: champEvenement.value.trim() || "Secret Santa" }, ...anciens].slice(0, 10)
    );
    location.href = `/o/${cleOrganisateur}`;
  } catch (erreur) {
    afficherErreur(erreur.message);
    boutonTirage.disabled = false;
    boutonTirage.textContent = "Lancer le tirage";
  }
});

// ---------- Démarrage ----------

for (let i = 0; i < 3; i++) ajouterParticipant();

// Raccourcis vers les Secret Santa déjà créés depuis ce navigateur
const anciens = memoire.lire(MEMOIRE_ORGA, []);
if (anciens.length) {
  const nav = document.querySelector("#anciens");
  nav.append(
    "Déjà organisé depuis ce navigateur : ",
    ...anciens.flatMap((ancien, index) => [
      index ? ", " : "",
      el("a", { href: `/o/${ancien.cle}`, textContent: ancien.nom }),
    ])
  );
  nav.hidden = false;
}
