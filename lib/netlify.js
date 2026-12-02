// Petits outils communs aux fonctions Netlify (le « mini-serveur »).

import { getStore } from "@netlify/blobs";

/** Le stockage de l'application. « strong » : une donnée écrite est relue tout de suite. */
export const stockage = () => getStore({ name: "secret-santa", consistency: "strong" });

/** Transforme un résultat { statut, donnees } en réponse HTTP JSON. */
export function repondre({ statut, donnees }) {
  return new Response(JSON.stringify(donnees), {
    status: statut,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store", // jamais de cache : chaque réponse est personnelle
    },
  });
}

export const erreur = (statut, message) => repondre({ statut, donnees: { erreur: message } });

/** Lit le corps JSON d'une requête, ou renvoie null s'il est invalide. */
export async function lireCorps(req) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/** Enveloppe une fonction pour transformer toute erreur imprévue en réponse propre. */
export const proteger = (traitement) => async (req, context) => {
  try {
    return await traitement(req, context);
  } catch (e) {
    console.error(e);
    return erreur(500, "Le serveur a rencontré un problème. Réessayez dans un instant.");
  }
};
