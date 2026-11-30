# NEXUS AI — base reconstruite

## Fichiers
- `index.html` : interface utilisateur d'origine, conservée.
- `admin.html` : interface séparée pour répondre aux utilisateurs.
- `netlify/functions/messages.js` : API des comptes, sessions et conversations.
- `netlify.toml` : configuration Netlify.
- `package.json` : dépendance Netlify Blobs.

## Configuration obligatoire avant d'utiliser l'administration
Dans Netlify, ajouter une variable d'environnement :
- Nom : `NEXUS_ADMIN_PASSWORD`
- Valeur : choisir un mot de passe administrateur long, unique et privé.

Ne jamais placer ce mot de passe dans `index.html`, `admin.html`, GitHub ou un message public.

Après avoir ajouté la variable, relancer un déploiement.

## Pages
- Site public : `/`
- Administration : `/admin.html`

## Stockage
L'API utilise un seul magasin Netlify Blobs nommé `nexus-data`.
Les données des utilisateurs, sessions et conversations sont séparées par préfixes de clés dans ce magasin.

## Important
Cette version est une base de prototype. Avant d'ouvrir le site largement au public, prévoir une protection anti-abus, une politique de confidentialité et des tests de sécurité supplémentaires.
