# Valider Présence sur place

Pour préparer la salle, suivre le [guide illustré](../src/public/guide/presence.pdf). Ouvrir les [réglages de Présence](https://presence.echo-null.com/reglages) sur l’ordinateur qui diffuse le film. Pour tester une autre version, noter son adresse et sa référence.

**Sur ordinateur, appuyer sur X pour ouvrir les réglages. Sur mobile, ouvrir directement `/reglages` sur le site à tester.** Les réglages s’enregistrent automatiquement. Pour revenir au film avec les médias locaux chargés, choisir **Enregistrer** ou appuyer sur **X**.

## Changer de machine sans perdre les réglages

1. Sur la machine d’origine, choisir **Exporter en JSON** dans les réglages. Garder `presence.json`, le film et les pistes audio ensemble, en dehors du dépôt public.
2. Sur la nouvelle machine ou le nouveau domaine, ouvrir `/reglages`, autoriser la caméra et importer le JSON. Sélectionner à nouveau les fichiers marqués **Relier**. Vérifier l’ordre des contrebasses.
3. Vérifier le point de détection et les contours sur l’image réelle. Ils dépendent du cadrage. Le JSON conserve le choix du point. Un ancien fichier sans ce réglage reprend **Pieds**. En vue verticale, refaire la calibration sur place.
4. Si l’installation d’origine est inaccessible, repartir de la démo. Le lien partagé ne contient aucun fichier personnel ni réglage de la salle.

## Essais à réaliser

Pour vérifier les valeurs par défaut sans modifier une installation existante, utiliser un profil de navigateur vierge.

| Essai | Geste | Résultat attendu |
| --- | --- | --- |
| Safari sur iPhone | Ouvrir directement le site en HTTPS, avec l’accès caméra réglé sur « Demander » | Une demande caméra dès le chargement du film. Aucune demande micro. La vidéo reste en pause tant que le visage est hors cadre. |
| Orientation | Se placer face à l’écran, tourner la tête au-delà de la tolérance puis revenir | Lecture, pause après le délai, reprise à la même position. Contrôler l’angle estimé sous **Réglages avancés → Diagnostic**. |
| Chrome sur ordinateur | Entrer dans le cadre puis en sortir. Appuyer sur **X**, puis **Échap** | Un visage ou un corps suffit dans le mode initial. **X** ouvre les réglages, **Échap** les ferme. La barre d’espace ne les ouvre plus. |
| Arrêt et refus | Refuser l’accès, ouvrir les réglages, rétablir l’autorisation puis réessayer. Arrêter la caméra pendant la lecture | L’erreur apparaît uniquement dans les réglages. La reprise est possible après autorisation. L’arrêt libère la caméra et fige le film. |
| Zones | Activer **Utiliser les zones**. Déplacer un sommet au doigt, retracer un contour et marcher d’une zone à l’autre | Le point blanc reste visible hors zone. L’attente est prioritaire en cas de chevauchement. Le compteur d’interaction augmente à l’entrée dans le tracé plein. |
| Près et loin | Caméra face au public, choisir **Pieds** puis **Calibrer en mètres**. Marquer au sol un rectangle de 1 m à 4 m de l’écran. Placer les quatre points et régler le seuil à 2 m. Comparer les indications à 1,5 m et 2,5 m à gauche, au centre et à droite. | Avec une stabilité de 1 s, le film reste en pause à 2,5 m, démarre à 1,5 m et se fige au retour après le délai de pause. Vérifier les points quand plusieurs personnes se suivent. Refaire le test après rechargement. |
| Stabilité | Régler **Stabilité avant lecture** sur 1 s. Partir du film en pause. Traverser la zone sans s’arrêter, puis revenir et s’arrêter. | Le passage rapide laisse le film en pause. Le film démarre quand le point reste stable une seconde. Si un passage lent suffit, augmenter la durée et refaire les deux essais. |
| Déplacement | Faire glisser l’intérieur de chaque zone jusqu’aux bords de l’image. Là où elles se recouvrent, choisir **Attente** ou **Interaction** avant de glisser. | Seule la zone choisie bouge. Elle garde sa forme et reste dans le cadre. |
| Inversion | Placer une personne dans l’attente seule. Choisir **Inverser les zones** puis recommencer, sans déplacer la personne. | Le film démarre puis se met en pause. Les deux contours retrouvent leur rôle initial. |
| Point de détection | Essayer **Pieds**, **Bassin**, **Tête**, puis **Centre du corps** en gardant la partie choisie dans le cadre | Un seul point blanc par personne détectée suit le repère choisi. Le compteur suit sa position. Aucun repère ne se superpose au film sur `/`. |
| Foule | Essayer une visite en solo, puis une visite au seuil choisi. Faire sortir tout le monde | L’accélération varie sans saut avec le groupe. Après la pause, la visite suivante repart lentement à la dernière image. |
| Médias | Charger les fichiers de diffusion, activer le son puis faire deux visites distinctes | Vérifier l’alternance ou le mix choisi, l’entrée des pistes et la reprise sonore. Écouter sur la sortie audio prévue dans la salle. |
| Projection | Ouvrir `/`, déplacer la souris, masquer et réafficher l’onglet | Noir au chargement, puis le film seul, sans curseur, titre, statut, aide ni commande. La reprise dépend d’une détection récente. |
| Plein écran | Toucher le film. Essayer aussi **Plein écran** depuis les réglages | Le film seul occupe l’écran si le navigateur l’autorise, sinon toute la fenêtre. Aucune commande ne réapparaît en sortant du plein écran. |
| Cadrage | Avec un film plus large que l’écran, essayer les deux choix de **Réglages avancés → Cadrage** | **Remplir l’écran** coupe les côtés de façon symétrique par défaut. **Image entière** ajoute des bandes en haut et en bas. Les proportions restent intactes. |
| Session et partage | Charger un film et des sons. Utiliser **Enregistrer**, rouvrir avec **X**, puis **Partager** | Le film et les sons restent chargés. Le lien partagé ouvre la projection `/`. |
| Transfert | Recharger, importer un export valide, puis essayer un JSON invalide | Les réglages valides persistent. Relier les fichiers locaux après rechargement. L’import invalide laisse l’état précédent intact. |

## Caméra au plafond

Essai à faire sur place avec la caméra de diffusion fixée au plafond, orientée droit vers le sol, et deux personnes.

1. Dégager le champ, activer **Utiliser les zones** et choisir **Plafond · vue verticale**. Laisser le champ vide 2 secondes pour la calibration automatique. Vérifier que les compteurs restent à zéro.
2. Dessiner l’attente et l’interaction. Faire entrer une personne dans chaque zone, en les gardant séparées. Vérifier deux points blancs, une personne en attente et une en interaction.
3. Demander à la personne en attente de rejoindre la zone d’interaction. Vérifier que le compteur passe à deux et le reste quand les deux personnes s’immobilisent. Les faire sortir et vérifier la pause après le délai prévu.
4. Redémarrer avec le champ vide pendant 2 secondes. Le fond reste uniquement en mémoire pour la session. Si un point persiste à vide ou si la scène change, choisir **Recalibrer à vide**, puis refaire le passage.

Les ombres, les objets déposés et les visiteurs qui se touchent peuvent fausser le comptage.

## Si la caméra reste inactive

- Ouvrir le lien directement dans Safari ou Chrome. Sur iPhone, vérifier le réglage de caméra du site dans le menu de la page.
- Tester [la caméra seule](https://presence.echo-null.com/camera-test.html) ou ouvrir `/camera-test.html` **sur le domaine concerné**. Cette page demande la caméra avec un bouton, sans charger WebGL ni MediaPipe.
- Si le test isolé fonctionne, ouvrir **Réglages avancés → Diagnostic**. Vérifier le moteur, la dernière erreur et l’autorisation de lecture avec son. Hors vue verticale, vérifier aussi le chargement des modèles.
- Si le comptage est incorrect, vérifier que le repère choisi reste visible, que les silhouettes se détachent et que le contour d’attente ne recouvre pas le passage.

## Compte rendu à transmettre

```text
Adresse et version testées
Appareil, système, navigateur et versions
Mode de détection, point choisi et cadrage
Gestes pour reproduire le problème
Résultat attendu et résultat observé
Étape caméra, moteur, dernière erreur
Format du film, nombre de pistes et sortie audio
```

Vérifier le contenu du diagnostic et les noms de fichiers du JSON avant de les partager. Le test automatisé de WebKit utilise une caméra simulée. La validation finale de Safari, des autorisations système et de la sortie audio se fait sur l’iPhone de diffusion.
