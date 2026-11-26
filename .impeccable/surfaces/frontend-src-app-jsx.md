---
version: 1
slug: "frontend-src-app-jsx"
primary_target: "frontend/src/App.jsx"
related_targets: ["frontend/src/pages/Home.jsx","frontend/src/pages/SearchPage.jsx","frontend/src/pages/WatchlistPage.jsx"]
---

## Scope
Whole Cinephilia web app (home, search results, film note dialog, watchlist). Mode: Operate (the visitor finds a film to watch tonight). Audience: film lovers choosing something at home in the evening, on a laptop or phone in low light.

## Direction contract
THESIS: Choosing a film should feel like reading a repertory cinema's season programme, written for you. Refuses the streaming-catalogue default: hover-reveal poster rows, Netflix red, AI-hero particles.
OWN-WORLD: Auditorium-dark warm velvet ground (#120c0e family), bone programme text, tungsten-amber projector light as the single accent (focus, active, links). Printed programme slips in bone paper with oxblood ink for the feature picks. Didone display (Bodoni Moda) for titles; Libre Franklin for everything else, with tabular numerals for years and scores. Hairline rules, no cards-in-cards, no gradients-as-content.
STORY: The visitor says what they are in the mood for in plain words, sees three feature picks with a one-line reason each, scans the rest as a typeset list, and adds films to their season.
FIRST VIEWPORT: Home: one large serif question "What are you in the mood for tonight?" with a full-width writing line input and four mood prompts below; the Now Showing strip peeks above the fold. Primary action is the input.
FORM: Repertory season programme (pinned by the user; position 1). seed: none (pinned)
SIGNATURE: A film-leader countdown (5, 4, 3...) is the loading and cold-start state; results arrive as programme slips.

## Unresolved
Backend cold-start duration is owned by the user (Render free tier).
