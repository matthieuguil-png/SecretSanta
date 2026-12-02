// ============================================================
//  api.js — La logique du serveur, indépendante de Netlify
// ============================================================
//
// Chaque fonction reçoit un « store » (le stockage) et renvoie
// { statut, donnees }. Les fichiers de netlify/functions/ ne font que
// brancher ces fonctions sur des adresses web (/api/...).
// Avantage : on peut tout tester avec un faux stockage en mémoire.
//
// Organisation des données dans le stockage :
//   evenements/{id}            → l'événement, les participants et le tirage
//   profils/{id}/{participant} → les idées cadeaux d'une personne + « a ouvert son lien »
// Chaque participant n'écrit que dans son propre profil :
// deux personnes qui enregistrent en même temps ne s'écrasent pas.
// ============================================================

import { randomBytes, timingSafeEqual } from "node:crypto";
import { tirerAuSort } from "./tirage.js";

export const LIMITES = {
  participantsMax: 50,
  longueurNom: 40,
  longueurEvenement: 80,
  exclusionsMax: 200,
  ideesMax: 15,
  longueurIdee: 200,
  longueurLien: 500,
};

// ---------- Petits outils ----------

/** Texte aléatoire impossible à deviner, utilisable dans une adresse web. */
const aleatoire = (octets) => randomBytes(octets).toString("base64url");

const ok = (donnees) => ({ statut: 200, donnees });
const refus = (statut, message) => ({ statut, donnees: { erreur: message } });

/** Compare deux clés sans laisser deviner, au chronomètre, où elles diffèrent. */
function memesCles(a, b) {
  const A = Buffer.from(String(a));
  const B = Buffer.from(String(b));
  return A.length === B.length && timingSafeEqual(A, B);
}

const texte = (valeur) => (typeof valeur === "string" ? valeur.trim() : "");

// Une clé ressemble à « IDEVENEMENT.SECRET ».
async function chargerEvenement(store, cle) {
  const [id] = String(cle ?? "").split(".");
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  return store.get(`evenements/${id}`, { type: "json" });
}

async function chargerProfil(store, idEvenement, idParticipant) {
  const profil = await store.get(`profils/${idEvenement}/${idParticipant}`, { type: "json" });
  return profil ?? { idees: [], ouvertLe: null };
}

const enregistrerProfil = (store, idEvenement, idParticipant, profil) =>
  store.setJSON(`profils/${idEvenement}/${idParticipant}`, profil);

// ---------- 1. Créer un Secret Santa (et faire le tirage) ----------

export async function creerEvenement(store, corps) {
  if (!corps || typeof corps !== "object") return refus(400, "Données manquantes.");

  const nom = texte(corps.nom) || "Secret Santa";
  if (nom.length > LIMITES.longueurEvenement) {
    return refus(400, `Le nom de l'événement est trop long (${LIMITES.longueurEvenement} caractères maximum).`);
  }

  if (!Array.isArray(corps.participants)) return refus(400, "La liste des participants est manquante.");
  const noms = corps.participants.map(texte).filter((n) => n !== "");
  if (noms.length > LIMITES.participantsMax) {
    return refus(400, `${LIMITES.participantsMax} participants maximum.`);
  }
  const tropLong = noms.find((n) => n.length > LIMITES.longueurNom);
  if (tropLong) return refus(400, `Le prénom « ${tropLong.slice(0, 20)}… » est trop long.`);

  const exclusions = Array.isArray(corps.exclusions) ? corps.exclusions : [];
  if (exclusions.length > LIMITES.exclusionsMax) return refus(400, "Trop d'exclusions.");
  if (!exclusions.every((p) => Array.isArray(p) && p.length === 2)) {
    return refus(400, "Une exclusion est mal formée.");
  }

  // Le tirage lui-même. S'il est impossible, on renvoie son message tel quel.
  let tirage;
  try {
    tirage = tirerAuSort(noms, exclusions.map((p) => p.map(texte)));
  } catch (e) {
    return refus(400, e.message);
  }

  const id = aleatoire(9); // 12 caractères
  const participants = noms.map((nomParticipant, index) => ({
    id: `p${index + 1}`,
    nom: nomParticipant,
    cle: `${id}.${aleatoire(16)}`, // le lien secret de cette personne
  }));
  const idParNom = new Map(participants.map((p) => [p.nom, p.id]));

  const evenement = {
    id,
    nom,
    creeLe: new Date().toISOString(),
    cleOrganisateur: `${id}.${aleatoire(16)}`,
    participants,
    // On enregistre le tirage avec les identifiants : { p1: "p3", p2: "p1", … }
    tirage: Object.fromEntries(
      Object.entries(tirage).map(([donneur, receveur]) => [idParNom.get(donneur), idParNom.get(receveur)])
    ),
  };

  await store.setJSON(`evenements/${id}`, evenement);
  return ok({ cleOrganisateur: evenement.cleOrganisateur });
}

// ---------- 2. Page organisateur : les liens, sans le tirage ----------

export async function lireOrganisateur(store, cle) {
  const evenement = await chargerEvenement(store, cle);
  if (!evenement || !memesCles(evenement.cleOrganisateur, cle)) {
    return refus(404, "Ce lien organisateur n'existe pas. Vérifiez qu'il a été copié en entier.");
  }

  const participants = await Promise.all(
    evenement.participants.map(async (p) => {
      const profil = await chargerProfil(store, evenement.id, p.id);
      return {
        nom: p.nom,
        cle: p.cle,
        aOuvert: Boolean(profil.ouvertLe),
        nombreIdees: profil.idees.length,
      };
    })
  );

  // Volontairement, on ne renvoie PAS le tirage : l'organisateur garde la surprise.
  return ok({ nom: evenement.nom, creeLe: evenement.creeLe, participants });
}

// ---------- 3. Page participant ----------

async function trouverParticipant(store, cle) {
  const evenement = await chargerEvenement(store, cle);
  const moi = evenement?.participants.find((p) => memesCles(p.cle, cle));
  return moi ? { evenement, moi } : null;
}

const LIEN_INCONNU = "Ce lien secret n'existe pas. Vérifiez qu'il a été copié en entier, ou demandez-le à l'organisateur.";

export async function lireParticipant(store, cle) {
  const trouve = await trouverParticipant(store, cle);
  if (!trouve) return refus(404, LIEN_INCONNU);
  const { evenement, moi } = trouve;

  const cible = evenement.participants.find((p) => p.id === evenement.tirage[moi.id]);
  const [monProfil, profilCible] = await Promise.all([
    chargerProfil(store, evenement.id, moi.id),
    chargerProfil(store, evenement.id, cible.id),
  ]);

  return ok({
    evenement: evenement.nom,
    moi: { nom: moi.nom, idees: monProfil.idees, aOuvert: Boolean(monProfil.ouvertLe) },
    cible: { nom: cible.nom, idees: profilCible.idees },
  });
}

export async function marquerOuvert(store, cle) {
  const trouve = await trouverParticipant(store, cle);
  if (!trouve) return refus(404, LIEN_INCONNU);
  const { evenement, moi } = trouve;

  const profil = await chargerProfil(store, evenement.id, moi.id);
  if (!profil.ouvertLe) {
    profil.ouvertLe = new Date().toISOString();
    await enregistrerProfil(store, evenement.id, moi.id, profil);
  }
  return ok({ aOuvert: true });
}

/** Nettoie et vérifie une liste d'idées envoyée par le navigateur. */
export function nettoyerIdees(idees) {
  if (!Array.isArray(idees)) throw new Error("La liste d'idées est mal formée.");

  const propres = [];
  for (const idee of idees) {
    const description = texte(idee?.texte).slice(0, LIMITES.longueurIdee);
    let lien = texte(idee?.lien);
    if (!description && !lien) continue; // ligne vide : on l'ignore

    if (lien) {
      // « amazon.fr/… » devient « https://amazon.fr/… »
      if (!/^https?:\/\//i.test(lien)) lien = `https://${lien}`;
      let url;
      try {
        url = new URL(lien);
      } catch {
        throw new Error(`Le lien « ${lien.slice(0, 40)} » n'est pas une adresse web valide.`);
      }
      if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".")) {
        throw new Error(`Le lien « ${lien.slice(0, 40)} » n'est pas une adresse web valide.`);
      }
      if (lien.length > LIMITES.longueurLien) throw new Error("Un des liens est trop long.");
      lien = url.href;
    }

    propres.push({ texte: description || "Voir le lien", lien: lien || null });
  }

  if (propres.length > LIMITES.ideesMax) {
    throw new Error(`${LIMITES.ideesMax} idées maximum : gardez vos préférées !`);
  }
  return propres;
}

export async function enregistrerIdees(store, cle, idees) {
  const trouve = await trouverParticipant(store, cle);
  if (!trouve) return refus(404, LIEN_INCONNU);
  const { evenement, moi } = trouve;

  let propres;
  try {
    propres = nettoyerIdees(idees);
  } catch (e) {
    return refus(400, e.message);
  }

  const profil = await chargerProfil(store, evenement.id, moi.id);
  profil.idees = propres;
  profil.modifieLe = new Date().toISOString();
  await enregistrerProfil(store, evenement.id, moi.id, profil);
  return ok({ idees: propres });
}
