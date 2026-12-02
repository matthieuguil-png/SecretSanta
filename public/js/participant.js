// Page participant : retourner son étiquette, voir les idées de sa cible, noter les siennes.
import { api, cleDepuisAdresse, memoire, el } from "./commun.js";

const cle = cleDepuisAdresse();
const MEMOIRE_OUVERT = `secret-santa:ouvert:${cle}`;

const etiquette = document.querySelector("#etiquette");
const faceAvant = document.querySelector("#face-avant");
const faceArriere = document.querySelector("#face-arriere");
const nomCible = document.querySelector("#nom-cible");
const sectionCible = document.querySelector("#section-cible");
const mesIdees = document.querySelector("#mes-idees");
const statut = document.querySelector("#statut");
const messageErreur = document.querySelector("#erreur");
const boutonEnregistrer = document.querySelector("#enregistrer");

let modifie = false; // des idées non enregistrées ?

// ---------- L'étiquette ----------

function montrerFaceArriere() {
  faceAvant.inert = true;
  faceAvant.setAttribute("aria-hidden", "true");
  faceArriere.removeAttribute("aria-hidden");
  sectionCible.hidden = false;
}

function retournerSansAnimation() {
  etiquette.style.transition = "none";
  etiquette.classList.add("retournee");
  montrerFaceArriere();
  requestAnimationFrame(() => requestAnimationFrame(() => (etiquette.style.transition = "")));
}

document.querySelector("#retourner").addEventListener("click", () => {
  etiquette.classList.add("retournee");
  montrerFaceArriere();
  setTimeout(() => nomCible.focus(), 450);
  memoire.ecrire(MEMOIRE_OUVERT, true);
  api("/api/participant", { methode: "POST", corps: { cle } }).catch(() => {});
});

// ---------- Les idées de la personne à qui j'offre ----------

function nomDeSite(lien) {
  try {
    return new URL(lien).hostname.replace(/^www\./, "");
  } catch {
    return "le site";
  }
}

function afficherIdeesCible(cible) {
  const conteneur = document.querySelector("#idees-cible");
  if (!cible.idees.length) {
    conteneur.replaceChildren(
      el("p", { className: "vide", textContent: `${cible.nom} n'a encore rien noté. Repasse plus tard : sa liste apparaîtra ici.` })
    );
    return;
  }
  conteneur.replaceChildren(
    el(
      "ul",
      { className: "idees-cible" },
      ...cible.idees.map((idee) =>
        el(
          "li",
          {},
          idee.texte,
          idee.lien && " ",
          idee.lien &&
            el("a", {
              href: idee.lien,
              target: "_blank",
              rel: "noopener noreferrer",
              textContent: `(voir sur ${nomDeSite(idee.lien)})`,
            })
        )
      )
    )
  );
}

// ---------- Mes idées ----------

function ajouterLigneIdee(idee = { texte: "", lien: "" }, { focus = false } = {}) {
  const champTexte = el("input", {
    className: "champ",
    type: "text",
    maxLength: 200,
    value: idee.texte,
    placeholder: "Ex. : un livre de cuisine",
  });
  champTexte.setAttribute("aria-label", "Idée cadeau");
  const champLien = el("input", {
    className: "champ champ-lien",
    type: "text",
    inputMode: "url",
    maxLength: 500,
    value: idee.lien ?? "",
    placeholder: "Lien vers un site (facultatif)",
    spellcheck: false,
  });
  champLien.setAttribute("aria-label", "Lien vers un site, facultatif");
  const retirer = el("button", { type: "button", className: "bouton bouton-icone", textContent: "×" });
  retirer.setAttribute("aria-label", "Retirer cette idée");

  const ligne = el("div", { className: "idee-ligne" }, champTexte, retirer, champLien);
  retirer.addEventListener("click", () => {
    ligne.remove();
    marquerModifie();
    if (!mesIdees.children.length) ajouterLigneIdee();
  });
  mesIdees.append(ligne);
  if (focus) champTexte.focus();
}

function afficherMesIdees(idees) {
  mesIdees.replaceChildren();
  if (idees.length) idees.forEach((idee) => ajouterLigneIdee(idee));
  else ajouterLigneIdee();
}

function marquerModifie() {
  modifie = true;
  statut.textContent = "";
}

mesIdees.addEventListener("input", marquerModifie);
document.querySelector("#ajouter-idee").addEventListener("click", () => ajouterLigneIdee({}, { focus: true }));

boutonEnregistrer.addEventListener("click", async () => {
  messageErreur.textContent = "";
  const idees = [...mesIdees.querySelectorAll(".idee-ligne")].map((ligne) => {
    const [texte, lien] = ligne.querySelectorAll("input");
    return { texte: texte.value, lien: lien.value };
  });

  boutonEnregistrer.disabled = true;
  boutonEnregistrer.textContent = "Enregistrement…";
  try {
    const reponse = await api("/api/participant", { methode: "PUT", corps: { cle, idees } });
    afficherMesIdees(reponse.idees);
    modifie = false;
    statut.textContent = reponse.idees.length ? "Idées enregistrées." : "Liste vidée.";
  } catch (erreur) {
    messageErreur.textContent = erreur.message;
  } finally {
    boutonEnregistrer.disabled = false;
    boutonEnregistrer.textContent = "Enregistrer mes idées";
  }
});

window.addEventListener("beforeunload", (evenement) => {
  if (modifie) evenement.preventDefault();
});

// ---------- Démarrage ----------

try {
  const donnees = await api(`/api/participant?cle=${encodeURIComponent(cle)}`);

  document.title = `${donnees.evenement} : l'étiquette de ${donnees.moi.nom}`;
  document.querySelector("#evenement").textContent = donnees.evenement;
  document.querySelector("#salut").textContent = `Bonjour ${donnees.moi.nom} !`;
  nomCible.textContent = donnees.cible.nom;
  document.querySelector("#nom-cible-idees").textContent = donnees.cible.nom;
  afficherIdeesCible(donnees.cible);
  afficherMesIdees(donnees.moi.idees);

  document.querySelector("#chargement").hidden = true;
  document.querySelector("#contenu").hidden = false;

  if (donnees.moi.aOuvert || memoire.lire(MEMOIRE_OUVERT, false)) retournerSansAnimation();
} catch (erreur) {
  document.querySelector("#chargement").hidden = true;
  document.querySelector("#probleme-texte").textContent = erreur.message;
  document.querySelector("#probleme").hidden = false;
}
