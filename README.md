# Présence

Lecteur vidéo WebGL contrôlé par la présence d'un corps ou d'un visage. La caméra est demandée dès le chargement de la démo. Espace affiche/masque le diagnostic (hors champs et boutons pour préserver leur comportement clavier). Un bouton Debug permet le même accès sur mobile.

## Démarrage local

Depuis la racine du dépôt, exécuter `python3 -m http.server 8765 --bind 127.0.0.1 --directory dist` et ouvrir http://localhost:8765. Une connexion Internet est nécessaire pour MediaPipe. Les anciens tests navigateur qui attendent un clic sur Lancer sont à adapter au démarrage automatique.

## Dépendances vérifiées en ligne le 22 novembre 2026

`npm view @mediapipe/tasks-vision dist-tags --json` retourne `latest: 1.2.3` et `nightly: 1.3.0-rc.20261122`. Le module et les fichiers WASM sont épinglés ensemble à 1.2.3. Les préversions ne sont pas utilisées.

- Registre : https://registry.npmjs.org/@mediapipe/tasks-vision
- Notes de version : https://github.com/google-ai-edge/mediapipe/releases/tag/v1.2.3
- Navigateurs supportés : https://developers.google.com/edge/mediapipe/solutions/setup_web
- Traitement synchrone et Web Workers : https://developers.google.com/edge/mediapipe/solutions/tasks
- Modèle de pose et options : https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web
- Politique vidéo Safari : https://webkit.org/blog/6784/new-video-policies-for-ios/
- Synchronisation des images vidéo : https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback

Les modèles de présence sont BlazeFace short range et Pose Landmarker Lite, téléchargés depuis les URL versionnées du catalogue Google. La version des modèles est indépendante de celle du SDK. Le modèle Lite réduit le coût de calcul ; la détection d'un seul corps suffit à établir une présence.

## Exécution et compatibilité

Servir `dist/` par HTTPS (ou localhost pour développer). Aucun build nécessaire. Les dépendances et modèles sont téléchargés au démarrage ; une connexion réseau est nécessaire à leur premier chargement. Le fichier vidéo et les images caméra ne sont pas envoyés par l'application.

Safari et Chrome modernes avec WebAssembly SIMD et WebGL sont ciblés. Utiliser de préférence MP4/H.264, audio AAC. Le support d'un conteneur WebM dépend des codecs du navigateur et du système. `muted` et `playsinline` sont activés par défaut. Un bouton permet d'autoriser explicitement la lecture lorsqu'un navigateur la bloque. Le plein écran possède un repli CSS.

## Optimisations et reprises

- Web Worker avec ImageBitmap transférable, une seule analyse en cours, images libérées après calcul.
- Vérification de WebGL2 hors écran ; repli sur le fil principal si indisponible ou si le worker échoue pendant l'inférence.
- Délégué GPU avec repli CPU à l'initialisation.
- Mode VIDEO, suivi temporel et masques de segmentation désactivés.
- Détection du visage en premier ; détection du corps seulement si aucun visage n'est trouvé.
- Cadence adaptative de 2 à 10 analyses/s selon le coût, caméra 640×480 visée.
- Rendu sur nouvelles images via requestVideoFrameCallback, repli requestAnimationFrame ; texSubImage2D réutilise la texture et DPR plafonné à 2.
- Pause quand l'onglet est masqué, caméra interrompue, résultat périmé ou contexte WebGL perdu. Résultats antérieurs à un changement de fichier/visibilité ignorés.

La détection mesure la présence dans le champ de la caméra, pas l'occupation réelle de toute une pièce. Le délai de pause commence à la dernière présence détectée ; la cadence et le temps de calcul ajoutent leur latence.

## Vérifications du 22 novembre 2026

Tests automatisés avec un flux caméra synthétique contenant alternativement une image de personne et une image vide. Les modèles MediaPipe et les appels d'inférence sont réels, pas simulés. Vidéo MP4 H.264 générée avec FFmpeg.

- Google Chrome 152.0.7977.82 : corps, visage, mode combiné, pause initiale, lecture à la présence, pause à l'absence, reprise sans remise à zéro et arrêt caméra validés.
- WebKit Playwright 27.2 : mode combiné et visage, mêmes transitions validées ; repli sur le fil principal GPU exercé.
- Raccourci Espace et bouton debug validés ; raccourci ignoré dans les champs et boutons.
- Chrome : refus caméra et nouvelle tentative, largeur mobile 390 px, plein écran CSS et sortie Échap, perte du contexte WebGL validés.
- Vérification syntaxique des trois modules JavaScript réussie.

Limite : WebKit Linux n'est pas Safari sur macOS/iOS. Ces tests n'établissent pas la fiabilité de la caméra, des codecs matériels et de toutes les politiques de lecture sur un appareil Apple réel. Un essai Mac/iPhone reste nécessaire, notamment avec le son activé et les réglages de lecture automatique de l'utilisateur. Le GPU de ce serveur est émulé : ses temps de calcul ne sont pas représentatifs d'un ordinateur ou téléphone.

### Reproduire

Installer les dépendances de développement (`npm install`) puis `npx playwright install --with-deps webkit`. Le test Chrome utilise `/usr/bin/google-chrome`. Les tests WebKit sous Linux activent le rendu logiciel et désactivent la composition pour cet environnement sans écran.

Préparer `tests/fixtures/pose.jpg` depuis `https://storage.googleapis.com/mediapipe-assets/pose.jpg`, `portrait.jpg` depuis `https://storage.googleapis.com/mediapipe-assets/portrait.jpg`, et générer une vidéo :

```sh
ffmpeg -f lavfi -i testsrc=size=640x360:rate=24 -t 12 -pix_fmt yuv420p -c:v libx264 tests/fixtures/test.mp4
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Puis `npm run test:chrome`, `npm run test:webkit` et `npm run test:edge`. `node tests/check.cjs webkit face` vérifie le visage séparément. Les images de test et captures ne sont pas publiées.


## Mode mobile face à l’écran

Le mode par défaut est `facing` sur un appareil annoncé mobile ou avec pointeur principal grossier sans survol ; sinon `both` pour la présence desktop. Cette heuristique reste modifiable via le sélecteur avant d'activer la caméra. La caméra frontale est demandée via `facingMode: {ideal: 'user'}`. La sélection finale dépend des caméras offertes par le navigateur.

Le mode mobile charge Face Landmarker (modèle float16 version 1 du catalogue officiel) avec les matrices de transformation activées. Le cône de tolérance est réglé à 25° par défaut (5 à 60°). L'angle de la normale du visage à l'axe caméra est calculé à partir de la troisième colonne de la matrice 4×4, sans translation ni échelle. Il combine la rotation horizontale et verticale de la tête ; une inclinaison latérale seule ne compte pas comme un détournement. Une matrice absente ou invalide ne déclenche jamais la lecture. Ce n'est pas une estimation du regard des yeux.

Une présence hors du cône cesse de renouveler la présence acceptée : le délai avant pause existant s'applique. Changer la tolérance suspend immédiatement la lecture jusqu'à une nouvelle analyse valide. Le debug affiche angle estimé et seuil. Le mode desktop conserve la détection corps ou visage sans condition d'orientation.

Sources vérifiées :
- https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker
- https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/tasks/web/vision/face_landmarker/face_landmarker.ts
- https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/framework/formats/matrix_data.proto (stockage column-major)
- https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/libs/geometry_pipeline.cc

Validation supplémentaire : tests mathématiques sur les rotations horizontales/verticales, inclinaison latérale, échelle, données invalides et bornes de tolérance. Chrome 152 et WebKit 27.2 : inférence réelle sur portrait, pause pour visage visible hors seuil (5°), reprise avec seuil 25°, pause/reprise à l'absence/retour. Tests mobiles simulés : sélection automatique, réglage du seuil, changement manuel vers desktop, debug tactile et absence de débordement horizontal. Régression du mode présence desktop validée sous Chrome. Les essais sur téléphone physique restent à réaliser.

Commandes : `npm run test:policy`, `npm run test:mobile`, `node tests/check.cjs chrome facing`, `node tests/check.cjs webkit facing`.


## Interface simplifiée et partage public

La page démarre avec une vidéo de démonstration originale de 10 secondes, muette, H.264, environ 58 Ko, intégrée au déploiement. Autoriser la caméra dès l’ouverture. Le choix d'une vidéo locale reste optionnel via Changer la vidéo. Aucune vidéo n'est lue avant détection.

Réglages et aperçu caméra sont regroupés dans Debug (bouton ou Espace). L'aperçu utilise un canvas ; la vidéo caméra source reste disponible pour l'inférence sans occuper la page. Partager utilise le partage natif, sinon copie le lien, sinon affiche un champ à copier. Le lien partage l'application et sa démo ; un fichier local choisi par un visiteur n'est pas téléversé ou partagé.

La demande utilisateur autorise désormais l'accès public, sans compte. Validation : affichage desktop/mobile, démo initialement en pause, ouverture du debug et copie du lien ; parcours avec démo intégrée sous Chrome et WebKit (présence desktop et orientation mobile). Une première exécution WebKit en concurrence avec plusieurs navigateurs a expiré ; le parcours isolé a réussi. Validation sur appareils physiques toujours à effectuer.

`PRESENCE_DEMO=1 node tests/check.cjs webkit facing` teste la démo sans importer de vidéo.

## Diagnostic de l'autorisation caméra

L'appel natif getUserMedia est effectué immédiatement au chargement de la vidéo, avant tout import distant et chargement de modèle. Les étapes permission, ouverture du flux et détection sont distinguées. Un NotAllowedError de lecture vidéo n'est plus présenté comme un refus d'accès caméra. Les politiques d'iframe bloquantes sont détectées ; une aide Safari et un lien vers un nouvel onglet sont proposés en cas de blocage. Après 8 secondes sans réponse, l'aide apparaît sans interrompre la demande native. Une réponse tardive à une demande remplacée libère ses pistes sans modifier la nouvelle session.

Safari peut mémoriser une autorisation ou un refus et ne pas réafficher de dialogue. Le site ne peut pas forcer ce dialogue ni modifier le réglage du navigateur. La cause exacte du problème signalé sur iPhone n'a pas été reproduite sur un iPhone physique.

Sources : https://support.apple.com/fr-fr/guide/iphone/-iphb01fc3c85/ios et https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia

Tests supplémentaires : appel réel getUserMedia dans le geste utilisateur sous Chrome avec caméra synthétique native ; permission refusée puis accordée, nouvelle tentative réussie ; politique camera interdite dans une iframe ; rejet de play() distinct du refus caméra. Régression du parcours visage/démo sous WebKit réussie. Exécuter `node tests/permissions.cjs` avec le serveur local démarré et Playwright installé.

### Diagnostic caméra iPhone

`/camera-test.html?v=6` is an isolated, inline classic-script camera probe with no application imports, WebGL, CDN or MediaPipe dependency. The native camera request runs directly in the tap handler. Visible stage codes separate script initialization, request pending/rejected, permission granted and preview failure. Copying the diagnostic is user initiated; no diagnostic or camera data is uploaded. This is a diagnostic aid, not evidence that the reported physical iPhone issue is resolved.

### Automatic camera startup (v7)

Video `loadstart` requests the camera automatically, including the built-in demo. It does not wait for decoded frames because iOS may defer video preloading. Each video selection allows one automatic attempt; seeking/repeated media events cannot reopen a stopped camera or repeatedly prompt after denial. Retry and reactivation are explicit fallback controls. Physical iPhone verification remains outstanding.
