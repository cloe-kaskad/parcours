# Refonte : tout s'accroche à une séance

Brief pour Claude Code. Projet : parcours.amarecherche.fr (Blocages & Intuition).

## 1. Pourquoi

La plateforme est rangée par objets (pratiques, transcript, ressources, carnet, préparation), chacun dans sa zone. Cloé et ses clientes pensent par séance. Résultat : Cloé ne trouve pas où écrire les pratiques de la prochaine séance, et la cliente voit d'anciennes pratiques sans savoir si elles sont à faire.

Ce chantier ne rajoute pas d'écrans. Il change la logique : tout s'accroche à une séance. La charte ne change pas (violet #59114D, papier #FAF6EF, rouge #E6361D rare, League Spartan, DM Sans, Libre Baskerville italique avec parcimonie, cartes blanches à bordure fine).

## 2. Avant de coder

1. Lis docs/EN-COURS.md et le schéma de données actuel.
2. Ouvre les maquettes de référence listées en section 9.
3. Écris un plan de migration court dans docs/EN-COURS.md (tables touchées, routes renommées, pages supprimées et leurs redirections) et montre-le avant de commencer.
4. Ne supprime aucune donnée. Les contenus existants sont rattachés à leur séance d'origine, pas effacés.

## 3. Le modèle

Une séance N porte tout ce qui la concerne.

Ce qu'elle produit :
- son audio et son transcript ;
- trois mots clés (proposés par l'IA à partir du transcript, validés par Cloé) et une station ;
- le retour d'Émilien (jamais visible par la cliente) ;
- la date de la séance N+1 ;
- les pratiques pour la séance N+1 (des exercices) et les ressources, envoyées ensemble en un seul envoi.

Ce qui la précède (« avant ») :
- la préparation de Cloé (jamais visible par la cliente) ;
- ce que la cliente a écrit depuis la séance N-1 : notes sous un exercice et notes libres du carnet.

Règles :
- Il y a toujours une seule « prochaine séance » par cliente, et une seule série de pratiques à faire maintenant.
- Les pratiques produites par la séance N sont « à faire » tant que la séance N+1 n'a pas eu lieu. Dès qu'elle a eu lieu, elles se rangent sous la séance N et ne sont plus jamais présentées comme à faire.
- Si les pratiques ne sont pas encore envoyées, la cliente voit un état d'attente. Jamais les anciennes à la place.
- Une note libre du carnet se rattache à l'intervalle dans lequel elle a été écrite (entre la séance N et la séance N+1).
- Un parcours n'a pas de nombre de séances prévu ni de fin prévue.
- Cas limites à gérer : avant la séance 1 (rien avant), date de la séance suivante pas encore fixée.

## 4. La suite après une séance (côté équipe)

Cinq étapes, dans cet ordre. Une seule est ouverte à la fois, les étapes faites se replient en une ligne.

1. **Déposer l'audio.** La transcription se lance. Dès que le transcript est prêt, la cliente peut le lire (Cloé ne le relit pas avant) et Émilien est prévenu par email. Pas avant.
2. **Trois mots et station.** La plateforme propose, Cloé valide ou corrige. Invisibles pour la cliente tant que ce n'est pas validé.
3. **Retour d'Émilien.** Une attente, pas un geste de Cloé. Émilien écrit dans la plateforme (il doit pouvoir glisser des images et des captures d'écran dans son texte) ou dépose un document.
4. **Pratiques et ressources.** Cloé écrit, puis « Envoyer à [prénom] ». Cette étape n'est pas verrouillée par la 3 : Cloé peut commencer un brouillon. Si elle envoie sans le retour d'Émilien, demander confirmation (« Émilien n'a pas encore fait son retour, envoyer quand même ? »). Une ressource peut être ajoutée après l'envoi sans nouvelle notification.
5. **La prévenir.** Texte WhatsApp prêt à copier : « [Prénom], tes pratiques et tes ressources pour le [date] sont dans ton espace : parcours.amarecherche.fr ». Le clic sur « Copier le texte » ferme l'étape. Aucun email ne part vers la cliente. C'est la seule fois du cycle où elle est prévenue.

Hors file, toujours visible et modifiable : **la date de la séance suivante**. Elle se saisit quand Cloé la connaît, souvent en fin de séance, et ne bloque aucune étape.

Quand les cinq étapes sont faites, l'action principale devient « Préparer la séance N+1 ».

### Échéances et retards

Calculées à rebours depuis la date de la séance suivante :
- pratiques envoyées au plus tard **10 jours avant** (la cliente doit avoir au moins dix jours pour pratiquer) ;
- retour d'Émilien au plus tard **13 jours avant**.

Dès que la date de la séance suivante est saisie, afficher l'échéance : « Pratiques à envoyer avant le lundi 30 novembre ».

Sans date de séance suivante : tout ce qui n'est pas fait passe en retard **12 jours après la séance**.

Autres retards : pas d'audio 2 jours après la séance ; pratiques envoyées mais cliente pas prévenue depuis 1 jour ; pratiques envoyées et toujours pas de date de séance suivante.

Un retard s'affiche en rouge avec le libellé « en retard », et dit qui on attend (Émilien ou Cloé). L'étape 2 n'est jamais en rouge.

**Le retard n'existe pas côté cliente.** Si l'équipe est en retard, elle voit « en attente ». Si elle n'a rien fait, rien ne le lui signale.

### Une seule source pour l'état

Écris une fonction partagée qui, pour une séance, renvoie l'état de chaque étape (à faire, en attente, brouillon, fait, en retard), l'étape en cours, les échéances et qui on attend. Tous les écrans l'utilisent. Aucun écran ne recalcule cet état de son côté.

La suite s'affiche en trois tailles à partir du même composant :
- entière, sur la page de la séance et dans l'onglet « Maintenant » de la fiche ;
- en une ligne (« Après la séance 7 · tout est fait » ou « étape 3 sur 5 · on attend Émilien ») ;
- réduite à l'étape en cours et son action, sur l'agenda.

## 5. Les trois écrans maquettés

### 5.1 Accueil de la cliente : le dashboard existant, conservé

**CORRECTION du 30 novembre.** Une première version de ce brief remplaçait le dashboard par un nouvel accueil sans couverture ni chemin. C'était une erreur de maquette. Le dashboard validé reste l'accueil de la cliente, tel qu'il était : couverture (avec « Changer la couverture » dans « Voir comme elle »), chemin tracé avec les stations et ses deux repères, accès directs, prochaine séance, météo et musique, « Mes pratiques pour la séance N », carnet, « pour toi », mémoire, pied.

Si tu as déjà remplacé le dashboard, restaure-le depuis l'historique git (composants, couverture, bouton, chemin) et vérifie que les photos de couverture et les stations sont toujours en base.

**MISE EN PAGE v2 du dashboard (30 novembre).** Le contenu reste, la disposition change. Maquettes : A-v2-dashboard-desktop et A-v2-dashboard-mobile. Elles remplacent A-dashboard-* pour la disposition.

- **En-tête compact.** La couverture, le prénom et le chemin tiennent dans un seul bloc d'environ 310px de haut sur ordinateur (264px sur téléphone), au lieu d'un écran entier. Le prénom est en haut à gauche sur la photo, le chemin court sur le bas de la photo, « mars 2026 » et « aujourd'hui » en bas. Les boutons « Écrire » et « Tes séances » sortent de l'en-tête.
- **Deux colonnes sur ordinateur.** À gauche (large) : une carte qui réunit « Prochaine séance » et « Mes pratiques pour la séance N », puis « pour toi ». À droite : « tes séances » (les quatre dernières, puis « Toutes tes séances »), puis la carte « ton carnet ».
- **Une colonne sur téléphone**, dans cet ordre : en-tête, carte séance et pratiques, tes séances (les trois dernières), ton carnet, pour toi, pied.
- **L'humeur entre dans la carte « ton carnet ».** « Comment tu te sens, là ? » et ses sept états ne sont plus un bandeau pleine largeur. Le fonctionnement ne change pas : une humeur par jour, une note facultative, une musique proposée après le choix, visible par l'équipe sur la fiche et dans « Préparer la séance ».
- **Chaque ligne de « tes séances »** : numéro, date, nom de la station, les trois mots, « Lire ».
- **Le bandeau d'outils de « Voir comme elle » est supprimé** (« Changer la couverture », « Modifier l'intention », « Modifier le chemin »). « Voir comme elle » montre exactement ce que voit la cliente, sans rien d'autre. Ces trois réglages vont dans l'onglet « Elle » de la fiche.

Ce qui change aussi, sur le fond :
- **La zone « Mes pratiques pour la séance N » a un état d'attente.** Tant que les pratiques de la prochaine séance ne sont pas envoyées, elle affiche le même titre, puis « Cloé les prépare. Elle te prévient dès qu'elles sont là. » et un lien « Relire ta séance N-1 » si le transcript est prêt. Pas de liste, pas de bouton rouge. Maquettes : A-dashboard-attente-mobile et A-dashboard-attente-desktop.
- **Cette zone ne montre jamais d'anciennes pratiques.** Dès qu'une séance a eu lieu, les pratiques qui la préparaient quittent le dashboard et se rangent dans la page de la séance qui les a produites.
- **La carte « Prochaine séance »** affiche « date à fixer avec Cloé » quand la date n'est pas saisie.
- **« Mémoire »** liste toutes les séances passées, de la plus récente à la plus ancienne, y compris la dernière dès que son transcript est prêt.
- **Avant la séance 1** : la date de la première séance, pas de zone pratiques, pas de mémoire.

Aucun compteur, aucun pourcentage, aucune case à cocher.

### 5.1 bis Page d'une séance, côté cliente

C'est ici, et seulement ici, que l'en-tête porte les trois mots.

- En-tête violet : « ← Mon espace », la date en vignette calendrier, « Séance 9 », puis « Les mots clés de ta séance 9 » et les trois mots en Libre Baskerville italique, séparés par un point rose. Sous le titre sur téléphone, à droite sur ordinateur.
- « Relire la séance » : le début du transcript, puis « Lire toute la séance ».
- « Tes pratiques après cette séance » : les exercices envoyés après cette séance. Si ce sont celles à faire en ce moment, afficher « à faire d'ici le [date] » et le bouton « Ouvrir mes pratiques ». Sinon, simple lecture.
- « Tes ressources » : celles envoyées après cette séance.
- « Ce que tu as écrit » : ses notes sous les exercices et ses notes de carnet de la période.

Maquettes : D-v2-seance-cliente-mobile et D-v2-seance-cliente-desktop.

### 5.2 Page d'une séance passée, côté Cloé

- Titre « Séance 7 », date.
- Carte « Séance 8 · jeudi 10 décembre » avec « Modifier », et l'échéance des pratiques.
- « Après la séance » : la suite entière (section 4).
- Dessous, repliés : « Transcript » et « Avant cette séance » (ma préparation, ce qu'elle avait écrit).
- Quand tout est fait : cinq lignes repliées et le bouton rouge « Préparer la séance 8 ».
- Ordinateur : la suite à gauche, la séance suivante, le transcript et l'avant-séance à droite.

### 5.3 Fiche d'une cliente

En-tête violet : prénom en grand, « Séance 8 · jeudi 10 décembre · dans 11 jours », « Voir comme elle », trois onglets.

- **Maintenant** (onglet par défaut) : l'intervalle en cours, de la dernière séance à la prochaine, entièrement déplié.
  - Une frise entre les deux dates, avec aujourd'hui et l'échéance des pratiques.
  - « Après la séance 7 » : la suite entière tant qu'elle n'est pas finie, puis réduite à une ligne.
  - « D'ici la séance 8 » : ce qu'elle a écrit (extraits, « Tout lire »), et « Ma préparation ».
  - Une fois les pratiques envoyées et la cliente prévenue : le bouton rouge devient « Préparer la séance 8 ».
- **Avant** : les séances passées avec leurs trois mots. Chaque ligne ouvre la page de la séance.
- **Elle** : coordonnées, notes privées, stations.

Un seul bouton rouge par écran, toujours l'étape en cours.

## 6. Les autres écrans à reprendre

| Écran | Ce qui change |
|---|---|
| Agenda | Chaque ligne affiche l'étape en cours de la suite, son action, et l'échéance des pratiques. Retards en rouge. |
| Avant la séance | Devient « Préparer la séance N » : ce qu'elle a écrit depuis la séance précédente, les pratiques envoyées, le retour d'Émilien, la préparation de Cloé, dans cet ordre. Puis la version séance. |
| Écrire les pratiques | Devient l'étape 4 : exercices et ressources dans le même écran, un seul envoi, échéance affichée. Sur ordinateur, le retour d'Émilien est lisible à côté. |
| Confirmation d'envoi | Devient l'étape 5 (texte WhatsApp, « Copier le texte »). |
| Espace d'Émilien | Sa liste devient « séances à lire », avec l'échéance de son retour (13 jours avant la séance suivante), le retard en rouge, et l'ajout d'images dans son texte. |
| Mode en séance | Inchangé, ouvert depuis « Préparer la séance ». |
| Créer une cliente | À compléter pour l'état « avant la séance 1 ». |
| Recherche ⌘K et sélecteur de cliente | Les entrées suivent l'étape en cours de chaque cliente. |

## 7. Les pages à supprimer comme pages à part

**Côté cliente, rien n'est supprimé.** Le dashboard, la page « Mes pratiques », la médiathèque « pour toi », le carnet et le chemin restent. Si tu en as déjà retiré, restaure-les.

Côté équipe seulement, chaque ancienne adresse redirige vers le nouvel emplacement :

| Page | Où va son contenu |
|---|---|
| Saisie en série, Temps 2 | Remplacés par la suite en cinq étapes. |
| Bandeau « pratiques » à quatre états de la fiche | Remplacé par la suite. |

## 8. Vocabulaire et règles

- Mots de l'interface : « séance », « pratiques », « exercice », « ressources », « carnet ». Jamais « lettre », nulle part, ni dans les adresses de pages.
- Libellés fixes : « Écrire les pratiques », « Reprendre le brouillon », « Envoyer à [prénom] », « Préparer la séance N », « Les mots clés de ta séance N ».
- Côté cliente : « Mes pratiques pour la séance N » sur le dashboard (N = la séance à venir), « Tes pratiques après cette séance » dans la page d'une séance.
- Peu de texte d'interface. Pas de gamification : ni compteur, ni progression, ni badge, ni félicitations.
- Le retour d'Émilien et la préparation de Cloé ne sont jamais visibles par la cliente. Vérifie-le aussi au niveau des droits d'accès aux données, pas seulement à l'affichage.
- Téléphone d'abord, ordinateur ensuite, pour chaque écran. Pas de lien sous 14px, zones tactiles de 44px.
- Les données des maquettes sont des exemples. Vraies dates : séance 7 de Vanessa le lundi 16 novembre 2026, séance 8 le jeudi 10 décembre 2026. Les trois mots des séances 1 à 6 et le texte des exercices sont inventés.

## 9. Maquettes de référence

Dans design/ecrans/ :

Accueil de la cliente
- A-dashboard-mobile.dc.html et A-dashboard-desktop.dc.html (le dashboard validé, inchangé)
- A-dashboard-attente-mobile.dc.html et A-dashboard-attente-desktop.dc.html (pratiques en attente)
- Les fichiers refonte-1-accueil-cliente-* sont périmés : ne pas s'en servir.

Page d'une séance, côté cliente
- D-v2-seance-cliente-mobile.dc.html et D-v2-seance-cliente-desktop.dc.html

Page d'une séance passée, côté Cloé
- refonte-2-seance-cloe.dc.html et refonte-2-seance-cloe-desktop.dc.html
- refonte-2-seance-cloe-tout-fait.dc.html et refonte-2-seance-cloe-tout-fait-desktop.dc.html

Fiche d'une cliente
- refonte-3-fiche-maintenant.dc.html et refonte-3-fiche-maintenant-desktop.dc.html
- refonte-3-fiche-maintenant-envoyees.dc.html et refonte-3-fiche-maintenant-envoyees-desktop.dc.html
- refonte-3-fiche-avant.dc.html

Les maquettes equipe-pratiques-*.dc.html de ce matin restent valables pour l'écran d'écriture et la confirmation d'envoi. Leur bandeau à quatre états est remplacé par la suite.

## 10. À confirmer avec Cloé, ne pas construire sans son accord

- Le lien « Le relancer » à côté du retard d'Émilien (envoi d'un email de rappel). Il est dessiné, pas validé.
- Les stations : conservées côté équipe seulement. À supprimer si Cloé le demande.

## 11. Ordre de travail

1. Modèle de données et migration (tout rattacher à une séance), sans toucher aux écrans.
2. La fonction d'état partagée et ses tests : échéances à 10 et 13 jours, repli à 12 jours sans date, cas « avant la séance 1 », cas « date non fixée ».
3. Le composant de la suite, dans ses trois tailles.
4. Les trois écrans maquettés.
5. Les autres écrans à reprendre.
6. Les suppressions et les redirections.

À chaque étape : captures téléphone et ordinateur dans design/captures-refonte/, build et lint propres, mise à jour de docs/EN-COURS.md. Push à la fin de chaque étape, pas seulement à la fin du chantier.
