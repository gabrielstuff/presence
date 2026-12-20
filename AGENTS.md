# Présence

Ce fichier s’applique à tout le dépôt. Lire [le PIO](doc/PIO.md) pour reprendre le contexte, puis [le guide utilisateur](README.md) pour le comportement attendu. Les échanges et les libellés de l’interface sont en français.

## Repères

- **Sources** — `src/` est le répertoire éditable. Le supprimer ferait perdre le code et le film d’essai. Vite+ écrit dans `build/`, qui peut être régénéré. Conserver les deux entrées HTML et le worker lors des changements de compilation.
- **Environnement** — respecter [`.node-version`](.node-version) et [`package-lock.json`](package-lock.json). Utiliser npm et les scripts de [`package.json`](package.json). Le binaire local `vp` lance Vite. Aucun serveur applicatif n’est requis.
- **Langage** — écrire en TypeScript strict et en modules ESM dans les sources, les tests et la configuration Vite+. Garder les imports locaux en `.ts` et les imports de types explicites. Le code des tests doit pouvoir être exécuté par Node avec effacement des types.
- **Dépôt public** — laisser hors de Git les identifiants, diagnostics de visiteurs, médias personnels, exports de salle, profils de navigateur et résultats de tests. La démo `src/demo.mp4` fait partie du produit.

## Comportements à préserver

1. Charger la vidéo en pause et demander la caméra dès son chargement, sans bouton de démarrage. Garder la récupération après refus, l’arrêt explicite et la libération des pistes.
2. Préserver la distinction entre présence sur ordinateur, orientation de la tête sur mobile et zones d’installation. Compter chaque personne une fois à partir de la position de ses pieds dans le cadre normalisé de la caméra. L’attente l’emporte sur l’interaction.
3. Une absence prolongée fige la position du film. En installation, la prochaine visite relance la montée en vitesse. Une réponse tardive d’un ancien flux ne doit jamais relancer le lecteur.
4. Garder l’interface, la démo et les aperçus caméra en niveaux de gris. Distinguer les zones par les traits et les hachures. Respecter les couleurs du film importé. Conserver **Réglages** au toucher et **Espace** hors des contrôles de saisie.
5. Le traitement caméra et les médias restent locaux. Le JSON contient les réglages et les noms de fichiers. Préserver la lecture des configurations précédentes et vérifier les données externes avant de remplacer l’état actif.

## Modifier le code

- Lire [l’architecture](doc/ARCHITECTURE.md), [`tsconfig.json`](tsconfig.json) et les appelants avant de changer une signature. Définir ou réutiliser d’abord le contrat typé. Avancer par changements vérifiables et corriger chaque diagnostic à sa source.
- **Aucun `any`**, explicite ou implicite, y compris dans les tests. Recevoir les données externes en `unknown`, puis contrôler leur forme. Interdire les doubles conversions, les assertions non sûres, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` et les désactivations du lint. Conserver les protections de [Vite+](vite.config.ts). La seule exception de vérification des déclarations externes est documentée dans [le guide](doc/ARCHITECTURE.md#ce-qui-bloque-la-compilation).
- Choisir le répertoire selon le rôle. Une page assemble. Un orchestrateur coordonne et charge les données. Un opérateur relie les interactions. Une vue reçoit ses entrées et remonte les actions. Un composable isole une règle ou une ressource. Garder les imports compatibles avec [les tests d’architecture](tests/architecture.test.ts).
- Définir les messages du worker dans `src/composables/detection-types.ts`. Conserver le worker classique compatible avec `importScripts` et les références de types en ligne dans `detection-worker.ts`. Tester en développement et en production. La version exacte de `@mediapipe/tasks-vision` dans `package.json` fournit les types, le module et la version de WebAssembly.
- Suivre la [carte des modules](README.md#développement). Garder `src/orchestrators/app.ts` consacré à l’orchestration. Séparer règles de détection, durée de vie de la caméra, gestion des médias, rendu et interface.
- Utiliser une source de vérité par règle. Les modes et seuils de présence relèvent de `presence-policy.ts`, les paramètres et la validation JSON de `config.ts`, les contours de `geometry.ts` et le rythme de `score.ts`. Modifier les définitions avant les vues.
- Pour chaque extension, vérifier ce qu’il faut changer pour l’ajouter puis la retirer. Pour chaque opérateur, vérifier qu’on peut le remplacer en réassemblant ses dépendances. Un mode construit avec les tâches existantes doit pouvoir être retiré du registre sans casser les autres. Vérifier le repli du mode par défaut et le rejet d’un mode inconnu dans les tests.
- Préserver une seule analyse en vol, l’annulation de session et le repli du worker sur le fil principal. Tester la fermeture des ressources sur échec. Conserver la validation à l’exécution des messages, fichiers et configurations quand les types évoluent.

## Vérifier et transmettre

| Changement | Vérification |
| --- | --- |
| Première installation ou verrou modifié | `npm ci` |
| Toute modification TypeScript | `npm run check` pendant le travail. `npm run build` inclut ces contrôles avant livraison. |
| Logique ou état | `npm test` et un cas de régression ciblé |
| Interface, caméra, audio, WebGL ou worker | `npm run test:browser` compile et teste Chrome et WebKit. Les prérequis sont dans le [README](README.md#vérifications). |
| Configuration de publication | `npm run build` puis `npm run deploy -- --dry-run` |
| Documentation seule | Vérifier les chemins, les liens relatifs et les commandes citées depuis la racine. |

Consigner les essais réalisés et leurs limites. La [recette sur appareil](doc/RECETTE.md) distingue un vrai iPhone de WebKit automatisé. Tenir le PIO à jour si une décision, une commande ou un point de reprise change. [DEPLOY.md](DEPLOY.md) décrit la connexion Cloudflare et la publication. Une simulation Wrangler réussie ne prouve ni le déploiement ni le fonctionnement du domaine.
