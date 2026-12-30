# Audience

Tableau de bord d'audience d'un média européen **fictif**. Une API Python (FastAPI) lit PostgreSQL et alimente une page React en TypeScript, avec Apache ECharts.

Toutes les données sont inventées par un script du dépôt. Aucune personne réelle, aucun compte à créer.

## Démarrer

Il faut seulement Docker avec Compose (version 2.20 ou plus) et une connexion Internet pour le premier lancement.

```bash
docker compose up --build --wait
```

Cette commande démarre PostgreSQL, applique la migration, charge les données de démonstration, puis lance l'API et l'interface.

| Adresse | Contenu |
|---|---|
| http://127.0.0.1:5183 | Tableau de bord |
| http://127.0.0.1:8010/docs | Documentation interactive de l'API |

La relancer est sans risque : les données déjà présentes ne sont pas ajoutées une seconde fois.

Si un port est déjà pris, copiez `.env.example` en `.env` et changez-le.

```bash
docker compose down       # arrête le projet, garde ses données
docker compose down -v    # arrête le projet et efface sa base de démonstration
```

Ces deux commandes ne concernent que ce projet.

## Une requête à essayer

Lecteurs belges, sur mobile, rubrique environnement, du 1er au 7 décembre 2026 :

```bash
curl "http://127.0.0.1:8010/api/audience?start=2026-12-01&end=2026-12-07&country=BE&section=environment&device=mobile"
```

La réponse contient les mesures de la semaine (`summary`), celles des sept jours précédents et l'écart en pourcentage. Résultat attendu avec les données fournies : 63 visiteurs, 69 sessions et 156 pages vues.

| Route | Rôle |
|---|---|
| `GET /api/health` | L'API joint-elle PostgreSQL ? |
| `GET /api/audience` | Indicateurs, comparaison, courbe, appareils, sources, articles |
| `GET /api/articles/{id}` | Détail d'un article, jour par jour |
| `GET /api/audience.csv` | Export quotidien, en français ou en anglais |

Filtres communs : `start`, `end` (1 à 90 jours, du 1er janvier au 30 décembre 2026), `country`, `section`, `device`. Un filtre inconnu ou une date impossible reçoit une erreur 422 expliquée.

## Le trajet d'un filtre

1. Un clic sur « Belgique » change l'état de la page : [`frontend/src/state.ts`](frontend/src/state.ts).
2. La page appelle `/api/audience?country=BE…` : [`frontend/src/api.ts`](frontend/src/api.ts).
3. FastAPI vérifie chaque paramètre : [`backend/app/filters.py`](backend/app/filters.py).
4. Le service demande les mesures des deux périodes et calcule les écarts : [`backend/app/service.py`](backend/app/service.py).
5. PostgreSQL fait les calculs, le code pays étant passé en paramètre : [`backend/app/queries.py`](backend/app/queries.py).

## Le modèle

- **`articles`** : 15 articles, avec leur rubrique et leur titre dans les deux langues.
- **`sessions`** : une visite. Visiteur fictif, date et heure, pays, appareil, source, rubrique, durée.
- **`page_views`** : une page lue pendant une session, avec son temps de lecture.

Convention de cette démonstration : toutes les pages d'une session appartiennent à une seule rubrique. La base la garantit avec deux clés étrangères composites.

## Les calculs

| Mesure | Formule |
|---|---|
| Visiteurs uniques | Visiteurs distincts **sur l'intervalle**. Quelqu'un qui revient compte une fois, donc le total n'est pas la somme des jours. |
| Durée moyenne | Durée totale des sessions / nombre de sessions |
| Taux de rebond | Sessions d'une seule page / nombre de sessions |
| Lecture moyenne d'un article | Temps de lecture total / nombre de vues |
| Évolution | 100 × (actuel − précédent) / précédent |

La période précédente est celle de même durée, juste avant. Sans base de comparaison, l'API renvoie `null` et la page affiche « — ».

Une session de trois pages occupe trois lignes après une jointure, et sa durée compterait trois fois. La requête compte donc d'abord les pages de chaque session. [`test_double_counting.py`](backend/tests/test_double_counting.py) montre l'erreur et vérifie le bon résultat.

## Vérifier

```bash
docker compose --profile test run --rm --build api-check    # lint, types et tests Python
docker compose --profile test build web-check               # lint, types, tests et compilation de l'interface
docker compose --profile test down                          # arrête tout le projet, base de test comprise
```

Les tests Python utilisent une vraie base PostgreSQL, séparée et en mémoire. Les contrôles dans le navigateur et le calcul indépendant des chiffres sont dans [`e2e/`](e2e). Les résultats obtenus sont dans [`docs/recette.md`](docs/recette.md), et une présentation de deux minutes dans [`docs/demonstration.md`](docs/demonstration.md).

## Choix et limites

- **SQL visible** : les requêtes sont écrites à la main, avec paramètres, plutôt que cachées par un ORM. Une seule requête sert aux jours, aux semaines, à la période et au CSV.
- **Jours de Paris** : une journée va de minuit à minuit, heure de Paris, y compris aux changements d'heure.
- **Semaines** : des blocs de sept jours à partir de la date choisie. Le dernier peut être plus court.
- **Pages et sessions** : une page vue est rattachée au jour où sa session a commencé.
- **Données simulées** : environ 230 000 sessions, du 3 octobre 2025 au 30 décembre 2026. Les volumes et les habitudes des visiteurs sont inventés, ils ne disent rien d'un vrai média.
- **Usage local** : aucune connexion d'utilisateur, ports ouverts sur cette machine seulement, mot de passe de base de données d'exemple. Le projet n'est pas prêt pour une mise en ligne.

Licences des polices, des icônes et d'Apache ECharts : [`frontend/THIRD_PARTY_LICENSES.txt`](frontend/THIRD_PARTY_LICENSES.txt).
