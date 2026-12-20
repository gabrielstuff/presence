# Présence

Ce fichier s’applique à tout le dépôt. Pour installer, suivre [le démarrage](doc/DEMARRAGE.md). Pour modifier, lire [le PIO](doc/PIO.md) et [le guide utilisateur](README.md). Les échanges et les libellés de l’interface sont en français.

## Première ouverture

- Pour une demande d’installation ou d’essai, vérifier le dossier, Git, Node et npm. Examiner la version indiquée dans `.node-version`. Utiliser le gestionnaire Node existant s’il est disponible. Préserver les outils système et expliquer un éventuel prérequis manquant en français simple.
- Réutiliser la bonne copie du projet ou cloner `https://github.com/gabrielstuff/presence.git` dans un dossier libre. Une fois le dépôt ouvert, relire ce fichier. Ne jamais écraser un dossier existant.
- Lancer `npm start` à la racine. Le premier lancement utilise `npm ci`, vérifie le code puis ouvre Vite+ sur localhost. Vérifier la réponse de l’URL effective et donner cette adresse à l’utilisateur. Laisser le serveur accessible pour ses essais. Sans interface graphique, utiliser le lien affiché par Vite.
- L’installation et les réglages de l’artiste se font localement. Éviter les changements de sources, de branche et de configuration distante pour ces demandes. Pour une simple modification de salle, ouvrir `/reglages` ou appuyer sur **X**, puis exporter le JSON.

## Protéger la version de départ

1. **Avant une édition** — examiner `git status --short --branch`, `git diff`, `git diff --cached` et `git rev-parse HEAD`. Repérer les fichiers de l’utilisateur. Travailler sur une branche dédiée ou dans un worktree séparé. Pour une archive sans Git, préserver l’original et travailler sur une copie. Conserver la référence de départ dans le compte rendu.
2. **Établir la référence** — lancer `npm run check` ou `npm run setup` si la copie est vierge. Reproduire le problème quand c’est possible. Identifier les échecs déjà présents. Tester avec une caméra simulée et un profil séparé. Ne jamais effacer les réglages du navigateur de l’artiste.
3. **Isoler chaque changement** — limiter le diff à l’objectif, ajouter le test de régression correspondant, vérifier le contrat des anciennes configurations et le retour arrière. Conserver le verrou npm sauf changement de dépendance justifié. Aucune réinitialisation destructive, nettoyage global, mise de côté automatique, réécriture d’historique ou publication forcée.
4. **Avant livraison** — relire toutes les modifications et exécuter `git diff --check` et `git diff --cached --check` si Git est disponible. Appliquer la matrice ci-dessous. Ne jamais supprimer ou désactiver une vérification pour faire passer la livraison. Si une régression subsiste, la corriger sur la branche et garder la dernière version validée disponible. Si une vérification est impossible, indiquer ce qui manque et le risque résiduel.
5. **Publication** — conserver les essais locaux par défaut. Respecter les autorisations explicites de l’utilisateur pour pousser, fusionner ou déployer. Pour une livraison sur GitHub, utiliser une demande de fusion, vérifier les résultats disponibles sur le même commit et l’état de la branche cible. En cas d’échec, garder la version publique intacte. Aucune publication de médias personnels ou de fichiers de salle.
6. **Retour arrière** — pour revoir une version validée, ouvrir sa référence dans un autre worktree. Pour annuler une modification déjà partagée, préparer un commit inverse ciblé sur une nouvelle branche et le tester. Préserver le travail ultérieur et les originaux. Rendre compte du résultat, des essais et de la méthode de retour.

## Repères

- **Sources** — `src/` est le répertoire éditable. Le supprimer ferait perdre le code et le film d’essai. Vite+ écrit dans `build/`, qui peut être régénéré. Préserver le worker et l’accès direct à `/`, `/reglages` et `/camera-test.html` lors des changements de compilation.
- **Environnement** — respecter [`.node-version`](.node-version) et [`package-lock.json`](package-lock.json). Utiliser npm et les scripts de [`package.json`](package.json). Le binaire local `vp` lance Vite. Aucun serveur applicatif n’est requis.
- **Langage** — écrire en TypeScript strict et en modules ESM dans les sources, les tests et la configuration Vite+. Garder les imports locaux en `.ts` et les imports de types explicites. Le code des tests doit pouvoir être exécuté par Node avec effacement des types.
- **Dépôt public** — laisser hors de Git les identifiants, diagnostics de visiteurs, médias personnels, exports de salle, profils de navigateur et résultats de tests. La démo `src/demo.mp4` fait partie du produit.

## Comportements à préserver

1. Charger la vidéo en pause et demander la caméra dès son chargement, sans bouton de démarrage. Garder la récupération après refus, l’arrêt explicite et la libération des pistes.
2. Préserver la distinction entre présence sur ordinateur, orientation de la tête sur mobile et zones d’installation. En mode zones, utiliser le point choisi pour le comptage et afficher ce même point blanc par personne dans l’aperçu, même hors des zones. L’attente l’emporte sur l’interaction. Les anciens fichiers JSON v1 sans `settings.anchor` gardent le choix **Pieds**.
3. Une absence prolongée fige la position du film. En installation, la prochaine visite relance la montée en vitesse. Une réponse tardive d’un ancien flux ne doit jamais relancer le lecteur.
4. Réserver `/` à la projection. Afficher du noir au chargement, puis le film seul, sans titre, curseur, commandes, état ni aide. Un clic ou un toucher demande le plein écran natif. En cas de refus, garder le film plein cadre. Préserver ses proportions et ses couleurs. Par défaut, recadrer au centre. **Image entière** conserve tous les bords.
5. Accéder aux réglages uniquement par `/reglages` ou **X**. **X** bascule entre les deux vues, **Échap** ferme les réglages. Réserver les erreurs, le diagnostic et les commandes aux réglages. **Partager** cible `/`. Maintenir la sauvegarde automatique. **Enregistrer** sauvegarde et revient à la projection. **Plein écran** ferme les réglages pour projeter. Conserver les médias en mémoire lors de ces changements de vue.
6. Garder l’interface, la démo et les aperçus caméra en niveaux de gris. Distinguer les zones par les traits et les hachures.
7. Le traitement caméra et les médias restent locaux. Le JSON contient les réglages et les noms de fichiers. Préserver la lecture des configurations précédentes. Une valeur illisible, plus récente ou modifiée ailleurs doit rester intacte. Vérifier les données externes avant de remplacer l’état actif.
8. La vue verticale réutilise le flux caméra et libère le moteur de pose. Préserver la calibration automatique sur un fond stable et la commande **Recalibrer à vide**. Conserver le fond uniquement en mémoire pour la session. Vérifier le retour au suivi par MediaPipe.

## Modifier le code

- Lire [l’architecture](doc/ARCHITECTURE.md), [`tsconfig.json`](tsconfig.json) et les appelants avant de changer une signature. Définir ou réutiliser d’abord le contrat typé. Avancer par changements vérifiables et corriger chaque diagnostic à sa source.
- **Aucun `any`**, explicite ou implicite, y compris dans les tests. Recevoir les données externes en `unknown`, puis contrôler leur forme. Interdire les doubles conversions, les assertions non sûres, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` et les désactivations du lint. Conserver les protections de [Vite+](vite.config.ts). La seule exception de vérification des déclarations externes est documentée dans [le guide](doc/ARCHITECTURE.md#ce-qui-bloque-la-compilation).
- Choisir le répertoire selon le rôle. Une page assemble. Un orchestrateur coordonne et charge les données. Un opérateur relie les interactions. Une vue reçoit ses entrées et remonte les actions. Un composable isole une règle ou une ressource. Garder les imports compatibles avec [les tests d’architecture](tests/architecture.test.ts).
- Définir les messages du worker dans `src/composables/detection-types.ts`. Conserver le worker classique compatible avec `importScripts` et les références de types en ligne dans `detection-worker.ts`. Tester en développement et en production. La version exacte de `@mediapipe/tasks-vision` dans `package.json` fournit les types, le module et la version de WebAssembly.
- Suivre la [carte des modules](README.md#développement). Garder `src/orchestrators/app.ts` consacré à l’orchestration. Séparer règles de détection, durée de vie de la caméra, gestion des médias, rendu et interface.
- Utiliser une source de vérité par règle. Les modes, points de détection et seuils de présence relèvent de `presence-policy.ts`, la vue verticale de `overhead.ts` et `overhead-engine.ts`, les paramètres et la validation JSON de `config.ts`, les contours de `geometry.ts` et le rythme de `score.ts`. Modifier les définitions avant les vues.
- Pour chaque extension, vérifier ce qu’il faut changer pour l’ajouter puis la retirer. Pour chaque opérateur, vérifier qu’on peut le remplacer en réassemblant ses dépendances. Un mode construit avec les tâches existantes doit pouvoir être retiré du registre sans casser les autres. Vérifier le repli du mode par défaut et le rejet d’un mode inconnu dans les tests.
- Préserver une seule analyse en vol, l’annulation de session et le repli du worker sur le fil principal. Tester la fermeture des ressources sur échec. Conserver la validation à l’exécution des messages, fichiers et configurations quand les types évoluent.

## Vérifier et transmettre

| Changement | Vérification |
| --- | --- |
| Nouveau dossier ou verrou modifié | `npm run setup` |
| Tout changement de code | `npm run check` pendant le travail puis `npm run test:browser` avant livraison. Ce dernier inclut le build et les contrôles. |
| Logique ou état | `npm test` et un cas de régression ciblé |
| Interface, caméra, audio, WebGL ou worker | Vérifier aussi la vue concernée en développement puis compilée. Les prérequis sont dans le [README](README.md#vérifications). |
| Installation ou scripts | Tester `npm start` dans une copie vierge, puis redémarrer et vérifier que les sources restent intactes. |
| Configuration de publication | `npm run build` puis `npm run deploy -- --dry-run` |
| Documentation seule | Vérifier les chemins, les liens relatifs et les commandes citées depuis la racine. |

Consigner les essais réalisés et leurs limites. La [recette sur appareil](doc/RECETTE.md) distingue un vrai iPhone de WebKit automatisé. Tenir le PIO à jour si une décision, une commande ou un point de reprise change. [DEPLOY.md](DEPLOY.md) décrit la connexion Cloudflare et la publication. Une simulation Wrangler réussie ne prouve ni le déploiement ni le fonctionnement du domaine.
