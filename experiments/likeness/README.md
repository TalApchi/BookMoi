# Likeness experiment (Nano Banana Pro)

Not app code. A one-off test of how well Google's Nano Banana Pro keeps the
child, adult and pet recognizable and consistent across pages.

1. Put 3–5 clear photos per character in `photos/child/`, `photos/adult/`, `photos/pet/`
   (git-ignored, never committed). Only your own, consented photos.
2. `GOOGLE_API_KEY` must be set in the environment.
3. `node experiments/likeness/run.mjs sheets` → review `out/sheets/`, rerun until approved.
4. `node experiments/likeness/run.mjs scenes` → 6 scenes in `out/scenes/` (2 with all three).
5. Score blind: "who is this?" per image, 1–5 likeness, and note any blocked requests.

The model accepts at most 5 character reference images per request, which is why
scenes use one approved sheet per character instead of the raw photos.
A full run is ~9 images, about $1.20 at the standard 2K price.
