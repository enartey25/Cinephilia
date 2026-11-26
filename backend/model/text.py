"""The single definition of the text we embed for each movie (shared by ingest + embed)."""

import hashlib


def embed_text(row: dict) -> str:
    def join(values, n):
        return ", ".join([v for v in (values or []) if v][:n])

    parts = [f"{row.get('title') or ''}."]
    if row.get("genres"):
        parts.append(f"{join(row['genres'], 5)}.")
    if row.get("director"):
        parts.append(f"Directed by {row['director']}.")
    if row.get("cast_names"):
        parts.append(f"Starring {join(row['cast_names'], 5)}.")
    if row.get("keywords"):
        parts.append(f"Themes: {join(row['keywords'], 12)}.")
    if row.get("tagline"):
        parts.append(row["tagline"])
    if row.get("overview"):
        parts.append(row["overview"])
    return " ".join(parts)


def content_hash(row: dict) -> str:
    return hashlib.sha1(embed_text(row).encode("utf-8")).hexdigest()
