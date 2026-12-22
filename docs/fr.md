# Knocki

Knocki transforme n'importe quelle surface (une table, un mur, une porte) en télécommande : tapotez-y un motif, et une scène Gladys démarre. Cette intégration relie Gladys à votre compte Knocki par le cloud Knocki et reçoit chaque geste en temps réel.

## Avant de commencer

- Un capteur Knocki, installé avec l'app mobile **Knocki**.
- Dans l'app, pour chaque geste que Gladys doit recevoir, ajoutez-lui une action **Home Assistant** (Gladys utilise le même relais que Home Assistant). Chacune de ces _tâches_ devient un appareil dans Gladys, au nom de la tâche.
- Une connexion Internet : Knocki n'a pas d'API locale, chaque geste passe par le cloud Knocki.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Knocki** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

1. Ouvrez l'onglet **Configuration** de l'intégration.
2. Saisissez l'**e-mail** et le **mot de passe** de votre compte Knocki, puis enregistrez.
3. Cliquez sur **Tester la connexion** : l'intégration indique combien de tâches elle a trouvées.

L'état de connexion en haut de l'écran indique si le cloud Knocki a accepté les identifiants. Si le lien temps réel avec Knocki est perdu plus d'une minute, l'état l'indique jusqu'à son retour.

## Appareils

Ouvrez l'onglet **Découverte** : chaque tâche Knocki y figure comme un appareil avec une fonctionnalité **Knock** (un bouton). Ajoutez celles qui vous intéressent. Chaque fois que quelqu'un tapote le geste, l'appareil reçoit un clic : utilisez-le dans une scène avec le déclencheur standard **État d'un appareil**, ou avec les déclencheurs Knocki ci-dessous.

Une tâche ajoutée dans l'app Knocki apparaît d'elle-même (ou après un **Rafraîchir** de l'onglet Découverte). Renommer une tâche garde le même appareil.

## Scènes et tableaux de bord

Déclencheurs de scène :

- **Geste Knocki tapoté** : quelqu'un a tapoté une tâche. Filtrez sur une tâche, ou laissez vide pour toutes. Variables : le nom de la tâche et l'identifiant du capteur Knocki.
- **Tâche Knocki modifiée** : une tâche a été ajoutée, renommée ou supprimée dans l'app Knocki. Filtrez sur le type de modification.
- **Connexion au cloud Knocki modifiée** : le lien temps réel avec Knocki a été perdu plus d'une minute, ou est revenu.

Actions de scène :

- **Actualiser les tâches Knocki** : relit la liste des tâches. Résultat : le nombre de tâches.
- **Lire le dernier geste Knocki** : quand une tâche (ou n'importe laquelle) a été tapotée pour la dernière fois. Résultats : si un geste a été vu, le nom de la tâche et les secondes écoulées depuis le geste (-1 s'il n'y en a pas).

Widget de tableau de bord **Knocki** : les gestes des dernières 24 heures, le nombre de tâches, les tâches avec la date de leur dernier geste, la connexion au cloud Knocki et un bouton **Actualiser**.

## Confidentialité

Votre mot de passe Knocki n'est envoyé qu'au cloud Knocki, pour la connexion. La date du dernier geste de chaque tâche est gardée dans le volume de données de l'intégration, pour que le widget survive à un redémarrage.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-knocki/issues).
