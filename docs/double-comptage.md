# Le double comptage

Une session de trois pages occupe trois lignes dans la table `page_views`. Une jointure directe entre `sessions` et `page_views` la compte donc trois fois, et sa durée aussi. PostgreSQL ne signale aucune erreur : seuls les chiffres sont faux.

Cette page montre où le projet évite ce piège, et comment un test le surveille.

## La route

`GET /api/audience` est servie par la fonction `audience`, dans [`backend/app/main.py`](../backend/app/main.py).

- FastAPI vérifie les filtres avant d'entrer dans la fonction. Un pays inconnu reçoit une erreur 422.
- La fonction ouvre une seule transaction. Tous les chiffres d'une réponse décrivent donc le même état de la base.
- PostgreSQL calcule les totaux et les moyennes, Python les écarts et les parts. Le navigateur ne fait qu'afficher.

## La requête

`METRICS_BY_BUCKET`, dans [`backend/app/queries.py`](../backend/app/queries.py), procède en trois temps :

1. `selected_sessions` garde les sessions qui correspondent aux filtres.
2. `pages_per_session` compte les pages de chaque session. **Il reste une ligne par session.**
3. La requête finale joint ces deux résultats, puis regroupe par jour, par semaine ou sur toute la période.

La réduction à une ligne par session a lieu avant la jointure : chaque durée n'est ajoutée qu'une fois.

## Le test

[`backend/tests/test_double_counting.py`](../backend/tests/test_double_counting.py) utilise quatre sessions dont le résultat se calcule à la main.

| Session | Visiteur | Durée | Pages |
|---|---|---|---|
| s1 | v1 | 120 s | 2 |
| s2 | v2 | 60 s | 1 |
| s3 | v3 | 30 s | 1 |
| s4 | v1 | 210 s | 3 |

La durée moyenne juste est 420 / 4 = **105 secondes**.

## Reproduire l'erreur

Dans `pages_per_session`, remplacer une ligne :

```diff
-    GROUP BY page_views.session_id
+    GROUP BY page_views.id
```

La requête reste valide, mais elle garde maintenant une ligne par page. Lancer le test :

```bash
docker compose --profile test run --rm --build api-check pytest tests/test_double_counting.py
```

Il échoue, car les quatre sessions sont devenues sept, une par page :

```text
>       assert summary["sessions"]["current"] == 4
E       assert 7 == 4
FAILED tests/test_double_counting.py::test_a_session_with_three_pages_counts_once
```

| Mesure | Requête juste | Requête modifiée |
|---|---|---|
| Sessions | 4 | **7** |
| Durée moyenne | 105 s | **137 s** |
| Taux de rebond | 50 % | **100 %** |
| Visiteurs uniques | 3 | 3 |
| Pages vues | 7 | 7 |

Les visiteurs restent justes parce que `count(DISTINCT visitor_id)` ignore les répétitions. Les pages vues aussi, puisque chaque page est toujours comptée une fois.

Une fois la ligne d'origine remise, les trois tests passent. Pour arrêter ensuite la base de test :

```bash
docker compose --profile test stop test-db
```

## Le total des visiteurs

Additionner les visiteurs de chaque jour serait une autre forme de double comptage : ici, v1 est venu deux jours et compterait deux fois. Les visiteurs d'une période sont donc recomptés sur toute la période, et le troisième test du fichier le vérifie.
