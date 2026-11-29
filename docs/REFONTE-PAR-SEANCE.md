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

### 5.1 Accueil de la cliente

En-tête violet :
- « Ta prochaine séance », la date en grand, « dans N jours ». Si la date n'est pas fixée : « date à fixer avec Cloé ».
- « Les mots clés de ta séance 7 » puis les trois mots en Libre Baskerville italique, séparés par un point rose. Sous la date sur téléphone, à droite de la date sur ordinateur.
- Pas de chemin tracé ni de nom de station côté cliente.

Corps, selon l'état :
- **Pratiques reçues** : « D'ici là », les exercices en cartes à déplier directement sur l'accueil (texte de l'exercice, ce qu'elle a déjà écrit, zone pour écrire), puis « Tes ressources » avec vignette, puis « Écrire dans mon carnet ». Aucun compteur, aucun pourcentage, aucune case à cocher.
- **En attente** : une carte « Cloé prépare tes pratiques. Elle te prévient dès qu'elles sont là. », « Relire ta séance 7 » si le transcript est prêt, « Écrire dans mon carnet ».
- **Avant la séance 1** : la date de la première séance, rien d'autre.

Dessous : « Mes séances », de la plus récente à la plus ancienne, en fil vertical. Chaque ligne : numéro, date, trois mots, lien « Relire ». En bas du fil, un lien « Toutes mes ressources ».

La veille et le jour même, le sous-titre de l'en-tête devient « demain » puis « aujourd'hui ».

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
| Page d'une séance passée, côté cliente | Dans l'ordre : trois mots, transcript, pratiques reçues après cette séance, ressources, ce qu'elle a écrit. Pour la séance la plus récente, les pratiques ne sont pas répétées : elles sont en tête de l'accueil. |
| Espace d'Émilien | Sa liste devient « séances à lire », avec l'échéance de son retour (13 jours avant la séance suivante), le retard en rouge, et l'ajout d'images dans son texte. |
| Mode en séance | Inchangé, ouvert depuis « Préparer la séance ». |
| Créer une cliente | À compléter pour l'état « avant la séance 1 ». |
| Recherche ⌘K et sélecteur de cliente | Les entrées suivent l'étape en cours de chaque cliente. |

## 7. Les pages à supprimer comme pages à part

Chaque ancienne adresse redirige vers le nouvel emplacement.

| Page | Où va son contenu |
|---|---|
| Mes pratiques (cliente) | Accueil, sous « D'ici là ». |
| Pour toi, la médiathèque | Les ressources vivent sous chaque séance. La liste cumulée reste accessible par « Toutes mes ressources ». |
| Mémoire, À lire | Page de chaque séance passée. |
| Carnet (page cliente) | Les notes se rangent par intervalle. Seul l'écran d'écriture reste. |
| Le chemin tracé (cliente) | Supprimé côté cliente. Remplacé par les trois mots dans l'en-tête et dans « Mes séances ». |
| Saisie en série, Temps 2 | Remplacés par la suite en cinq étapes. |
| Bandeau « pratiques » à quatre états de la fiche | Remplacé par la suite. |

## 8. Vocabulaire et règles

- Mots de l'interface : « séance », « pratiques », « exercice », « ressources », « carnet ». Jamais « lettre », nulle part, ni dans les adresses de pages.
- Libellés fixes : « Écrire les pratiques », « Reprendre le brouillon », « Envoyer à [prénom] », « Préparer la séance N », « Les mots clés de ta séance N ».
- Côté cliente, les pratiques ne sont pas numérotées par séance : « D'ici là » en tête, « après cette séance » dans l'historique.
- Peu de texte d'interface. Pas de gamification : ni compteur, ni progression, ni badge, ni félicitations.
- Le retour d'Émilien et la préparation de Cloé ne sont jamais visibles par la cliente. Vérifie-le aussi au niveau des droits d'accès aux données, pas seulement à l'affichage.
- Téléphone d'abord, ordinateur ensuite, pour chaque écran. Pas de lien sous 14px, zones tactiles de 44px.
- Les données des maquettes sont des exemples. Vraies dates : séance 7 de Vanessa le lundi 16 novembre 2026, séance 8 le jeudi 10 décembre 2026. Les trois mots des séances 1 à 6 et le texte des exercices sont inventés.

## 9. Maquettes de référence

Dans design/ecrans/ :

Accueil de la cliente
- refonte-1-accueil-cliente.dc.html et refonte-1-accueil-cliente-desktop.dc.html
- refonte-1-accueil-cliente-attente.dc.html et refonte-1-accueil-cliente-attente-desktop.dc.html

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
