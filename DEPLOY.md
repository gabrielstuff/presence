# Déployer Présence sur Cloudflare

Le Worker `presence` sert les fichiers statiques de `build/`. [Wrangler](wrangler.jsonc) déclare le domaine [presence.echo-null.com](https://presence.echo-null.com/). Les sources TypeScript restent dans `src/`. Seul le contenu compilé de `build/` est servi.

## Vérification locale

Utiliser la version de Node.js indiquée dans [`.node-version`](.node-version). Le verrou npm fixe les versions de TypeScript, de Vite+ et de Wrangler. La compilation lance `npm run check` avant `vp build`. Une erreur de type, de lint, de dépendance entre couches ou de test bloque la publication. Aucune installation globale n’est nécessaire.

```sh
npm ci
npm run build
npm run deploy -- --dry-run
npm run preview
```

`npm run dev` lance le serveur de développement. `npm run preview` sert la dernière compilation. La simulation Wrangler contrôle la préparation des fichiers sans publier le site. Vérifier les accès directs à `/` pour la projection et à `/reglages` pour la configuration. La compilation produit `index.html` et `reglages.html` à partir de la même source.

## Connexion GitHub

La connexion au dépôt se configure une fois dans [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), dans le compte qui héberge la zone DNS active `echo-null.com`.

1. Ouvrir le Worker `presence`, puis **Settings → Builds → Connect**. Si le Worker n’existe pas encore, choisir **Create application → GitHub**.
2. Autoriser l’application GitHub **Cloudflare Workers & Pages** à accéder à [gabrielstuff/presence](https://github.com/gabrielstuff/presence), puis sélectionner ce dépôt.
3. Renseigner les paramètres ci-dessous et activer les déploiements automatiques de production.

| Paramètre | Valeur |
| --- | --- |
| Nom du Worker | `presence` |
| Branche de production | `main` |
| Répertoire racine | Racine du dépôt |
| Build command | `npm run build` |
| Deploy command | `npm run deploy` |
| Jeton de déploiement | Généré par Cloudflare pour le projet |

Après connexion, chaque changement sur `main` déclenche une compilation puis un déploiement. Vérifier dans **Builds** que le commit attendu a bien été publié. Dans **Settings → Domains & Routes**, vérifier le domaine et l’émission du certificat avant de tester la caméra en HTTPS. Un CNAME déjà présent sur ce nom d’hôte empêcherait l’ajout du domaine personnalisé.

Documentation officielle · [Vite+](https://viteplus.dev/guide/) · [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) · [Réglages de compilation](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [Domaines personnalisés](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
