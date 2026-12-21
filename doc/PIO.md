# PIO — Reprendre Présence

[Réglages](https://presence.echo-null.com/reglages) · [Guide illustré](../src/public/guide/presence.pdf) · [Démarrage dans Codex Desktop](DEMARRAGE.md) · [Code source](https://github.com/gabrielstuff/presence) · [Fiche pour l’artiste](RECETTE.md) · [Déploiement](../DEPLOY.md)

## À copier dans une nouvelle conversation

> Je reprends Présence, un lecteur WebGL pour une installation artistique. Le dépôt de référence est https://github.com/gabrielstuff/presence, branche `main`. Si je joins une archive, ouvre le dossier `presence/`. Lis `AGENTS.md`, `doc/PIO.md` et le `README.md`. Pars des fichiers présents et vérifie l’état de Git avant de modifier le code.
>
> L’application est en TypeScript strict avec Vite+. Respecte les cinq couches de `doc/ARCHITECTURE.md`. Interdis `any` explicite ou implicite, valide les entrées `unknown` et corrige les erreurs sans désactiver les contrôles. Garde la demande caméra automatique dès le chargement du film, la lecture conditionnée à la présence et les zones dessinées sur l’image. Les médias et les images de la caméra restent sur l’appareil.
>
> Sur `/`, garde le noir de chargement puis le film seul, en respectant ses couleurs. Réserve les commandes, les erreurs et le diagnostic à `/reglages`. La touche X bascule entre les deux vues sans rechargement. L’interface et les aperçus caméra restent monochromes.
>
> Pour une modification, conserve la référence de départ et travaille sur une branche isolée. Commence par reproduire le comportement concerné. Pour toute correction, ajoute un test ciblé et exécute les vérifications pertinentes. Distingue les résultats Chrome et WebKit des essais sur un iPhone physique. Réponds en français et indique ce qui reste à vérifier.
>
> Ma prochaine demande est …

## Démarrer sur un autre ordinateur

Utiliser Node.js dans la version indiquée par [`.node-version`](../.node-version). Avec une archive, la décompresser et ouvrir un terminal dans le dossier contenant `package.json`. Avec Git, récupérer le projet ainsi.

```sh
git clone https://github.com/gabrielstuff/presence.git
cd presence
```

Dans les deux cas, lancer cette commande. Elle prépare les dépendances et vérifie le projet avant le démarrage.

```sh
npm start
```

Ouvrir l’adresse locale annoncée par Vite+ si le navigateur ne s’ouvre pas. Garder le dossier du projet ouvert dans Codex pour demander les modifications. Sur un téléphone, utiliser une adresse HTTPS. L’adresse HTTP du poste sur le réseau local peut empêcher la demande caméra. La [page de diagnostic](https://presence.echo-null.com/camera-test.html) permet d’isoler l’accès caméra sur le site public.

Le [guide en salle](../src/public/guide/index.html) est une page autonome. La compilation copie son dossier dans `build/guide/`. Après une modification, ouvrir le guide dans Chrome et l’imprimer au format A4, sans marges ni en-têtes, avec les arrière-plans. Remplacer `src/public/guide/presence.pdf`. Vérifier les six pages et le lien vers les réglages. Utiliser uniquement une caméra simulée pour les captures.

## Ce que l’artiste doit pouvoir faire

Le film d’essai *Dérive* démarre en pause. Le lecteur sollicite la caméra avant de télécharger la démo ou les modèles. Il ne demande aucun accès au micro. Après une absence, le film se fige sur sa dernière image. En revenant, le visiteur reprend le film à cet instant.

Sur mobile, ouvrir directement `/reglages`. Sur ordinateur, utiliser **X**. La sauvegarde est automatique. **Enregistrer** sauvegarde et revient à la projection. **X** ou **Échap** ferment aussi les réglages sans recharger le film. **Plein écran** revient au film et demande le plein écran natif, comme un clic ou un toucher sur la projection. Si le navigateur refuse, le film occupe la fenêtre sans afficher de commandes.

| Situation | Comportement attendu avec les réglages initiaux |
| --- | --- |
| Ordinateur | Un visage ou un corps suffit pour lancer la lecture. |
| Mobile | Caméra frontale privilégiée. L’orientation de la tête est estimée avec une tolérance de 25°. |
| Cadrage du film | Dans **Réglages avancés → Cadrage**, **Remplir l’écran** recadre au centre sans déformer l’image. **Image entière** conserve les bords, avec des bandes si nécessaire. |
| Installation | Activer **Utiliser les zones**. Choisir **Pieds**, **Bassin**, **Tête**, **Centre du corps** ou **Plafond · vue verticale**. Le point blanc dans l’aperçu détermine la zone, avec priorité à l’attente. |
| Stabilité avant lecture | Dans **Réglages avancés**, régler de 0 à 5 s par pas de 0,1 s. Par défaut, un point reste stable 1 s en interaction avant le démarrage. À 0 s, la lecture est immédiate. Après le démarrage, le délai avant pause reste indépendant. |
| Plafond | Caméra fixe vers le sol. Laisser le champ vide 2 secondes à l’activation ou au redémarrage. Au besoin, choisir **Recalibrer à vide**. Le suivi des silhouettes fonctionne sans MediaPipe. |
| Mouvement | En installation, la vitesse passe de 10 % à 100 % en 18 s en solo et en 6 s à partir de trois personnes. Après 0,8 s d’absence, la visite suivante recommence lentement. |
| Son | Choisir le film, la voix et les contrebasses. Les familles alternent par défaut à chaque visite. Un geste peut être nécessaire pour activer le son. |

Les zones se placent librement sur l’image, quel que soit le point de détection. Faire glisser l’intérieur pour déplacer une zone en bloc, un sommet pour modifier sa forme. En cas de chevauchement, sélectionner la zone à déplacer par son nom. **Inverser les zones** échange les deux contours. La sauvegarde se fait au relâchement du geste ou dès l’inversion.

Avec **Pieds**, choisir **Calibrer en mètres** pour définir les deux zones à partir de quatre repères au sol. Mesurer deux rangées parallèles à l’écran et saisir le seuil entre elles. Le point blanc indique la distance estimée dans ce rectangle. Recalibrer si la caméra bouge. **Revenir au tracé libre** restaure les contours manuels. Les paramètres détaillés restent sous **Réglages avancés**.

## Ce que le transfert emporte

- Le dépôt et l’archive contiennent le code, la démo, les tests, les guides et le verrou npm. Les sources sont dans [`src/`](../src/). La compilation régénère `build/`.
- Le navigateur stocke les réglages sous `presence.atelier.v1`, pour un site donné. **Partager** transmet l’adresse de projection `/`. **Exporter en JSON** conserve les contours, les paramètres et les noms de fichiers. Emporter séparément le film et le son. Après import ou rechargement, relier les médias dans l’ordre prévu. Voir la [fiche de transfert](RECETTE.md).
- Le JSON v1 et le stockage local conservent le point choisi dans `settings.anchor` et la durée dans `settings.stability`. Les valeurs absentes prennent respectivement **Pieds** et **1 s**. Le fond de la vue verticale et les positions temporaires restent uniquement en mémoire pendant la session.
- Le module MediaPipe est livré avec le site. Les modes qui l’utilisent chargent les modèles Google et les fichiers WebAssembly servis par jsDelivr. La [notice MediaPipe](https://github.com/google-ai-edge/mediapipe#privacy-notice) précise les mesures techniques transmises à Google. Vérifier la connexion de la salle avant l’ouverture. Aucun serveur de traitement vidéo n’est requis.

## Repères techniques

La [configuration Codex](../.codex/environments/environment.toml) fournit une action de démarrage et deux actions de vérification. La [CI GitHub](../.github/workflows/verify.yml) exécute la suite navigateur sur les PR vers `main` et sur les envois à `main`. Pour exiger son succès avant fusion, vérifier la règle du dépôt pour le contrôle `verify`.

Lancer `npm run check` pour contrôler les types, le lint, les [dépendances entre couches](ARCHITECTURE.md) et les tests unitaires. La compilation `npm run build` inclut ces contrôles bloquants. Les versions exactes sont dans [`package.json`](../package.json) et le [verrou npm](../package-lock.json). La commande `npm exec -- vp --version` indique la version de Vite embarquée.

La [carte des modules](../README.md#développement) indique où intervenir. Commencer par [les règles de présence](../src/composables/presence-policy.ts) pour la détection, [la configuration](../src/composables/config.ts) pour un réglage et [le rythme](../src/composables/score.ts) pour les vitesses ou le mixage. Conserver le format JSON v1 lors des évolutions compatibles. Les [consignes du dépôt](../AGENTS.md) détaillent les contrôles à faire.

## Points de reprise

1. **Safari sur iPhone** — vérifier la demande native, le retour d’arrière-plan, le son et le plein écran sur l’appareil de diffusion. Les [tests automatisés](../README.md#vérifications) exécutent Chrome et WebKit avec des flux contrôlés.
2. **En salle** — tester le point choisi, les déplacements réels, le seuil de foule et l’ordre des pistes. Prévoir [un essai à deux sous la caméra du plafond](RECETTE.md#caméra-au-plafond). La synchronisation sonore reste approximative. Relever les écarts avec [la fiche de recette](RECETTE.md#compte-rendu-à-transmettre).
3. **Domaine public** — [Wrangler](../wrangler.jsonc) cible `presence.echo-null.com`. Le domaine ne se résolvait pas lors du transfert. Vérifier la connexion de Workers Builds à `main`, la publication du bon commit, le DNS et le certificat dans le compte Cloudflare. Suivre [DEPLOY.md](../DEPLOY.md). La démo publique dispose de sa propre adresse et d’un déploiement séparé.
