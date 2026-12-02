// Page organisateur : un lien secret par participant, à envoyer. Le tirage n'est jamais affiché.
import { api, cleDepuisAdresse, copier, confirmer, memoire, el } from "./commun.js";

const cle = cleDepuisAdresse();
const peutPartager = typeof navigator.share === "function";

function messagePour(nomEvenement, participant, lien) {
  return (
    `Coucou ${participant.nom} ! Voici ton lien secret pour le Secret Santa « ${nomEvenement} » 🎁\n` +
    `${lien}\n` +
    `Il te dit à qui offrir un cadeau. Ne le partage avec personne !`
  );
}

function etat(participant) {
  const morceaux = [participant.aOuvert ? "A découvert son nom" : "N'a pas encore ouvert son lien"];
  if (participant.nombreIdees) {
    morceaux.push(`${participant.nombreIdees} idée${participant.nombreIdees > 1 ? "s" : ""} notée${participant.nombreIdees > 1 ? "s" : ""}`);
  }
  return el("span", { className: participant.aOuvert ? "etat etat-ok" : "etat", textContent: morceaux.join(", ") });
}

function ligneParticipant(nomEvenement, participant) {
  const lien = `${location.origin}/p/${participant.cle}`;
  const message = messagePour(nomEvenement, participant, lien);

  const boutonCopier = el("button", { type: "button", className: "bouton bouton-petit", textContent: "Copier le message" });
  boutonCopier.addEventListener("click", async () => {
    confirmer(boutonCopier, (await copier(message)) ? "Copié" : "Copie impossible");
  });

  let second;
  if (peutPartager) {
    second = el("button", { type: "button", className: "bouton bouton-petit", textContent: "Partager" });
    second.addEventListener("click", () => {
      navigator.share({ title: "Ton lien Secret Santa", text: message }).catch(() => {});
    });
  } else {
    second = el("button", { type: "button", className: "bouton bouton-petit", textContent: "Copier le lien" });
    second.addEventListener("click", async () => {
      confirmer(second, (await copier(lien)) ? "Copié" : "Copie impossible");
    });
  }

  return el(
    "li",
    {},
    el("div", {}, el("span", { className: "nom-ecrit", textContent: participant.nom }), etat(participant)),
    el("div", { className: "actions" }, boutonCopier, second)
  );
}

async function charger() {
  const donnees = await api(`/api/organisateur?cle=${encodeURIComponent(cle)}`);

  document.title = `${donnees.nom} : les liens secrets`;
  document.querySelector("#evenement").textContent = donnees.nom;
  document.querySelector("#lien-orga").value = location.href.split("?")[0];
  document.querySelector("#participants").replaceChildren(
    ...donnees.participants.map((p) => ligneParticipant(donnees.nom, p))
  );

  // On mémorise ce Secret Santa dans le navigateur, pour le retrouver depuis l'accueil.
  const anciens = memoire.lire("secret-santa:organisateur", []).filter((a) => a.cle !== cle);
  memoire.ecrire("secret-santa:organisateur", [{ cle, nom: donnees.nom }, ...anciens].slice(0, 10));

  document.querySelector("#chargement").hidden = true;
  document.querySelector("#contenu").hidden = false;
}

const boutonOrga = document.querySelector("#copier-orga");
boutonOrga.addEventListener("click", async () => {
  confirmer(boutonOrga, (await copier(document.querySelector("#lien-orga").value)) ? "Copié" : "Copie impossible");
});

const boutonActualiser = document.querySelector("#actualiser");
boutonActualiser.addEventListener("click", async () => {
  boutonActualiser.disabled = true;
  try {
    await charger();
    confirmer(boutonActualiser, "Suivi à jour");
  } catch {
    confirmer(boutonActualiser, "Échec, réessayez");
  } finally {
    boutonActualiser.disabled = false;
  }
});

charger().catch((erreur) => {
  document.querySelector("#chargement").hidden = true;
  document.querySelector("#probleme-texte").textContent = erreur.message;
  document.querySelector("#probleme").hidden = false;
});
