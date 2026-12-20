from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, StringConstraints

from app.db import init_db, save_result

ROOT = Path(__file__).resolve().parent.parent


def load_catalog():
    text = (ROOT / "app" / "catalog.txt").read_text(encoding="utf-8")
    items = []
    for line in text.splitlines():
        if line.strip():
            level, subject, title, *lab = line.strip().split("|")
            items.append({"level": int(level), "subject": subject,
                          "title": title, "lab": lab[0] if lab else None})
    return items


CATALOG = load_catalog()
LABS = {e["lab"] for e in CATALOG if e["lab"]}
init_db()
app = FastAPI(title="Virtual Science Lab")
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]


class Reading(BaseModel):
    v: float = Field(gt=0, le=100)
    i: float = Field(gt=0, le=100)


class Submission(BaseModel):
    student: Name
    readings: list[Reading] = Field(min_length=5, max_length=50)
    answer: float = Field(gt=0)


@app.get("/")
def home():
    return FileResponse(ROOT / "static" / "index.html")


@app.get("/lab/{name}")
def lab(name: str):
    if name not in LABS:
        raise HTTPException(404, "No such lab")
    return FileResponse(ROOT / "static" / f"{name}.html")


@app.get("/api/experiments")
def experiments(level: int | None = None, subject: str | None = None):
    return [
        e for e in CATALOG
        if (level is None or e["level"] == level)
        and (subject is None or e["subject"] == subject)
    ]


@app.post("/api/ohms/check")
def check(s: Submission):
    if len({round(r.v, 1) for r in s.readings}) < 5:
        raise HTTPException(400, "Take readings at 5 different voltages.")
    r = sum(p.v * p.i for p in s.readings) / sum(p.i ** 2 for p in s.readings)
    correct = abs(s.answer - r) <= 0.05 * r
    save_result(s.student, "ohms", s.answer, correct)
    return {"slope": round(r, 2), "correct": correct}