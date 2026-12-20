# Présence

Lecteur vidéo WebGL piloté par la caméra. Le film d’essai *Dérive* s’ouvre en pause et demande la caméra immédiatement. Sur ordinateur, un visage ou un corps suffit. Sur mobile, le visage doit être orienté vers l’écran, avec une tolérance de 25° par défaut. La détection estime l’orientation de la tête.

[Essayer Présence](https://presence-cinema-1122.gabrielstuff.chatgpt.site/) · [Déployer avec Cloudflare Workers Builds](DEPLOY.md)

## Régler une installation

1. Ouvrir **Réglages** ou appuyer sur **Espace**. L’aperçu montre le champ de la caméra dans le sens de la capture. Placer la caméra de façon à voir les pieds des visiteurs.
2. Activer **Utiliser les zones**. Choisir **Attente** ou **Interaction** et déplacer les points directement sur l’image. Pour remplacer un contour, choisir **Retracer**, poser de 3 à 24 points dans l’ordre, puis **Valider**.
3. Vérifier les compteurs en traversant l’espace. L’attente hachurée est prioritaire en cas de chevauchement. Seules les personnes en interaction déclenchent le film. La position des pieds dans le cadre détermine la zone. Si la caméra bouge, vérifier à nouveau les contours.
4. Ajuster **Foule** avec les boutons − et +. À partir du nombre choisi, l’accélération est maximale. Le modèle recherche jusqu’à 12 silhouettes. Des pieds cachés ou trop petits peuvent fausser le compte.
5. Dans **Médias**, choisir une vidéo, une voix et éventuellement plusieurs pistes de contrebasse. Le sélecteur à côté du titre du film permet aussi de changer la vidéo. Préférer un MP4 H.264 avec audio AAC pour Safari et Chrome.
6. Revenir au film et passer en plein écran pour masquer les commandes. **Échap** ou un toucher en haut à droite permet d’en sortir.

En mode installation, la vitesse augmente progressivement de 10 % à 100 % en 18 secondes pour une personne, en 6 secondes à partir de trois personnes. Le film reste sur sa dernière image après 0,8 seconde d’absence. À la prochaine entrée, il reprend à vitesse lente. Les **Réglages avancés** permettent de modifier ces valeurs, la boucle, le mode de détection, la tolérance du visage et le mixage.

Les familles de sons alternent à chaque visite par défaut. Les contrebasses entrent progressivement dans le mix selon l’ordre des fichiers. Les pistes tournent à leur vitesse d’origine avec une option de reprise ou de redémarrage. La synchronisation est approximative. Le navigateur peut demander un geste pour activer le son.

## Sauvegarde et partage

Les réglages et les noms de fichiers sont enregistrés dans le navigateur pour cette adresse. Pour changer d’appareil ou de site, choisir **Exporter en JSON**, puis **Importer** sur l’autre appareil. Les médias doivent être sélectionnés à nouveau après rechargement. **Partager** envoie uniquement le lien du lecteur avec sa démo.

Les images de la caméra, le film et les sons restent sur l’appareil. La détection nécessite une connexion pour charger MediaPipe depuis jsDelivr et les modèles depuis Google. Le bouton caméra coupe le flux et suspend la lecture. En cas de refus, vérifier les autorisations du site puis choisir **Réessayer**. Le [test caméra](dist/camera-test.html) isole la demande native.

## Développement

Utiliser la version de Node indiquée dans [`.node-version`](.node-version). Vite+ est installé par npm.

```sh
npm ci
npm run dev
```

Ouvrir l’URL locale indiquée. La caméra nécessite HTTPS en dehors de localhost. Les sources se trouvent dans `dist/`. La commande `npm run build` produit `build/`, servi localement par `npm run preview`.

| Module dans `dist/` | Responsabilité |
| --- | --- |
| `app.js` | Relier la session, les réglages et le rendu |
| `presence-policy.mjs`, `presence.mjs` | Définir les modes, l’orientation, l’occupation et le délai de pause |
| `camera-access.mjs` | Gérer l’autorisation, la durée de vie du flux et la cadence d’analyse |
| `inference.js`, `detection-worker.js`, `detector.js` | Charger les modèles, analyser dans un worker avec repli sur le fil principal |
| `config.mjs`, `settings.js` | Définir, afficher, valider, sauvegarder et échanger les réglages |
| `debug.js`, `zones.js`, `geometry.mjs` | Afficher la caméra et les mesures, tracer et valider les zones |
| `score.js` | Calculer la vitesse et piloter le mixage des pistes |
| `player.js`, `renderer.js` | Piloter la vidéo et afficher ses images dans WebGL. Le grain génératif s’applique uniquement à *Dérive* |

## Vérifications

```sh
npm test
npx playwright install --with-deps webkit
npm run test:browser
```

Les tests unitaires fonctionnent hors ligne après installation. Les tests navigateur nécessitent Google Chrome, WebKit et un accès aux modèles et photos de référence. Playwright sert le résultat de Vite+ sur le port 18765. Les tests couvrent les autorisations, les réponses tardives, le déplacement de deux personnes, la vitesse, le dessin tactile et le transfert JSON. Utiliser `npm run test:chrome` ou `npm run test:webkit` pour cibler un moteur. Valider aussi sur l’iPhone de diffusion le dialogue natif, le son et les médias réels.
