import sqlite3
from contextlib import closing
from pathlib import Path

DB = Path(__file__).resolve().parent.parent / "lab.db"


def init_db():
    with closing(sqlite3.connect(DB)) as con, con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS results (
                id INTEGER PRIMARY KEY,
                student TEXT NOT NULL,
                experiment TEXT NOT NULL,
                answer REAL NOT NULL,
                correct INTEGER NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)


def save_result(student, experiment, answer, correct):
    with closing(sqlite3.connect(DB)) as con, con:
        con.execute(
            "INSERT INTO results (student, experiment, answer, correct) VALUES (?, ?, ?, ?)",
            (student, experiment, answer, correct),
        )


if __name__ == "__main__":
    init_db()
    with closing(sqlite3.connect(DB)) as con:
        for row in con.execute("SELECT * FROM results ORDER BY id DESC"):
            print(row)