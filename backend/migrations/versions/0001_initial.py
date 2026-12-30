"""Schéma initial : articles, sessions, pages vues."""

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE articles (
            id       text PRIMARY KEY,
            section  text NOT NULL
                     CHECK (section IN ('society', 'environment', 'culture', 'business', 'sport')),
            title_fr text NOT NULL,
            title_en text NOT NULL,
            UNIQUE (id, section)  -- cible de la clé étrangère composite de page_views
        )
    """)
    op.execute("""
        CREATE TABLE sessions (
            id               text PRIMARY KEY,
            visitor_id       text NOT NULL,
            started_at       timestamptz NOT NULL,
            country          text NOT NULL
                             CHECK (country IN ('FR', 'BE', 'CH', 'DE', 'ES', 'IT')),
            device           text NOT NULL
                             CHECK (device IN ('mobile', 'desktop', 'tablet')),
            source           text NOT NULL
                             CHECK (source IN
                                 ('organic', 'direct', 'social', 'referral', 'newsletter')),
            section          text NOT NULL
                             CHECK (section IN
                                 ('society', 'environment', 'culture', 'business', 'sport')),
            duration_seconds integer NOT NULL CHECK (duration_seconds >= 0),
            UNIQUE (id, section)  -- cible de la clé étrangère composite de page_views
        )
    """)
    # Convention « une session = une seule rubrique », garantie par la base : la page porte
    # la même rubrique que sa session ET que son article, sinon l'insertion est refusée.
    op.execute("""
        CREATE TABLE page_views (
            id           bigint PRIMARY KEY,
            session_id   text NOT NULL,
            article_id   text NOT NULL,
            section      text NOT NULL,
            read_seconds integer NOT NULL CHECK (read_seconds >= 0),
            FOREIGN KEY (session_id, section) REFERENCES sessions (id, section),
            FOREIGN KEY (article_id, section) REFERENCES articles (id, section)
        )
    """)
    # Tous les écrans filtrent d'abord sur une période : c'est le filtre le plus sélectif.
    # Pays, rubrique et appareil ont trop peu de valeurs pour mériter leur propre index.
    op.execute("CREATE INDEX sessions_started_at_idx ON sessions (started_at)")
    # Retrouve les pages des sessions choisies sans lire toute la table.
    op.execute("CREATE INDEX page_views_session_id_idx ON page_views (session_id)")
    # Version des données de démonstration déjà chargée (voir app/seed.py).
    op.execute("""
        CREATE TABLE demo_dataset (
            version   text PRIMARY KEY,
            loaded_at timestamptz NOT NULL DEFAULT now()
        )
    """)


def downgrade() -> None:
    op.execute("DROP TABLE demo_dataset, page_views, sessions, articles")
