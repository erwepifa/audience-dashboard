# Recette

Contrôles exécutés le 30 décembre 2026 sur le projet lancé avec Docker Compose, avec Chrome.

## En résumé

| Contrôle | Résultat |
|---|---|
| Calcul indépendant comparé à l'API | 35 cas sur 35 sans écart |
| Parcours dans le navigateur et refus de l'API | 45 tests réussis sur 45 |
| Comparaison visuelle au design de référence | 9 paires de captures, aucun écart non voulu relevé |
| Test du double comptage | 3 tests réussis ; échec obtenu quand la requête est cassée exprès |

Aucun défaut ouvert à la fin de ces contrôles.

## Refaire les contrôles

Le projet doit tourner. Il faut en plus [uv](https://docs.astral.sh/uv/), Node 22.12 ou plus, pnpm et Chrome.

```bash
uv run e2e/verify_data.py --fixtures backend/tests/fixtures   # le calcul, sur un petit jeu connu
uv run e2e/verify_data.py                                     # l'API, sur les données de démonstration
cd e2e
pnpm install --frozen-lockfile
pnpm test                                                     # les parcours dans le navigateur
node capture.mjs                                              # les captures, dans artifacts/
```

Sans Chrome : `pnpm exec playwright install chromium`, puis ajouter `BROWSER_CHANNEL=chromium` devant les deux dernières commandes. Cette variante n'a pas été essayée.

## Les chiffres

[`e2e/verify_data.py`](../e2e/verify_data.py) lit les lignes brutes des tables et refait tous les calculs en Python, sans agrégation SQL. Il a été écrit avant toute lecture des requêtes de l'API, pour ne pas reproduire une éventuelle erreur.

| Contrôle | Résultat |
|---|---|
| Petit jeu de référence, résultats connus d'avance | Aucun écart |
| Valeurs de référence faussées exprès (deux) | Les deux sont signalées |
| Vue par défaut, filtres combinés, 1, 7, 8, 14, 30 et 90 jours, 1er janvier au 31 mars | Aucun écart |
| Semaines : 30 jours en cinq blocs, 8 jours en deux blocs | Aucun écart |
| 29 mars (23 heures) et 25 octobre (25 heures), seuls puis en semaine | Aucun écart |
| 20 combinaisons tirées au hasard, graine fixe | Aucun écart |

Chaque cas compare la réponse JSON complète, deux fiches article et les deux CSV, soit 175 réponses. La tolérance est d'un millionième, et d'un demi-centième pour les ratios du CSV, arrondis à deux décimales.

Les deux jours de changement d'heure contiennent des sessions proches de minuit. Onze d'entre elles tombent un autre jour en heure universelle : une erreur de fuseau se verrait.

## Les parcours

| Groupe | Ce qui est vérifié | Résultat |
|---|---|---|
| Vue par défaut | Dates, comparaison avec novembre, quatre cartes égales à l'API | Réussi |
| Indicateurs | Chaque carte change la courbe, son unité et l'infobulle, avec les deux dates et les deux valeurs | Réussi |
| Dates | Raccourcis 7, 14 et 90 jours, plage libre, un seul jour, annulation, semaines | Réussi |
| Filtres | Belgique, Environnement et Mobile : cartes, appareils, sources, articles et fiche | Réussi |
| Anneau | Clic sur l'anneau, clic sur la liste, réinitialisation | Réussi |
| Articles | Tri par vues et par lecture dans les deux sens, pages, « Voir tout », fiche, retour à la même page | Réussi |
| CSV | Français et anglais en mode semaine : 30 lignes, en-têtes, BOM, séparateur, chiffres du 24 décembre | Réussi |
| Langue | Le passage en anglais garde la sélection | Réussi |
| Pannes simulées | Page, fiche article et export : message, puis nouvel essai réussi | Réussi |
| Réponses dans le désordre | Le dernier filtre choisi reste affiché | Réussi |
| Jour sans trafic | Des zéros pour les compteurs, « — » pour les moyennes | Réussi |
| Clavier | Filtre choisi au clavier, Échap ferme cinq menus et six fenêtres et rend le focus | Réussi |
| Mouvement réduit | Aucune animation | Réussi |
| axe-core, WCAG 2.1 A et AA | Page, calendrier et liste des articles | Aucune erreur |
| Largeurs 360, 390, 768, 1024 et 1440 px | Pas de défilement horizontal, calendrier et graphiques dans l'écran | Réussi |
| Refus de l'API | 14 demandes invalides : bon statut, bon code, aucun détail technique | Réussi |

Limites : axe-core ne trouve qu'une partie des problèmes d'accessibilité, et aucun essai n'a été fait avec un lecteur d'écran. Seul Chrome a été utilisé. Le tri par évolution n'a pas de parcours dédié.

## Le rendu

Neuf captures ont été comparées à l'œil, côte à côte, avec le design de référence : vue par défaut, survol de la courbe et vue filtrée sur ordinateur, vue mobile, fiche article, calendrier, puis largeurs de 360, 768 et 1024 px. Les dimensions sont identiques au pixel près. Les chiffres diffèrent, puisqu'ils viennent maintenant de la base.

Écarts voulus :

- le temps de lecture moyen d'un article va d'environ 60 à 83 secondes sur la vue par défaut, pour rester cohérent avec la durée des sessions ;
- moins de dates sous la courbe sur mobile, où elles se chevauchaient ;
- des gris un peu plus foncés, pour un contraste suffisant ;
- une pastille grise quand une évolution est nulle ou indéfinie ;
- un axe toujours en nombres entiers pour les visiteurs et les pages vues.

## Le double comptage

Le changement d'une ligne décrit dans [`demonstration.md`](demonstration.md) a été essayé sur une copie temporaire du backend. Le test visé échoue (`assert 7 == 4`), ainsi que huit autres tests de la suite. La ligne remise, les trois tests du fichier passent. L'essai a été refait dans le clone neuf avec les commandes Docker de la démonstration : même échec, puis même succès.

## Exploitation et livraison

| Contrôle | Résultat |
|---|---|
| Tests, types et style Python (`api-check`) | Réussi, 85 tests sur PostgreSQL |
| Tests, types, style et compilation de l'interface (`web-check`) | Réussi, 29 tests |
| Coupure réelle de l'API, puis reprise | Réussi : message d'erreur sur la page, « Réessayer » rend les chiffres après recréation du conteneur |
| Coupure réelle de la base, puis reprise | Réussi : erreur 503 en 3 secondes, reprise sans relancer l'API |
| Deuxième démarrage : mêmes chiffres, aucune ligne en double | Réussi : 229 904 sessions, 563 304 pages vues et réponse identique avant et après |
| Démarrage depuis un clone neuf, sans cache Docker, avec sa propre base | Réussi en 35 secondes sur un ordinateur portable ; tous les contrôles rejoués, mêmes chiffres |
