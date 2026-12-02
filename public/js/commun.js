// Outils partagés par les trois pages.

/** Appelle le mini-serveur et renvoie sa réponse JSON. Lance une erreur lisible sinon. */
export async function api(chemin, { methode = "GET", corps } = {}) {
  let reponse;
  try {
    reponse = await fetch(chemin, {
      method: methode,
      headers: corps ? { "content-type": "application/json" } : {},
      body: corps ? JSON.stringify(corps) : undefined,
    });
  } catch {
    throw new Error("Impossible de joindre le serveur. Vérifiez votre connexion internet.");
  }
  const donnees = await reponse.json().catch(() => ({}));
  if (!reponse.ok) throw new Error(donnees.erreur || "Le serveur a rencontré un problème.");
  return donnees;
}

/** Lit la clé dans l'adresse : /p/CLE ou /o/CLE (ou ?cle=CLE en secours). */
export function cleDepuisAdresse() {
  const morceaux = location.pathname.split("/").filter(Boolean);
  if (morceaux.length === 2) return decodeURIComponent(morceaux[1]);
  return new URLSearchParams(location.search).get("cle") || "";
}

/** Copie un texte dans le presse-papiers. Renvoie true si ça a marché. */
export async function copier(texte) {
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch {
    // Secours pour les anciens navigateurs
    const zone = document.createElement("textarea");
    zone.value = texte;
    zone.setAttribute("readonly", "");
    zone.style.position = "absolute";
    zone.style.left = "-9999px";
    document.body.append(zone);
    zone.select();
    const reussi = document.execCommand("copy");
    zone.remove();
    return reussi;
  }
}

/** Petite mémoire locale du navigateur (peut être indisponible en navigation privée). */
export const memoire = {
  lire(cle, parDefaut) {
    try {
      const valeur = localStorage.getItem(cle);
      return valeur === null ? parDefaut : JSON.parse(valeur);
    } catch {
      return parDefaut;
    }
  },
  ecrire(cle, valeur) {
    try {
      localStorage.setItem(cle, JSON.stringify(valeur));
    } catch {
      /* tant pis */
    }
  },
};

/** Crée un élément HTML : el("p", { className: "x" }, "texte", autreElement). */
export function el(balise, proprietes = {}, ...enfants) {
  const element = Object.assign(document.createElement(balise), proprietes);
  for (const enfant of enfants) {
    if (enfant !== null && enfant !== undefined && enfant !== false) element.append(enfant);
  }
  return element;
}

/** Change brièvement le texte d'un bouton pour confirmer une action. */
export function confirmer(bouton, texte) {
  const original = bouton.dataset.texte || bouton.textContent;
  bouton.dataset.texte = original;
  bouton.textContent = texte;
  clearTimeout(bouton._minuteur);
  bouton._minuteur = setTimeout(() => (bouton.textContent = original), 1800);
}
