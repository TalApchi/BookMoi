# Likeness experiment (Nano Banana Pro)

Not app code. A one-off test of how well Google's Nano Banana Pro keeps the
child, adult and pet recognizable and consistent across pages.

1. Put 1–5 clear photos per character in `photos/child/`, `photos/adult/`, `photos/pet/`
   (git-ignored, never committed). Only your own, consented photos.
2. `GOOGLE_API_KEY` must be set in the environment.
3. `node experiments/likeness/run.mjs sheets` → review `out/<N>-photos/sheets/`, rerun until approved.
4. `node experiments/likeness/run.mjs scenes` → 6 scenes per variant in `out/<N>-photos/scenes/`.

By default it runs two variants, `PHOTO_COUNTS=1,3`: sheets built from only the first
photo vs the first three. This answers "how few photos does a parent really need?".
With only one photo per character, only the 1-photo variant runs.
5. Score blind: "who is this?" per image, 1–5 likeness, and note any blocked requests.

The model accepts at most 5 character reference images per request, which is why
scenes use one approved sheet per character instead of the raw photos.
A full run is ~9 images per variant, about $2.40 for both at the standard 2K price.
