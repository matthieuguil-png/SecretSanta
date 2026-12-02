// POST /api/evenements → crée un Secret Santa et fait le tirage.
import { creerEvenement } from "../../lib/api.js";
import { stockage, repondre, erreur, lireCorps, proteger } from "../../lib/netlify.js";

export default proteger(async (req) => {
  if (req.method !== "POST") return erreur(405, "Méthode non autorisée.");
  return repondre(await creerEvenement(stockage(), await lireCorps(req)));
});

export const config = { path: "/api/evenements" };
