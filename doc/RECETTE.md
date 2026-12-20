# Valider Présence sur place

Cette fiche sert à tester l’installation avec l’artiste et à reproduire un problème loin de la salle. Partir de la [démo publique](https://presence-cinema-1122.gabrielstuff.chatgpt.site/) ou du site HTTPS à valider. Noter l’adresse réellement ouverte et la version du code si elle est connue.

**Sur ordinateur, appuyer sur X pour ouvrir les réglages. Sur mobile, ouvrir directement `/reglages` sur le site à tester.** Les réglages s’enregistrent automatiquement. Pour revenir au film avec les médias locaux chargés, choisir **Enregistrer** ou appuyer sur **X**.

## Changer de machine sans perdre les réglages

1. Sur la machine d’origine, choisir **Exporter en JSON** dans les réglages. Garder `presence.json`, le film et les pistes audio ensemble, en dehors du dépôt public.
2. Sur la nouvelle machine ou le nouveau domaine, ouvrir `/reglages`, autoriser la caméra et importer le JSON. Sélectionner à nouveau les fichiers marqués **Relier**. Vérifier l’ordre des contrebasses.
3. Vérifier le cadrage sur l’image réelle. Les points sont relatifs à la largeur et à la hauteur du cadre. Un changement de position, d’angle ou de format de caméra peut déplacer la zone au sol.
4. Si l’installation d’origine est inaccessible, repartir de la démo. Le lien partagé ne contient aucun fichier personnel ni réglage de la salle.

## Essais à réaliser

Pour vérifier les valeurs par défaut sans modifier une installation existante, utiliser un profil de navigateur vierge.

| Essai | Geste | Résultat attendu |
| --- | --- | --- |
| Safari sur iPhone | Ouvrir directement le site en HTTPS, avec l’accès caméra réglé sur « Demander » | Une demande caméra dès le chargement du film. Aucune demande micro. La vidéo reste en pause tant que le visage est hors cadre. |
| Orientation | Se placer face à l’écran, tourner la tête au-delà de la tolérance puis revenir | Lecture, pause après le délai, reprise à la même position. Contrôler l’angle estimé sous **Réglages avancés → Diagnostic**. |
| Chrome sur ordinateur | Entrer dans le cadre puis en sortir. Appuyer sur **X**, puis **Échap** | Un visage ou un corps suffit dans le mode initial. **X** ouvre les réglages, **Échap** les ferme. La barre d’espace ne les ouvre plus. |
| Arrêt et refus | Refuser l’accès, ouvrir les réglages, rétablir l’autorisation puis réessayer. Arrêter la caméra pendant la lecture | L’erreur apparaît uniquement dans les réglages. La reprise est possible après autorisation. L’arrêt libère la caméra et fige le film. |
| Zones | Activer **Utiliser les zones**. Déplacer un point au doigt, retracer un contour et marcher d’une zone à l’autre | Les pieds en attente ne déclenchent rien, même dans une intersection. Le compteur d’interaction augmente à l’entrée dans le tracé plein. |
| Foule | Essayer une visite en solo, puis une visite au seuil choisi. Faire sortir tout le monde | L’accélération varie sans saut avec le groupe. Après la pause, la visite suivante repart lentement à la dernière image. |
| Médias | Charger les fichiers de diffusion, activer le son puis faire deux visites distinctes | Vérifier l’alternance ou le mix choisi, l’entrée des pistes et la reprise sonore. Écouter sur la sortie audio prévue dans la salle. |
| Projection | Ouvrir `/`, déplacer la souris, masquer et réafficher l’onglet | Noir au chargement, puis le film seul, sans curseur, titre, statut, aide ni commande. La reprise dépend d’une détection récente. |
| Plein écran | Toucher le film. Essayer aussi **Plein écran** depuis les réglages | Le film seul occupe l’écran si le navigateur l’autorise, sinon toute la fenêtre. Aucune commande ne réapparaît en sortant du plein écran. |
| Cadrage | Avec un film plus large que l’écran, essayer les deux choix de **Réglages avancés → Cadrage** | **Remplir l’écran** coupe les côtés de façon symétrique par défaut. **Image entière** ajoute des bandes en haut et en bas. Les proportions restent intactes. |
| Session et partage | Charger un film et des sons. Utiliser **Enregistrer**, rouvrir avec **X**, puis **Partager** | Le film et les sons restent chargés. Le lien partagé ouvre la projection `/`. |
| Transfert | Recharger, importer un export valide, puis essayer un JSON invalide | Les réglages valides persistent. Relier les fichiers locaux après rechargement. L’import invalide laisse l’état précédent intact. |

## Si la caméra reste inactive

- Ouvrir le lien directement dans Safari ou Chrome. Sur iPhone, vérifier le réglage de caméra du site dans le menu de la page.
- Tester [la caméra seule](https://presence-cinema-1122.gabrielstuff.chatgpt.site/camera-test.html) ou ouvrir `/camera-test.html` **sur le domaine concerné**. Cette page demande la caméra avec un bouton, sans charger WebGL ni MediaPipe.
- Si le test isolé fonctionne, ouvrir **Réglages avancés → Diagnostic**. Vérifier le moteur, la dernière erreur, le chargement des modèles et l’autorisation de lecture avec son.
- Si le comptage est incorrect, vérifier d’abord que les pieds restent visibles, que les silhouettes se détachent et que le contour d’attente ne recouvre pas le passage.

## Compte rendu à transmettre

```text
Adresse et version testées
Appareil, système, navigateur et versions
Mode de détection et cadrage
Gestes pour reproduire le problème
Résultat attendu et résultat observé
Étape caméra, moteur, dernière erreur
Format du film, nombre de pistes et sortie audio
```

Vérifier le contenu du diagnostic et les noms de fichiers du JSON avant de les partager. Le test automatisé de WebKit utilise une caméra simulée. La validation finale de Safari, des autorisations système et de la sortie audio se fait sur l’iPhone de diffusion.
