# Installer et modifier Présence avec Codex Desktop

Pour utiliser Présence en salle, [ouvre les réglages](https://presence.echo-null.com/reglages). Suis le [guide illustré en quatre pages](../src/public/guide/presence.pdf). Tu peux utiliser le site sans installer Codex.

La suite explique comment installer une copie du projet sur ton ordinateur.

## Première ouverture

Choisis un dossier de travail sur ton ordinateur et ouvre une conversation locale dans Codex. Copie cette phrase.

> Installe et ouvre https://github.com/gabrielstuff/presence sur cet ordinateur. Lis le README et AGENTS.md du dépôt. Utilise une copie existante si elle correspond au bon projet, sinon crée un dossier presence séparé. Vérifie les prérequis, lance npm start, ouvre le lecteur et donne-moi son adresse locale. Garde mes fichiers et mes réglages intacts. Ne publie rien.

Cette phrase indique à Codex ce que tu veux faire du lien. L’installation a besoin de Git pour cloner le dépôt, de Node.js avec npm et d’une connexion internet. La version testée de Node figure dans [`.node-version`](../.node-version). Si Node manque, Codex peut utiliser un gestionnaire déjà installé ou t’indiquer [l’installeur officiel](https://nodejs.org/fr/download). L’accès à un dépôt public en lecture et les essais locaux ne demandent ni clé API ni compte Cloudflare.

À la première ouverture, le navigateur demande la caméra. Autorise-la pour tester la détection. L’écran reste noir pendant le chargement, puis seul le film apparaît. Entre dans le cadre puis sors-en pour vérifier la lecture et la pause. Clique ou touche le film pour demander le plein écran.

Sur ordinateur, appuie sur **X** pour ouvrir les réglages. Sur mobile, ajoute `/reglages` au nom de domaine du site et ouvre directement cette adresse. Tu y trouveras les zones, les médias et les messages d’erreur. Choisis **Enregistrer** pour revenir au film avec tes fichiers chargés. Si tu recharges la page, sélectionne-les à nouveau. Le [guide de l’artiste](RECETTE.md) explique le transfert vers un autre ordinateur.

Pour régler la salle, active **Utiliser les zones** puis [choisis le point de détection](../README.md#régler-une-installation) près de la caméra. Traverse l’image et suis le point blanc. Avec une caméra fixe au plafond, laisse le champ vide 2 secondes au démarrage de la vue verticale.

## Revenir au projet

Ouvre le dossier `presence` dans Codex. Utilise **Ouvrir Présence** si cette action apparaît, ou écris « Lance Présence avec npm start et montre-moi le lien ». Pour arrêter le lecteur, demande à Codex de fermer le serveur qu’il a lancé ou utilise **Ctrl+C** dans le terminal concerné.

L’[environnement du projet](../.codex/environments/environment.toml) fournit également les actions **Vérifier le projet** et **Tester Chrome et WebKit**. La préparation automatique de Codex s’applique aux nouveaux répertoires de travail Git. Au premier lancement dans un dossier ordinaire, `npm start` installe lui-même les dépendances manquantes. Voir [les environnements locaux de Codex](https://learn.chatgpt.com/docs/environments/local-environment).

## Demander une modification

Pour changer les zones, le seuil de foule, les médias ou la vitesse de cette installation, utilise d’abord les réglages. Exporte le JSON avant un essai important. Garde le film et le son séparément.

Pour modifier l’application, donne une seule intention et le résultat observable. Par exemple, copie cette phrase.

> Sur une branche de travail, augmente la lisibilité du compteur de personnes sur petit écran. Garde les couleurs et les autres commandes intactes. Vérifie le résultat sur mobile et ordinateur, lance les tests et ouvre une prévisualisation locale. Dis-moi comment revenir à l’état précédent. Garde la version publique inchangée.

Une modification enregistrée dans les sources s’affiche pendant que le serveur tourne. Utilise un profil de navigateur distinct pour les essais sur des réglages précieux. Les vues `/` et `/reglages` partagent les mêmes réglages. Un changement de domaine, de port ou de protocole crée un espace de sauvegarde distinct.

## Si quelque chose ne fonctionne plus

| Situation | Demande à adresser à Codex |
| --- | --- |
| Le lecteur ne s’ouvre pas | « Vérifie le dossier du projet et la version de Node. Relance npm start. Montre la première erreur si le démarrage échoue. » |
| L’écran reste noir | Appuie sur **X** ou ouvre `/reglages`. Vérifie les messages et **Réglages avancés → Diagnostic**. |
| La caméra reste bloquée | « Ouvre /camera-test.html sur la même adresse et vérifie l’autorisation. » |
| Un avertissement de sauvegarde apparaît | Exporte les réglages en JSON avant de recharger. Les données locales incompatibles ou modifiées dans un autre onglet sont préservées. |
| Le dernier changement ne convient pas | « Rouvre la dernière version validée dans un dossier séparé. Garde tous mes fichiers et la version en cours. » |
| Un test échoue | « Compare avec la version de départ et corrige la cause sur la branche de travail. Ne désactive aucun test. » |

Les [consignes destinées aux agents](../AGENTS.md) et le [PIO](PIO.md) permettent à une nouvelle session de reprendre la suite.
