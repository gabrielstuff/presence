# Présence

**[Ouvrir les réglages](https://presence.echo-null.com/reglages)** · [Guide illustré](https://presence.echo-null.com/guide) · [PDF en français (6 pages)](src/public/guide/presence.pdf) · [Tester la caméra](https://presence.echo-null.com/camera-test.html)

Le film démarre quand la caméra détecte une personne. Pour une installation en salle, ouvre les réglages sur l’ordinateur qui diffuse le film.

1. Autorise la caméra. Garde le film d’essai *Dérive*.
2. Active **Utiliser les zones**. Avec la caméra près de l’écran face au public, choisis **Pieds**. Vérifie que le point blanc suit les pieds au fond et près de l’écran.
3. [Place quatre repères au sol](#déclencher-à-une-distance-donnée). Choisis **Calibrer en mètres**. Indique les distances mesurées depuis l’écran et le seuil de lecture. Si les pieds sont cachés, [change la position de la caméra](https://presence.echo-null.com/guide/#angles).
4. Dans **Réglages avancés**, garde **Stabilité avant lecture** à **1 s**. Teste un passage, puis un arrêt.

<details>
<summary>Voir les réglages avec une caméra simulée</summary>

![Un point aux pieds de la personne au fond dans la zone d’attente. Deux points aux pieds des personnes proches dans la zone d’interaction.](src/public/guide/salle-reglages.png)

</details>

Si les deux zones sont [côte à côte](https://presence.echo-null.com/guide/#zones), tu peux aussi choisir **Tête**. Étends les deux zones en hauteur pour inclure les têtes des enfants et des adultes. Vérifie les points de face et de profil.

Sans les zones, un visage ou un corps suffit sur ordinateur. Sur mobile, tourne la tête vers l’écran. La tolérance est de 25° par défaut.

## Projeter le film

À l’adresse `/`, l’écran reste noir pendant le chargement, puis seul le film apparaît. La projection ne montre ni titre, ni commandes, ni état, ni aide, ni curseur. Cliquer ou toucher le film demande le plein écran au navigateur. Si celui-ci le refuse, la projection occupe toute la fenêtre.

**Sur ordinateur, appuyer sur X pour ouvrir ou fermer les réglages. Sur mobile, ouvrir directement `/reglages` sur le même site.** On peut aussi taper `/reglages` au clavier pendant la projection. Cette vue regroupe les commandes de caméra, de son et de partage, les erreurs et le diagnostic.

## Ouvrir dans Codex Desktop

Copie cette phrase dans une conversation locale.

> Installe et ouvre https://github.com/gabrielstuff/presence sur mon ordinateur. Lis AGENTS.md, vérifie les prérequis, lance npm start et montre-moi le lecteur. Préserve mes fichiers et ne publie rien.

Avec une copie du projet ouverte et Node.js installé, une commande suffit. `npm start` installe les dépendances manquantes, vérifie le projet puis ouvre le lecteur local. Pour arrêter le serveur, utilise **Ctrl+C**.

[Première installation et modifications](doc/DEMARRAGE.md) · [Reprendre le projet](doc/PIO.md) · [Tester en salle](doc/RECETTE.md) · [Projeter le film](https://presence.echo-null.com/) · [Déployer avec Cloudflare Workers Builds](DEPLOY.md)

## Régler une installation

Dans les réglages, activer **Utiliser les zones** et choisir le **Point de détection** près de l’aperçu caméra.

### Déclencher à une distance donnée

1. Fixe la caméra près de l’écran. Cadre les pieds sur toute la zone utile. Mesure les distances au sol depuis le plan de l’écran.
2. Marque les quatre coins d’un rectangle sur un sol plat. Les deux rangées sont parallèles à l’écran et de même largeur. Place la première au plus près des pieds à détecter. Par exemple, marque les rangées à 1 m et 4 m.
3. Choisis **Pieds** puis **Calibrer en mètres**. Saisis **Près**, **Loin** et un **Seuil** entre les deux, par exemple 2 m. Dans l’image, touche le coin proche gauche, le proche droit, le lointain droit puis le lointain gauche. Choisis **Appliquer**.
4. Marche dans le rectangle. Compare les distances affichées aux mesures au sol, au centre et des deux côtés. Dans cet exemple, de 1 m à moins de 2 m, le film peut démarrer. De 2 m à 4 m, les personnes attendent. Hors du rectangle, même devant la première rangée, personne ne compte.
5. Modifie **Démarrer à moins de** pour déplacer la limite. Recalibre après tout changement de position, de zoom ou de cadrage. Des pieds cachés peuvent donner une valeur fausse ou absente.

Les repères et le seuil suivent les réglages locaux et le fichier JSON. **Revenir au tracé libre** retire la calibration et retrouve les deux contours précédents. Les autres points de détection utilisent ces contours.

### Choisir le point de détection

| Choix | Cadrage |
| --- | --- |
| Pieds (par défaut) | Les pieds sont visibles au sol. |
| Bassin | Les hanches restent visibles quand les pieds sont masqués. |
| Tête | La tête est visible de face ou de profil. |
| Centre du corps | Les épaules et les hanches sont dans le cadre. |
| Plafond · vue verticale | La caméra est fixe et pointe droit vers le sol. |

**Au plafond**, laisser le champ vide pendant **2 secondes** à l’activation ou au redémarrage. Le lecteur compare les silhouettes au fond vide, sans avoir besoin du visage ni de MediaPipe. Si quelqu’un était dans le cadre ou si la scène change, dégager le champ et choisir **Recalibrer à vide**. Les ombres, les objets déposés et les visiteurs qui se touchent peuvent fausser le comptage.

### Tracé libre et projection

1. Traverser le cadre. Un point blanc par personne détectée indique la position utilisée, même hors des zones.
2. Placer **Attente** et **Interaction** dans l’ordre voulu, à gauche, à droite, en haut ou en bas.
   - Faire glisser l’intérieur d’une zone au doigt ou à la souris pour la déplacer en bloc. En cas de chevauchement, sélectionner d’abord son nom.
   - Tirer un sommet pour ajuster la forme. Pour refaire le contour, choisir **Retracer**, poser de 3 à 24 points puis **Valider**.
   - **Inverser les zones** échange leurs rôles sans les redessiner.
3. Vérifier les compteurs en marchant, puis s’arrêter dans la zone d’interaction. Par défaut, le film démarre après 1 seconde de stabilité. L’attente hachurée est prioritaire en cas de chevauchement. Après un changement de cadrage ou de point de détection, vérifier à nouveau les contours.
4. Ajuster **Foule** avec les boutons − et +. À partir du nombre choisi, l’accélération est maximale. Le lecteur suit jusqu’à 12 silhouettes.
5. Dans **Médias**, choisir une vidéo, une voix et éventuellement plusieurs pistes de contrebasse. Préférer un MP4 H.264 avec audio AAC pour Safari et Chrome.
6. Dans **Réglages avancés → Cadrage**, le choix par défaut **Remplir l’écran** recadre l’image au centre sans la déformer. Choisir **Image entière** pour garder tous les bords, avec des bandes noires si nécessaire.
7. Choisir **Enregistrer** pour sauvegarder et revenir au film, ou **Plein écran** à côté de **Médias** pour projeter directement. La croix **×** et les touches **X** ou **Échap** ferment aussi les réglages. Ces actions conservent les médias chargés. Sur mobile, après **Enregistrer**, utiliser le bouton de retour du navigateur pour rouvrir les réglages sans perdre le film.

Dans **Réglages avancés → Stabilité avant lecture**, choisir une durée de 0 à 5 secondes. À 0 s, le film démarre dès l’entrée. Sinon, au moins un point d’interaction doit rester près de sa position initiale pendant la durée choisie. Les points et les compteurs restent visibles pendant la vérification. Cette règle s’applique uniquement avec **Utiliser les zones**, pour tous les points de détection. Elle réduit les déclenchements au passage. Une personne qui marche lentement peut encore déclencher le film.

Une fois la lecture lancée, les visiteurs peuvent bouger. En mode installation, la vitesse augmente progressivement de 10 % à 100 % en 18 secondes pour une personne, en 6 secondes à partir de trois personnes. Le film reste sur sa dernière image après 0,8 seconde d’absence. À la prochaine visite, la stabilité est vérifiée à nouveau et le film reprend à vitesse lente. **Délai avant pause** règle séparément la durée d’absence tolérée. Les **Réglages avancés** permettent aussi de modifier la boucle, le mode de détection, la tolérance du visage et le mixage.

Les familles de sons alternent à chaque visite par défaut. Les contrebasses entrent progressivement dans le mix selon l’ordre des fichiers. Les pistes tournent à leur vitesse d’origine avec une option de reprise ou de redémarrage. La synchronisation est approximative. Le navigateur peut demander un geste pour activer le son.

## Sauvegarde et partage

Le navigateur enregistre automatiquement les réglages et les noms des fichiers pour ce site. Le choix du point de détection figure aussi dans le JSON. Les anciens fichiers utilisent **Pieds**. Le fond de la vue verticale reste en mémoire pendant la session et ne figure jamais dans l’export.

En cas d’erreur de sauvegarde ou de modification dans un autre onglet, exporter en JSON avant de recharger. Pour changer d’appareil ou de site, choisir **Exporter en JSON**, puis **Importer** sur l’autre appareil. Après un rechargement, sélectionner à nouveau les médias marqués **Relier**. **Partager le lien** envoie uniquement l’adresse de la projection `/`.

Dans les réglages, le bouton caméra coupe le flux et suspend la lecture. En cas de refus, vérifier les autorisations du site puis choisir **Réessayer**. Consulter **Réglages avancés → Diagnostic** ou ouvrir `/camera-test.html` sur le même site pour tester la caméra seule.

Les images de la caméra, le film et les sons restent sur l’appareil. Les modes utilisant MediaPipe chargent le module compilé avec le site, WebAssembly depuis jsDelivr et les modèles depuis Google. [MediaPipe indique](https://github.com/google-ai-edge/mediapipe#privacy-notice) que ses API transmettent aussi à Google des mesures d’utilisation et de performance.

## Développement

Utiliser la version de Node indiquée dans [`.node-version`](.node-version). L’application, le worker, les tests et la configuration Vite+ sont écrits en TypeScript strict. Les [consignes de contribution](AGENTS.md) précisent les règles du projet.

```sh
npm start
```

Pour préparer un dossier vierge sans lancer le serveur, utiliser `npm run setup`. Pour reprendre le développement avec les dépendances installées, utiliser `npm run dev` et ouvrir l’URL indiquée. La caméra nécessite HTTPS en dehors de localhost. Vite+ sert les sources de [`src/`](src/) à partir de [`vite.config.ts`](vite.config.ts). La commande `npm run build` vérifie les types, les règles de lint, les dépendances entre couches et les tests unitaires avant de produire `build/`. Utiliser `npm run preview` pour ouvrir cette compilation, puis `/camera-test.html` pour isoler la demande d’accès à la caméra.

La [description des cinq couches](doc/ARCHITECTURE.md) explique les dépendances autorisées et les protections contre `any`.

| Emplacement dans `src/` | Responsabilité |
| --- | --- |
| `pages/main.ts` | Démarrer le lecteur et signaler un échec dans les réglages |
| `orchestrators/app.ts`, `camera-test.ts` | Coordonner le lecteur ou tester la caméra isolément |
| `operators/player.ts`, `controls.ts` | Piloter la vidéo, le plein écran et le partage |
| `operators/settings.ts`, `debug.ts`, `zones.ts` | Relier la configuration, le diagnostic et le dessin |
| `presenters/dom.ts`, `renderer.ts` | Accéder aux éléments typés et afficher les images dans WebGL |
| `composables/presence-policy.ts`, `presence.ts` | Définir les modes, les points de détection, l’occupation et le délai de pause |
| `composables/overhead.ts`, `overhead-engine.ts` | Calibrer le fond et repérer les silhouettes en vue verticale |
| `composables/floor.ts`, `operators/floor.ts` | Calculer la distance au sol et placer les repères |
| `composables/camera-access.ts`, `camera-policy.ts` | Gérer l’autorisation, la durée de vie du flux et la cadence d’analyse |
| `composables/inference.ts`, `detection-worker.ts`, `detection-types.ts`, `detector.ts` | Charger les modèles, analyser dans un worker avec repli sur le fil principal |
| `composables/config.ts`, `settings-storage.ts`, `geometry.ts`, `score.ts` | Valider les réglages et les contours, calculer la vitesse et piloter le mixage |

## Vérifications

```sh
npm run check
npx playwright install --with-deps webkit
npm run test:browser
```

`npm run check` enchaîne `npm run typecheck`, `npm run lint` et `npm test`. Node exécute les tests unitaires TypeScript directement, hors ligne après installation. Les tests navigateur nécessitent Google Chrome, WebKit et un accès aux modèles et photos de référence. Playwright sert le résultat de Vite+ sur le port 18765. Les tests couvrent les autorisations, les réponses tardives, le déplacement de deux personnes, la vitesse, le dessin tactile et le transfert JSON. Utiliser `npm run test:chrome` ou `npm run test:webkit` pour cibler un moteur. Valider aussi sur l’iPhone de diffusion le dialogue natif, le son et les médias réels.

Le [contrôle GitHub verify](.github/workflows/verify.yml) est prévu pour les demandes de fusion vers `main` et les envois sur cette branche. Il ne publie aucun fichier. Les protections de branche se règlent séparément dans GitHub.
