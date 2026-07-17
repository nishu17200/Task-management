import argparse
import sqlite3
from pathlib import Path

from sqlalchemy import create_engine, text

from app.database import build_database_url, is_sqlite_url
from app.models import Base


def quote_mysql_identifier(name: str) -> str:
    return f"`{name.replace('`', '``')}`"


def quote_sqlite_identifier(name: str) -> str:
    return f'"{name.replace(chr(34), chr(34) + chr(34))}"'


def chunks(items, size):
    for start in range(0, len(items), size):
        yield items[start:start + size]


def get_source_tables(source_conn):
    rows = source_conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    ).fetchall()
    return {row["name"] for row in rows}


def get_source_columns(source_conn, table_name):
    rows = source_conn.execute(
        f"PRAGMA table_info({quote_sqlite_identifier(table_name)})"
    ).fetchall()
    return [row["name"] for row in rows]


def clear_target_tables(target_conn, tables):
    target_conn.execute(text("SET FOREIGN_KEY_CHECKS=0"))
    for table in reversed(tables):
        target_conn.execute(text(f"DELETE FROM {quote_mysql_identifier(table.name)}"))
    target_conn.execute(text("SET FOREIGN_KEY_CHECKS=1"))


def import_table(source_conn, target_conn, table):
    source_columns = get_source_columns(source_conn, table.name)
    target_columns = [column.name for column in table.columns if column.name in source_columns]

    if not target_columns:
        return 0

    source_column_sql = ", ".join(quote_sqlite_identifier(column) for column in target_columns)
    rows = source_conn.execute(
        f"SELECT {source_column_sql} FROM {quote_sqlite_identifier(table.name)}"
    ).fetchall()

    if not rows:
        return 0

    target_column_sql = ", ".join(quote_mysql_identifier(column) for column in target_columns)
    value_sql = ", ".join(f":{column}" for column in target_columns)
    insert_sql = text(
        f"INSERT INTO {quote_mysql_identifier(table.name)} ({target_column_sql}) "
        f"VALUES ({value_sql})"
    )

    payload = [
        {column: row[column] for column in target_columns}
        for row in rows
    ]

    for batch in chunks(payload, 500):
        target_conn.execute(insert_sql, batch)

    return len(rows)


def main():
    parser = argparse.ArgumentParser(
        description="Migrate local SQLite task data into the configured MySQL database."
    )
    parser.add_argument(
        "--sqlite",
        default="tasks.db",
        help="Path to the source SQLite database. Default: tasks.db",
    )
    parser.add_argument(
        "--clear-target",
        action="store_true",
        help="Delete existing rows from target app tables before import.",
    )
    args = parser.parse_args()

    sqlite_path = Path(args.sqlite).resolve()
    if not sqlite_path.exists():
        raise SystemExit(f"SQLite database not found: {sqlite_path}")

    target_url = build_database_url()
    if is_sqlite_url(target_url):
        raise SystemExit(
            "Target database is SQLite. Set DATABASE_URL or DB_NAME/DB_USER/"
            "DB_PASSWORD/DB_HOST before running this migration."
        )

    target_engine = create_engine(target_url, pool_pre_ping=True)
    Base.metadata.create_all(bind=target_engine)

    source_conn = sqlite3.connect(sqlite_path)
    source_conn.row_factory = sqlite3.Row

    try:
        source_tables = get_source_tables(source_conn)
        app_tables = [table for table in Base.metadata.sorted_tables if table.name in source_tables]

        with target_engine.begin() as target_conn:
            target_conn.execute(text("SET FOREIGN_KEY_CHECKS=0"))

            if args.clear_target:
                for table in reversed(app_tables):
                    target_conn.execute(text(f"DELETE FROM {quote_mysql_identifier(table.name)}"))

            imported = {}
            for table in app_tables:
                imported[table.name] = import_table(source_conn, target_conn, table)

            target_conn.execute(text("SET FOREIGN_KEY_CHECKS=1"))

        total = sum(imported.values())
        print(f"Imported {total} rows from {sqlite_path}")
        for table_name, count in imported.items():
            print(f"  {table_name}: {count}")

    finally:
        source_conn.close()


if __name__ == "__main__":
    main()
