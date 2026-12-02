// /api/participant
//   GET  ?cle=…            → à qui j'offre + nos deux listes d'idées
//   POST { cle }           → « j'ai ouvert mon étiquette »
//   PUT  { cle, idees }    → enregistre mes idées cadeaux
import { lireParticipant, marquerOuvert, enregistrerIdees } from "../../lib/api.js";
import { stockage, repondre, erreur, lireCorps, proteger } from "../../lib/netlify.js";

export default proteger(async (req) => {
  const store = stockage();

  if (req.method === "GET") {
    const cle = new URL(req.url).searchParams.get("cle");
    return repondre(await lireParticipant(store, cle));
  }

  const corps = await lireCorps(req);
  if (!corps) return erreur(400, "Données manquantes.");

  if (req.method === "POST") return repondre(await marquerOuvert(store, corps.cle));
  if (req.method === "PUT") return repondre(await enregistrerIdees(store, corps.cle, corps.idees));

  return erreur(405, "Méthode non autorisée.");
});

export const config = { path: "/api/participant" };
