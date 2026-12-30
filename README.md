<div align="center">

<img src="frontend/public/favicon.svg" width="64" alt="">

# Audience

**Le tableau de bord d'audience d'un média européen fictif.**<br>
Une API Python lit PostgreSQL et alimente une page React.

![Python 3.13](https://img.shields.io/badge/Python-3.13-00796B?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-00796B?logo=fastapi&logoColor=white)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-00796B?logo=postgresql&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-00796B?logo=react&logoColor=white)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6-00796B?logo=typescript&logoColor=white)
![Apache ECharts 6](https://img.shields.io/badge/ECharts-6-00796B?logo=apacheecharts&logoColor=white)

[Démarrer](#démarrer) · [Visite](#visite) · [Fonctionnement](#fonctionnement) · [API](#api) · [Tests](#vérifier) · [Limites](#choix-et-limites)

</div>

![Le tableau de bord sur ordinateur : quatre indicateurs, la courbe comparée à la période précédente, les appareils, les articles et les sources](docs/captures/ordinateur.png)

Toutes les données sont inventées par un script du dépôt. Aucune personne réelle, aucun compte à créer.

## Démarrer

Il faut seulement [Docker](https://docs.docker.com/get-started/get-docker/) avec Compose (version 2.20 ou plus), et une connexion Internet pour le premier lancement.

**1. Récupérer le projet**

```bash
git clone https://github.com/erwepifa/audience-dashboard.git
cd audience-dashboard
```

**2. Le lancer**

```bash
docker compose up --build --wait
```

Cette commande démarre PostgreSQL, crée les tables, charge les données de démonstration, puis lance l'API et la page. Elle rend la main quand tout est prêt.

**3. L'ouvrir**

| Adresse | Contenu |
|---|---|
| http://127.0.0.1:5183 | Tableau de bord |
| http://127.0.0.1:8010/docs | Documentation interactive de l'API |

**4. L'arrêter**

```bash
docker compose down       # arrête le projet, garde ses données
docker compose down -v    # arrête le projet et efface sa base de démonstration
```

Ces deux commandes ne concernent que ce projet. Le relancer est sans risque : les données déjà présentes ne sont pas ajoutées une seconde fois.

<details>
<summary><b>Un problème au lancement ?</b></summary>

<br>

| Situation | Solution |
|---|---|
| « Cannot connect to the Docker daemon » | Docker n'est pas démarré : ouvrir Docker Desktop, puis relancer. |
| « port is already allocated » ou « address already in use » | Copier `.env.example` en `.env`, changer le port concerné, puis relancer. |
| Un service ne démarre pas | `docker compose ps -a` montre lequel, `docker compose logs setup api` montre pourquoi. |

</details>

## Visite

### Filtrer

Dates, pays, rubrique, appareil : chaque choix recalcule toute la page. Ici, les lecteurs belges sur mobile, rubrique environnement, sur 90 jours et par semaine.

![La page filtrée sur la Belgique, la rubrique Environnement et le mobile, avec la durée moyenne par semaine](docs/captures/filtres.png)

- **Quatre indicateurs**, comparés à la période précédente. Un clic sur une carte l'affiche dans la courbe.
- **Une courbe** par jour ou par semaine, avec le détail des deux périodes au survol.
- **Les articles**, triables par vues, temps de lecture ou évolution, avec une fiche pour chacun.
- **Un export CSV**, et une interface en français ou en anglais.

### Sur mobile

| Vue d'ensemble | Choix des dates | Fiche d'un article |
|:---:|:---:|:---:|
| <img src="docs/captures/mobile.png" width="250" alt="La vue d'ensemble sur mobile"> | <img src="docs/captures/calendrier.png" width="250" alt="Le calendrier ouvert, avec les raccourcis 7, 14, 30 et 90 jours"> | <img src="docs/captures/article.png" width="250" alt="La fiche d'un article, avec ses pages vues jour par jour"> |

## Fonctionnement

```mermaid
flowchart LR
    page["Page<br>React, ECharts"] -- "filtres" --> api["API<br>FastAPI"]
    api -- "SQL avec paramètres" --> db[("PostgreSQL")]
    db -- "totaux et moyennes" --> api
    api -- "JSON ou CSV" --> page
    setup["Préparation<br>tables et données"] -. "au lancement" .-> db
```

| Dossier | Contenu |
|---|---|
| [`backend/`](backend) | L'API, les requêtes SQL, la création des tables et des données, les tests Python |
| [`frontend/`](frontend) | La page, les graphiques, les tests de l'interface |
| [`e2e/`](e2e) | Les parcours dans un vrai navigateur et le calcul indépendant des chiffres |
| [`docs/`](docs) | La recette, la démonstration en deux minutes, les captures |

### Le trajet d'un filtre

1. Un clic sur « Belgique » change l'état de la page : [`frontend/src/state.ts`](frontend/src/state.ts).
2. La page appelle `/api/audience?country=BE…` : [`frontend/src/api.ts`](frontend/src/api.ts).
3. FastAPI vérifie chaque paramètre : [`backend/app/filters.py`](backend/app/filters.py).
4. Le service demande les mesures des deux périodes et calcule les écarts : [`backend/app/service.py`](backend/app/service.py).
5. PostgreSQL fait les calculs, le code pays étant passé en paramètre : [`backend/app/queries.py`](backend/app/queries.py).

### Le modèle

- **`articles`** : 15 articles, avec leur rubrique et leur titre dans les deux langues.
- **`sessions`** : une visite. Visiteur fictif, date et heure, pays, appareil, source, rubrique, durée.
- **`page_views`** : une page lue pendant une session, avec son temps de lecture.

Convention de cette démonstration : toutes les pages d'une session appartiennent à une seule rubrique. La base la garantit avec deux clés étrangères composites.

### Les calculs

| Mesure | Formule |
|---|---|
| Visiteurs uniques | Visiteurs distincts **sur l'intervalle**. Quelqu'un qui revient compte une fois, donc le total n'est pas la somme des jours. |
| Durée moyenne | Durée totale des sessions / nombre de sessions |
| Taux de rebond | Sessions d'une seule page / nombre de sessions |
| Lecture moyenne d'un article | Temps de lecture total / nombre de vues |
| Évolution | 100 × (actuel − précédent) / précédent |

La période précédente est celle de même durée, juste avant. Sans base de comparaison, l'API renvoie `null` et la page affiche « — ».

Une session de trois pages occupe trois lignes après une jointure, et sa durée compterait trois fois. La requête compte donc d'abord les pages de chaque session. [`test_double_counting.py`](backend/tests/test_double_counting.py) montre l'erreur et vérifie le bon résultat.

## API

| Route | Rôle |
|---|---|
| `GET /api/health` | L'API joint-elle PostgreSQL ? |
| `GET /api/audience` | Indicateurs, comparaison, courbe, appareils, sources, articles |
| `GET /api/articles/{id}` | Détail d'un article, jour par jour |
| `GET /api/audience.csv` | Export quotidien, en français ou en anglais |

Filtres communs : `start`, `end` (1 à 90 jours, du 1er janvier au 30 décembre 2026), `country`, `section`, `device`. Un filtre inconnu ou une date impossible reçoit une erreur 422 expliquée.

**Un exemple** : les lecteurs belges, sur mobile, rubrique environnement, du 1er au 7 décembre 2026.

```bash
curl "http://127.0.0.1:8010/api/audience?start=2026-12-01&end=2026-12-07&country=BE&section=environment&device=mobile"
```

Dans `summary`, avec les données fournies : 63 visiteurs, 69 sessions et 156 pages vues, puis les mesures des sept jours précédents et l'écart en pourcentage.

## Vérifier

```bash
docker compose --profile test run --rm --build api-check    # lint, types et tests Python
docker compose --profile test build web-check               # lint, types, tests et compilation de l'interface
docker compose --profile test down                          # arrête tout le projet, base de test comprise
```

Les tests Python utilisent une vraie base PostgreSQL, séparée et en mémoire. Résultats du 30 décembre 2026 :

| Contrôle | Résultat |
|---|---|
| Tests Python | 85 réussis |
| Tests de l'interface | 29 réussis |
| Parcours dans Chrome et refus de l'API | 45 réussis |
| Chiffres recalculés à part, puis comparés à l'API | 35 cas, aucun écart |

Le détail est dans [`docs/recette.md`](docs/recette.md), et une présentation du code en deux minutes dans [`docs/demonstration.md`](docs/demonstration.md).

## Choix et limites

- **SQL visible** : les requêtes sont écrites à la main, avec paramètres, plutôt que cachées par un ORM. Une seule requête sert aux jours, aux semaines, à la période et au CSV.
- **Jours de Paris** : une journée va de minuit à minuit, heure de Paris, y compris aux changements d'heure.
- **Semaines** : des blocs de sept jours à partir de la date choisie. Le dernier peut être plus court.
- **Pages et sessions** : une page vue est rattachée au jour où sa session a commencé.
- **Données simulées** : environ 230 000 sessions, du 3 octobre 2025 au 30 décembre 2026. Les volumes et les habitudes des visiteurs sont inventés, ils ne disent rien d'un vrai média.
- **Usage local** : aucune connexion d'utilisateur, ports ouverts sur cette machine seulement, mot de passe de base de données d'exemple. Le projet n'est pas prêt pour une mise en ligne.

Licences des polices, des icônes et d'Apache ECharts : [`frontend/THIRD_PARTY_LICENSES.txt`](frontend/THIRD_PARTY_LICENSES.txt).
