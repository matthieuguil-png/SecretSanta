# Secret Santa 🎁

Petite application pour organiser un Secret Santa :

1. l'organisateur écrit les prénoms (et les couples qui ne doivent pas se tirer) ;
2. le serveur fait le tirage — personne ne le voit, pas même l'organisateur ;
3. chacun reçoit un lien secret qui lui révèle à qui offrir un cadeau ;
4. chacun peut noter ses idées cadeaux, visibles par la personne qui l'a tiré.

Hébergement : Netlify (pages + fonctions + stockage Netlify Blobs), sur le plan gratuit.

## Mettre en ligne

1. Mettre ce dossier sur un dépôt GitHub.
2. Sur [app.netlify.com](https://app.netlify.com) : **Add new project → Import an existing project → GitHub**, choisir le dépôt, puis **Deploy**.
   Aucun réglage à faire : tout est dans `netlify.toml`.
3. Ouvrir l'adresse `https://…netlify.app` donnée par Netlify et créer son Secret Santa.

Chaque nouveau `git push` remet le site à jour automatiquement.
Sur le plan gratuit, chaque mise en production consomme des crédits : inutile de pousser chaque petite modification.

## Organisation du code

```
public/                  Les pages web (HTML, CSS, JavaScript du navigateur)
  index.html             Création du Secret Santa (organisateur)
  organisateur.html      Les liens secrets à envoyer + suivi       → /o/CLE
  participant.html       L'étiquette à retourner + idées cadeaux  → /p/CLE
netlify/functions/       Le mini-serveur : /api/evenements, /api/organisateur, /api/participant
lib/tirage.js            L'algorithme de tirage (exclusions, retour en arrière)
lib/api.js               La logique du serveur, testable sans Netlify
tests/                   Les tests automatiques
```

## Travailler en local

```
npm install
npm test                 # 22 tests
npx netlify-cli dev      # le site complet sur http://localhost:8888
```
