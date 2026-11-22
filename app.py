import os

import psycopg
from flask import Flask, render_template

app = Flask(__name__)


def read_items():
    with psycopg.connect(
        host=os.environ["DB_HOST"],
        dbname=os.environ["DB_NAME"],
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        connect_timeout=3,
    ) as connection:
        return connection.execute("SELECT id, name FROM items ORDER BY id").fetchall()


@app.get("/")
def index():
    return render_template("index.html", items=read_items())


@app.get("/health")
def health():
    try:
        read_items()
    except psycopg.Error:
        return {"status": "unavailable", "database": "unavailable"}, 503
    return {"status": "ok", "database": "connected"}


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000)
