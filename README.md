# Présence

Lecteur vidéo WebGL piloté par la caméra. La démo démarre en pause et demande l’accès à la caméra dès son chargement. Sur ordinateur, un visage ou un corps suffit pour lancer la lecture. Sur mobile, le visage doit être orienté vers l’écran. La détection estime l’orientation de la tête, sans suivre les yeux.

## Lancer en local

Depuis la racine du dépôt, avec Python 3, lancer le serveur puis ouvrir [localhost:8765](http://localhost:8765).

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Sous Windows, remplacer `python3` par `py`. Les fichiers de `dist/` sont les sources directement servies par le navigateur. Aucune compilation nécessaire. Pour un autre appareil, servir ce dossier en HTTPS.

La vidéo locale et les images de la caméra restent dans le navigateur. Une connexion Internet permet de charger MediaPipe depuis jsDelivr et les modèles depuis Google. **Partager** copie ou envoie le lien du lecteur avec sa démo. Le fichier choisi sur l’appareil reste local.

## Utilisation

- **Changer la vidéo** permet de choisir un fichier local. Pour Safari et Chrome, privilégier MP4 H.264 avec audio AAC.
- **Debug** ou **Espace** affiche l’aperçu caméra, le diagnostic et les réglages. Pour changer de mode, arrêter la caméra, sélectionner le mode puis la réactiver.
- **Arrêter** coupe la caméra et suspend la lecture, même si le navigateur attend encore une autorisation.
- Si le navigateur bloque la demande, le bouton de réessai sollicite la caméra pendant un geste utilisateur. [Le test caméra](dist/camera-test.html) isole la demande native sans WebGL ni MediaPipe.

## Où modifier le comportement

| Fichier dans `dist/` | Responsabilité |
| --- | --- |
| `app.js` | Relier les contrôles, la session et la boucle de rendu |
| `presence-policy.mjs` | Définir les modes, l’ordre des tâches, les critères de présence et l’angle |
| `presence.mjs` | Appliquer le délai avant pause et écarter les images trop anciennes |
| `camera-access.mjs` | Gérer l’autorisation, la durée de vie du flux et la cadence d’analyse |
| `inference.js`, `detection-worker.js` | Exécuter l’analyse dans un worker avec repli sur le fil principal |
| `detector.js` | Charger le SDK, le WASM et les modèles, puis normaliser les résultats |
| `player.js`, `renderer.js` | Piloter la vidéo et afficher ses images dans WebGL |
| `debug.js` | Afficher les mesures et dessiner l’aperçu annoté |
| `index.html`, `style.css` | Définir les contrôles, leurs valeurs initiales et la mise en page |

Pour combiner les tâches existantes dans un nouveau mode, ajouter une entrée à `modes` dans `presence-policy.mjs`. Le sélecteur est généré à partir de cette liste. Le détecteur suit l’ordre des tâches et s’arrête à la première présence. Si le mode par défaut est supprimé, le premier mode disponible prend le relais. Conserver au moins un mode. Une tâche qui nécessite un nouveau modèle demande aussi un adaptateur dans `detector.js`.

## Tests

Avec Node.js 20 ou plus récent, lancer les tests unitaires hors ligne avec `npm test`. Ils couvrent les seuils, le délai, les résultats périmés, l’ajout et le retrait de modes ainsi que le nettoyage après un échec d’initialisation.

Pour les tests navigateur, installer Google Chrome et Python 3, puis exécuter les commandes suivantes.

```sh
npm ci
npx playwright install --with-deps webkit
npm run test:browser
```

Playwright démarre son serveur sur le port 18765. Les photos de test sont téléchargées à la première exécution dans `tests/fixtures/`. Les parcours de lecture passent ces images à MediaPipe via une caméra simulée. Les tests de concurrence contrôlent les réponses tardives. Les contrôles spécifiques aux permissions de Chrome et à la perte de contexte WebGL s’exécutent sous Chrome uniquement.

Utiliser `npm run test:chrome` ou `npm run test:webkit` pour cibler un moteur. WebKit automatisé ne suffit pas à valider le dialogue d’autorisation, la caméra et la lecture avec son sur un iPhone physique.
