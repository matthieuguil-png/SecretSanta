// GET /api/organisateur?cle=… → les liens de chaque participant (sans le tirage).
import { lireOrganisateur } from "../../lib/api.js";
import { stockage, repondre, erreur, proteger } from "../../lib/netlify.js";

export default proteger(async (req) => {
  if (req.method !== "GET") return erreur(405, "Méthode non autorisée.");
  const cle = new URL(req.url).searchParams.get("cle");
  return repondre(await lireOrganisateur(stockage(), cle));
});

export const config = { path: "/api/organisateur" };
