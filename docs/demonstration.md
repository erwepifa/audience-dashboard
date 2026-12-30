# Démonstration en deux minutes

Une route Python, sa requête SQL, et le test qui repère un double comptage.

## Avant de commencer

```bash
docker compose up --build --wait
docker compose --profile test run --rm --build api-check pytest tests/test_double_counting.py
```

La seconde commande prépare l'image de test, pour ne pas attendre pendant la démonstration. Ouvrir trois fichiers : `backend/app/main.py`, `backend/app/queries.py` et `backend/tests/test_double_counting.py`.

## 0:00 – 0:25 · La page

Ouvrir http://127.0.0.1:5183. Choisir **Belgique**, **Environnement** et **Mobile**.

> « Chaque filtre relance un appel à l'API. PostgreSQL fait les totaux et les moyennes, Python les écarts et les parts. Le navigateur ne fait qu'afficher. »

La même demande, sans la page, pour la première semaine de décembre :

```bash
curl "http://127.0.0.1:8010/api/audience?start=2026-12-01&end=2026-12-07&country=BE&section=environment&device=mobile"
```

Dans `summary` : 63 visiteurs, 69 sessions, 156 pages vues.

## 0:25 – 0:45 · La route

Dans `backend/app/main.py`, montrer la fonction `audience`.

> « FastAPI vérifie les filtres avant d'entrer dans la fonction. Un pays inconnu reçoit une erreur 422. La fonction ouvre une seule transaction : tous les chiffres d'une réponse décrivent le même état de la base. »

## 0:45 – 1:15 · La requête

Dans `backend/app/queries.py`, montrer `METRICS_BY_BUCKET`.

1. `selected_sessions` garde les sessions qui correspondent aux filtres.
2. `pages_per_session` compte les pages de chaque session. **Il reste une ligne par session.**
3. La requête finale regroupe par jour, par semaine ou sur toute la période.

> « Une session de trois pages a trois lignes dans la table des pages. Si on la joignait directement, elle compterait trois fois, et sa durée aussi. On réduit donc à une ligne par session avant de joindre. »

## 1:15 – 2:00 · Le test qui voit l'erreur

Dans `backend/tests/test_double_counting.py`, quatre sessions durent 120, 60, 30 et 210 secondes. La moyenne juste est 420 / 4 = **105 secondes**. La dernière session contient trois pages.

Casser la requête en changeant une seule ligne de `pages_per_session` :

```diff
-    GROUP BY page_views.session_id
+    GROUP BY page_views.id
```

La requête reste valide, mais elle garde maintenant une ligne par page. Relancer :

```bash
docker compose --profile test run --rm --build api-check pytest tests/test_double_counting.py
```

Le test échoue :

```text
>       assert summary["sessions"]["current"] == 4
E       assert 7 == 4
FAILED tests/test_double_counting.py::test_a_session_with_three_pages_counts_once
```

> « Quatre sessions sont devenues sept, une par page. Aucune erreur SQL : seul un test avec un résultat connu d'avance peut le voir. »

Remettre la ligne d'origine et relancer : `3 passed`.

## Après

```bash
git diff backend/app/queries.py               # ne doit rien afficher
docker compose --profile test stop test-db    # arrête seulement la base de test
```

## Si on vous demande…

- **Pourquoi le nombre de visiteurs reste-t-il juste une fois la requête cassée ?** Il utilise `count(DISTINCT visitor_id)`, que les répétitions ne changent pas. Les pages vues restent justes aussi. Le nombre de sessions, la durée moyenne et le rebond deviennent faux.
- **Pourquoi ne pas additionner les visiteurs de chaque jour ?** Une personne venue deux jours compterait deux fois. Le troisième test du fichier le vérifie.
- **D'autres tests échouent-ils ?** Oui. Avec cette ligne modifiée, la suite complète compte neuf échecs, dont ceux du CSV et des semaines.
