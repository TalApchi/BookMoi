import { useEffect, useRef, useState } from "react";
import { isLocked, type ServerBook, type TextAmount } from "../../shared/api";

const AMOUNTS: { value: TextAmount; label: string; hint: string }[] = [
  { value: "less", label: "פחות מלל", hint: "שורה או שתיים בעמוד, האיורים מספרים" },
  { value: "normal", label: "רגיל", hint: "מומלץ לגיל" },
  { value: "more", label: "יותר מלל", hint: "יותר דיאלוגים ותיאורים" },
];
import { navigate, paths } from "../../routing/router";
import { Notice } from "../../ui/Notice";
import { BookImage, JobBar, useAction, type Accept } from "./common";

const OWN_IDEA = -1;

/** Step 2: optional story directions, then "write and illustrate"; shows progress while it happens. */
export function StoryStep({
  book,
  accept,
}: {
  book: ServerBook;
  accept: Accept;
}) {
  const { run, pending, error } = useAction(accept);
  const [choice, setChoice] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [textAmount, setTextAmount] = useState<TextAmount>(
    book.textAmount ?? "normal",
  );
  const asked = useRef(false);
  const running = book.job?.status === "running";
  const wantsIdeas = book.generationPreference === "suggestions";

  // Parents who asked for suggestions get them without an extra click.
  useEffect(() => {
    if (
      book.stage === "story" &&
      wantsIdeas &&
      book.ideas.length === 0 &&
      !running &&
      !asked.current &&
      book.job?.status !== "failed"
    ) {
      asked.current = true;
      void run("ideas", `books/${book.id}/ideas`);
    }
  }, [book, wantsIdeas, running, run]);

  // When the book is ready, go straight to it.
  const prevStage = useRef(book.stage);
  useEffect(() => {
    if (prevStage.current !== "review" && book.stage === "review")
      navigate(paths.made(book.id, "book"));
    prevStage.current = book.stage;
  }, [book.stage, book.id]);

  if (book.stage === "writing" || book.stage === "illustrating")
    return <Making book={book} accept={accept} />;
  if (book.stage !== "story") {
    return (
      <div className="step">
        <header className="step-head">
          <h1 tabIndex={-1}>הסיפור נכתב</h1>
          <p className="lede">הכותרת: {book.titleVocalized || book.title}</p>
        </header>
        <a className="btn btn-primary" href={paths.made(book.id, "book")}>
          לספר
        </a>
      </div>
    );
  }

  const direction =
    choice !== null && choice !== OWN_IDEA && book.ideas[choice]
      ? `${book.ideas[choice].title}: ${book.ideas[choice].summary}`
      : "";
  const canWrite =
    !running &&
    !pending &&
    (!wantsIdeas || book.ideas.length === 0 || choice !== null);

  return (
    <div className="step">
      <header className="step-head">
        <h1 tabIndex={-1}>
          {wantsIdeas ? "לאן הסיפור הולך?" : "כותבים את הסיפור"}
        </h1>
        <p className="lede">
          הרעיון שלכם: <q>{book.idea}</q>
        </p>
      </header>

      {wantsIdeas && (
        <section className="form-section" aria-labelledby="ideas-h">
          <h2 id="ideas-h" className="section-title">
            שלושה כיוונים, אחד בשבילכם
          </h2>
          {book.job?.kind === "ideas" && <JobBar book={book} accept={accept} />}
          {book.ideas.length > 0 && (
            <fieldset className="choice-group">
              <legend className="sr-only">בחרו כיוון לסיפור</legend>
              <div className="choices">
                {book.ideas.map((idea, i) => (
                  <label key={i} className="choice idea-choice">
                    <input
                      type="radio"
                      name="idea"
                      checked={choice === i}
                      onChange={() => setChoice(i)}
                    />
                    <span className="choice-text">
                      <span className="choice-title">{idea.title}</span>
                      <span className="choice-hint">{idea.summary}</span>
                    </span>
                  </label>
                ))}
                <label className="choice idea-choice">
                  <input
                    type="radio"
                    name="idea"
                    checked={choice === OWN_IDEA}
                    onChange={() => setChoice(OWN_IDEA)}
                  />
                  <span className="choice-text">
                    <span className="choice-title">
                      אף אחד מהם. לכתוב בדיוק לפי הרעיון שלי
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>
          )}
          {book.ideas.length > 0 && (
            <button
              type="button"
              className="link-btn"
              disabled={running || !!pending}
              onClick={() => void run("ideas", `books/${book.id}/ideas`)}
            >
              עוד 3 כיוונים אחרים
            </button>
          )}
        </section>
      )}

      <section className="form-section" aria-labelledby="amount-h">
        <h2 id="amount-h" className="section-title">
          כמה מלל בכל עמוד?
        </h2>
        <fieldset className="choice-group" aria-describedby="amount-hint">
          <legend className="sr-only">כמה מלל בכל עמוד?</legend>
          <p id="amount-hint" className="field-hint">
            ברירת המחדל מותאמת לגיל {book.readerAge}. אפשר להזיז קצת לכל כיוון.
          </p>
          <div className="choices">
            {AMOUNTS.map((a) => (
              <label key={a.value} className="choice">
                <input
                  type="radio"
                  name="text-amount"
                  checked={textAmount === a.value}
                  onChange={() => setTextAmount(a.value)}
                />
                <span className="choice-text">
                  <span className="choice-title">{a.label}</span>
                  <span className="choice-hint">{a.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="form-section" aria-labelledby="notes-h">
        <h2 id="notes-h" className="section-title">
          עוד משהו שחשוב לכם?
        </h2>
        <div className="field">
          <label htmlFor="notes">
            משפט שחייב להופיע, מקום אהוב, מילה שהילד אומר{" "}
            <span className="optional">(לא חובה)</span>
          </label>
          <textarea
            id="notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </section>

      {error && (
        <Notice tone="error" title="זה לא עבד">
          <p>{error}</p>
        </Notice>
      )}
      {book.job?.kind === "story" && <JobBar book={book} accept={accept} />}

      <div className="form-footer">
        <button
          type="button"
          className="btn btn-primary btn-lg"
          disabled={!canWrite}
          onClick={() =>
            void run("story", `books/${book.id}/story`, {
              direction,
              notes,
              textAmount,
            })
          }
        >
          {pending === "story" ? "מתחילים…" : "כתבו ואיירו את הספר"}
        </button>
        <p className="field-hint">
          {wantsIdeas && book.ideas.length > 0 && choice === null
            ? "בחרו כיוון כדי להמשיך."
            : "קודם נכתב כל הסיפור, ואז מציירים טעימה: הכריכה ושני העמודים הראשונים. כל השאר מצויר אחרי ההזמנה."}
        </p>
      </div>
    </div>
  );
}

/** While the story is written and pages are drawn: progress and pages as they arrive. */
function Making({ book, accept }: { book: ServerBook; accept: Accept }) {
  const all = book.cover ? [book.cover, ...book.pages] : [];
  // Only the free taste is drawn now; the locked pages would just look stuck.
  const pages = all.filter((p) => !isLocked(book, p));
  const locked = all.length - 1 - (pages.length - 1);
  return (
    <div className="step">
      <header className="step-head">
        <h1 tabIndex={-1}>
          {book.stage === "writing"
            ? "כותבים את הסיפור…"
            : `מאיירים את "${book.title}"`}
        </h1>
        <p className="lede">
          {book.stage === "writing"
            ? "עוד רגע יהיה טקסט מנוקד, ואז מתחילים לצייר."
            : `הסיפור כתוב: ${book.pages.length} עמודים. עכשיו מציירים את הכריכה ואת ${book.pages.length - locked} העמודים הראשונים לטעימה, ` +
              `ואת ${locked} הנותרים מיד אחרי ההזמנה. כל ציור נבדק שהדמויות דומות לאישור שלכם. אפשר לסגור את הדף ולחזור.`}
        </p>
      </header>
      <JobBar book={book} accept={accept} />
      {pages.length > 0 && (
        <ul className="making-grid" aria-label="העמודים">
          {pages.map((p) => (
            <li
              key={p.id}
              className={`making-tile is-${p.illustration.status}`}
            >
              {p.illustration.imageId ? (
                <BookImage
                  book={book}
                  imageId={p.illustration.imageId}
                  alt=""
                />
              ) : (
                <span className="making-empty" aria-hidden="true" />
              )}
              <span className="making-label">
                {p.number === 0 ? "כריכה" : `עמוד ${p.number}`}
                {p.illustration.status === "generating" && " · מציירים"}
                {p.illustration.status === "failed" && " · נכשל"}
                {p.illustration.attempts.length > 1 &&
                  ` · ניסיון ${p.illustration.attempts.length}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
