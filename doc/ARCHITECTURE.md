# Architecture de Présence

L’application utilise Vite+, les API du navigateur et des modules TypeScript. Les répertoires matérialisent les cinq rôles du guide d’architecture. Le sens des imports s’applique aussi aux types. Les données descendent par arguments. Les actions remontent par des fonctions de rappel typées.

## Où placer une modification

| Dossier dans `src/` | Rôle | Dépendances locales admises |
| --- | --- | --- |
| [pages](../src/pages/) | Démarrer l’écran et signaler un échec de démarrage | Orchestrateurs et opérateurs |
| [orchestrators](../src/orchestrators/) | Coordonner caméra, film, rendu et événements. Charger la démo | Toutes les couches sauf les pages |
| [operators](../src/operators/) | Relier des interactions au lecteur, aux zones ou aux réglages | Opérateurs, vues et composables |
| [presenters](../src/presenters/) | Afficher des données déjà préparées, notamment la texture WebGL | Autres vues |
| [composables](../src/composables/) | Porter une règle testable ou le cycle de vie d’une ressource | Autres composables. MediaPipe et sa version npm sont accessibles ici |

Le lecteur passe par [main.ts](../src/pages/main.ts) et [app.ts](../src/orchestrators/app.ts). La page `/camera-test.html` ouvre directement son [orchestrateur](../src/orchestrators/camera-test.ts) pour isoler la caméra.

## Projection et réglages

Les chemins `/` et `/reglages` ouvrent le même lecteur. Le premier réserve l’écran au film, du noir initial à la dernière image. Le second regroupe les commandes, les erreurs, l’aperçu caméra et le diagnostic. **Partager** pointe vers `/`. En développement, Vite sert le lecteur sur les deux chemins. La compilation génère aussi `reglages.html` à partir de la même entrée pour servir directement `/reglages` sur un hébergement statique. Tester les deux chemins en développement et après compilation.

**X** bascule entre ces vues sans navigation réseau. **Échap**, **Enregistrer** et **Plein écran** ferment les réglages en conservant la session et ses médias locaux. Après rechargement de la page, il faut relier les fichiers. Un refus du plein écran natif laisse le film dans la fenêtre sans ajouter de commande.

**Exemple du film** — L’orchestrateur donne à [player.ts](../src/operators/player.ts) la fonction `loadDemo(signal)`. Le lecteur peut annuler le chargement, demander la caméra au bon moment et accepter un fichier local. La [vue WebGL](../src/presenters/renderer.ts) conserve les proportions du film par recadrage centré (`cover`) ou ajout de bandes (`contain`). Les fichiers JSON v1 sans `settings.fit` utilisent `cover`. Ce choix ne modifie pas les coordonnées de la caméra.

**Exemple des zones** — [settings.ts](../src/operators/settings.ts) confie la sauvegarde à [settings-storage.ts](../src/composables/settings-storage.ts). Un tracé inachevé bloque **Enregistrer**. Une configuration inconnue ou modifiée depuis sa lecture bloque la sauvegarde. La session reste exportable en JSON. [zones.ts](../src/operators/zones.ts) transmet les contours. [geometry.ts](../src/composables/geometry.ts) vérifie les polygones et [presence-policy.ts](../src/composables/presence-policy.ts) décide qui est en interaction. Le rendu de l’aperçu ne décide jamais de la lecture.

## Point de détection et vue verticale

Le registre `anchors` de `presence-policy.ts` définit les choix de `settings.anchor`, leurs libellés et les conseils de cadrage. Le stockage local et le JSON v1 conservent cet identifiant. Une valeur absente reprend `feet`, une valeur inconnue bloque l’import. En mode zones, l’aperçu affiche uniquement le point blanc utilisé par `occupancy` pour chaque personne détectée, en attente, en interaction ou hors zone.

Les quatre points anatomiques utilisent la pose MediaPipe. Le choix `overhead` libère ce moteur et réutilise le flux. [overhead-engine.ts](../src/composables/overhead-engine.ts) réduit les images de la caméra fixe. [overhead.ts](../src/composables/overhead.ts) compare chaque image au fond vide et calcule le centre des silhouettes, même immobiles. À l’activation ou au redémarrage, laisser le champ vide 2 secondes pour obtenir une série d’images stables. Le fond reste uniquement en mémoire pendant la session.

## Distance au sol

Le bloc facultatif `floor` du JSON v1 conserve quatre coins normalisés, les distances `near`, `far` et `threshold` en mètres et le rapport largeur sur hauteur `aspect`. Les contours libres restent intacts. La calibration s’applique uniquement à **Pieds** en installation. Le format de l’image doit rester identique à 1 % près. Un déplacement ou un zoom à format constant nécessite une nouvelle calibration manuelle.

[floor.ts](../src/composables/floor.ts) utilise la projection d’un rectangle au sol. Ses diagonales se croisent à mi-distance dans la salle. Cette référence permet de calculer la profondeur par le rapport des distances aux droites des deux rangées. Le même calcul place la frontière dans l’aperçu et génère les contours pour le comptage. Le point sur la limite appartient à l’attente. Un point hors rectangle ne reçoit aucune distance. En cas de changement de format, aucun point ne déclenche la lecture.

## Stabilité au début d’une visite

En mode zones, [presence.ts](../src/composables/presence.ts) calcule l’occupation de chaque image et conserve les compteurs bruts pour l’aperçu. Avant le démarrage, la fenêtre de contrôle couvre au moins `settings.stability` secondes selon les horodatages de capture. À chaque analyse, un point en interaction doit se trouver dans un rayon de 10 % de la hauteur d’image autour du même point de départ. L’ordre des détections peut changer. Deux personnes proches peuvent se relayer au même endroit.

Le lecteur conserve uniquement les points d’interaction et les horodatages nécessaires à cette vérification. Une capture sans point valide avant le démarrage, une interruption de caméra ou une réinitialisation efface cette fenêtre. Pendant la visite, le délai avant pause s’applique sans exiger d’immobilité.

## Écrire les types avant le comportement

1. Lire [tsconfig.json](../tsconfig.json), les types du module et ses appelants. Réutiliser ou dériver les contrats existants avec `Pick`, `Omit` ou un accès indexé quand c’est plus simple. Définir les entrées, la sortie et les cas d’échec avant d’implémenter.
2. Traiter les données externes comme `unknown`. Contrôler leur structure à l’exécution. Dans [parseConfig](../src/composables/config.ts), le JSON est validé avant de remplacer la configuration active. Une annotation de retour seule ne valide aucune donnée.
3. Relancer `npm run check` après chaque changement de contrat. En cas d’échec, lire le diagnostic précis et corriger le producteur ou l’appelant. Tester un cas valide et un cas rejeté. Revoir ensuite le diff et ses effets sur les autres modes.

## Ce qui bloque la compilation

`npm run build` exécute `npm run check` avant Vite+. Cette commande regroupe trois contrôles.

- **TypeScript** vérifie les sources, le worker, les scripts, les tests et la configuration en mode strict avec `noImplicitAny`.
- **[Oxlint via Vite+](../vite.config.ts)** refuse `any` explicite, affectations, appels, arguments, accès et retours non sûrs, assertions de type non sûres, assertions de non-nullité et directives de suppression TypeScript. Il interdit les accès réseau directs aux pages, aux opérateurs et aux vues. Les vues ne naviguent pas et n’accèdent pas au stockage. Une page délègue aussi le stockage.
- **[Tests d’architecture](../tests/architecture.test.ts)** et tests unitaires vérifient les couches, les imports dynamiques, les réexports, les références de types, les workers, les désactivations du lint et les comportements métier.

Le vérificateur de types ignore les déclarations de bibliothèques avec `skipLibCheck` à cause d’un doublon WebGPU entre le DOM de TypeScript et `@webgpu/types`, référencé par MediaPipe. Les contrats importés restent utilisés pour contrôler notre code. Réessayer `npm run typecheck -- --skipLibCheck false` lors d’une mise à jour.

Les contrôles statiques couvrent les dépendances déclarées et les usages directs des API listées. La revue vérifie aussi la séparation réelle des responsabilités. Pour un opérateur qui coordonne plus de trois sujets, identifier quelle règle ou quel effet peut être isolé. Vérifier qu’on peut remplacer cet opérateur en réassemblant ses dépendances et qu’on peut retirer une fonctionnalité sans réécrire les autres.

Pour les essais par couche, utiliser les tests unitaires sur les règles, les scénarios Playwright sur les interactions et le rendu, puis [la recette sur appareil](RECETTE.md) pour l’installation.

Les consignes de travail reprennent les recommandations de [Nael M. Awadallah sur TypeScript et les agents de code](https://dev.to/naelawadallah/why-your-ai-coding-agent-keeps-breaking-typescript-and-how-to-fix-it-2623). Les règles de lint sont centralisées selon [le guide de Vite+](https://viteplus.dev/guide/lint).

## Détection sur une machine peu puissante

Un navigateur peut émuler WebGL en logiciel. Le worker vérifie le moteur disponible sur son contexte de test à l’aide de [l’extension WebGL facultative](https://developer.mozilla.org/en-US/docs/Web/API/WEBGL_debug_renderer_info). Pour les moteurs logiciels connus, il privilégie le CPU pour MediaPipe et garde WebGL pour le film. Si le navigateur masque cette information ou utilise l’accélération matérielle, le GPU reste prioritaire. Le nom du moteur reste dans le worker.

En cas d’échec de l’initialisation, essayer l’autre moteur. Si le worker ne peut pas fonctionner, garder le repli sur le fil principal. Une analyse trop ancienne ne peut pas autoriser la lecture. Pour diagnostiquer un ralentissement, vérifier **Réglages avancés → Diagnostic** puis comparer le moteur, le temps de calcul et l’âge de la dernière capture. Conserver les seuils de fraîcheur et les tests de progression du film.
