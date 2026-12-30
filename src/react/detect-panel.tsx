import {
  type KeyboardEvent,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  MAX_TERM_LENGTH,
  MAX_TERMS,
  type Term,
  type TermMode,
  TOGGLES,
  type Toggle,
} from "../core/detect/categories";
import type { Found } from "../core/detect/find";
import type { Proposal } from "../ui/proposals";
import { HostText, useTranslation } from "./i18n";
import type { MessageKey, Named } from "./i18n-core";
import { ReviewList } from "./review-list";

interface DetectPanelProps {
  bitmap: ImageBitmap;
  proposals: Proposal[];
  enabled: Toggle[];
  onEnabledChange: (enabled: Toggle[]) => void;
  onRunning: (running: boolean) => void;
  onIncomplete: (incomplete: boolean) => void;
  onFound: (found: Found[], bitmap: ImageBitmap) => number;
  onAccept: (id: number) => void;
  onDismiss: (id: number) => void;
  onAcceptAll: () => void;
  onDismissAll: () => void;
  onHighlight: (id: number | null) => void;
}

type Phase =
  "idle" | "loading" | "recognizing" | "done" | "cancelled" | "failed";

const KIND_LABELS: Record<Toggle, MessageKey> = {
  secrets: "detect.kinds.secrets",
  email: "detect.kinds.email",
  phone: "detect.kinds.phone",
  "cpf-cnpj": "detect.kinds.cpfCnpj",
  iban: "detect.kinds.iban",
  ip: "detect.kinds.ip",
};

const PROBLEM_MESSAGES = {
  empty: null,
  "too-long": "detect.terms.errors.tooLong",
  invalid: "detect.terms.errors.invalid",
  "too-complex": "detect.terms.errors.tooComplex",
  limit: "detect.terms.errors.limit",
  duplicate: "detect.terms.errors.duplicate",
} as const;

export function DetectPanel({
  bitmap,
  proposals,
  enabled,
  onEnabledChange,
  onRunning,
  onIncomplete,
  onFound,
  onAccept,
  onDismiss,
  onAcceptAll,
  onDismissAll,
  onHighlight,
}: DetectPanelProps) {
  const { t } = useTranslation();
  const { ocrBase } = useContext(HostText);
  const id = useId();
  const [terms, setTerms] = useState<Term[]>([]);
  const [draft, setDraft] = useState("");
  const [draftMode, setDraftMode] = useState<TermMode>("text");
  const [draftError, setDraftError] = useState<MessageKey | null>(null);
  // Kept as key and values, so it follows a change of language.
  const [termAnnouncement, setTermAnnouncement] =
    useState<[MessageKey, Named]>();
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [foundCount, setFoundCount] = useState(0);
  const [resultCount, setResultCount] = useState(0);
  const termInput = useRef<HTMLInputElement>(null);
  const termList = useRef<HTMLUListElement>(null);
  const findButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const removedIndex = useRef<number | null>(null);
  const wasRunning = useRef(false);
  // The matching code, with its regex engine, loads when the first entry is checked or searched.
  const adding = useRef(false);
  const again = useRef(false);
  const [, rerun] = useState(0);
  // The run in progress; a cancelled or superseded run no longer matches and is ignored.
  const current = useRef<AbortController | null>(null);
  const latest = useRef({ draft, terms });

  useLayoutEffect(() => {
    latest.current = { draft, terms };
  });

  const running = phase === "loading" || phase === "recognizing";
  const nothingToLookFor = enabled.length === 0 && terms.length === 0;

  const stop = useCallback(() => {
    current.current?.abort();
    current.current = null;
  }, []);

  useEffect(() => {
    onRunning(running);
  }, [running, onRunning]);

  const incomplete = phase === "cancelled" || phase === "failed";
  useEffect(() => {
    onIncomplete(incomplete);
  }, [incomplete, onIncomplete]);

  // A new image makes the run and its results stale.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the bitmap is the trigger, not a value the effect reads
  useEffect(() => {
    stop();
    setPhase("idle");
  }, [bitmap, stop]);

  useEffect(() => stop, [stop]);

  // An Enter that arrives while the matching code loads is not lost: it runs once the first add is in.
  useEffect(() => {
    if (!again.current || adding.current) return;
    again.current = false;
    void addTerm();
  });

  useEffect(() => {
    if (running) cancelButton.current?.focus();
    else if (wasRunning.current) {
      const active = document.activeElement;
      if (!active || active === document.body) findButton.current?.focus();
    }
    wasRunning.current = running;
  }, [running]);

  // After a term is removed, focus goes to the one that took its place, or back to the input.
  useEffect(() => {
    const index = removedIndex.current;
    if (index === null) return;
    removedIndex.current = null;
    const buttons =
      termList.current?.querySelectorAll<HTMLButtonElement>("button");
    const next = buttons?.[Math.min(index, (buttons?.length ?? 0) - 1)];
    (next ?? termInput.current)?.focus();
  });

  // Enter that confirms an IME or dead-key composition (keyCode 229 on some browsers) is not an add.
  function onEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    void addTerm();
  }

  async function addTerm() {
    const value = draft.trim();
    if (value === "" || running) return;
    if (adding.current) {
      again.current = true;
      return;
    }
    const term: Term = { mode: draftMode, value };
    adding.current = true;
    const { checkTerm } = await import("../core/detect/terms").finally(() => {
      adding.current = false;
      if (again.current) rerun((count) => count + 1);
    });
    const problem = checkTerm(term, latest.current.terms);
    if (problem) {
      setDraftError(PROBLEM_MESSAGES[problem]);
      return;
    }
    const next = [...latest.current.terms, term];
    setTerms(next);
    // The input may have changed while the matching code was loading.
    if (latest.current.draft.trim() === value) setDraft("");
    setDraftError(null);
    setTermAnnouncement([
      "detect.terms.added",
      { term: value, count: next.length },
    ]);
  }

  function removeTerm(index: number) {
    const removed = terms[index];
    if (!removed || running) return;
    const next = terms.filter((_, i) => i !== index);
    setTerms(next);
    setTermAnnouncement([
      "detect.terms.removed",
      { term: removed.value, count: next.length },
    ]);
    removedIndex.current = index;
  }

  function toggleKind(toggle: Toggle, checked: boolean) {
    onEnabledChange(
      checked
        ? [...enabled, toggle]
        : enabled.filter((item) => item !== toggle),
    );
  }

  let status = "";
  switch (phase) {
    case "loading":
      status = t("detect.loading");
      break;
    case "recognizing":
      status = t("detect.recognizing");
      break;
    case "cancelled":
      status = t("detect.cancelled");
      break;
    case "done":
      if (foundCount === 0) status = t("detect.none");
      else if (resultCount === 0) status = t("detect.covered");
      else {
        status =
          proposals.length > 0
            ? t("detect.found", { count: proposals.length })
            : t("detect.reviewed");
      }
      break;
  }

  async function run() {
    stop();
    const controller = new AbortController();
    current.current = controller;
    setPhase("loading");
    setProgress(0);
    try {
      const { findSecrets } = await import("../browser/find-secrets");
      const found = await findSecrets(bitmap, {
        enabled: [...enabled],
        terms: terms.map(({ mode, value }) => ({ mode, value })),
        signal: controller.signal,
        ocrBase,
        onProgress: (update) => {
          if (current.current !== controller) return;
          setPhase(update.phase);
          setProgress(update.progress);
        },
      });
      if (current.current !== controller) return;
      const proposed = onFound(found, bitmap);
      setFoundCount(found.length);
      setResultCount(proposed);
      setPhase("done");
    } catch {
      if (current.current !== controller) return;
      setPhase("failed");
    } finally {
      if (current.current === controller) current.current = null;
    }
  }

  function cancel() {
    stop();
    setPhase("cancelled");
  }

  return (
    <fieldset className="group">
      <legend>{t("detect.title")}</legend>
      <p className="hint">{t("detect.hint")}</p>
      <fieldset className="kinds">
        <legend>{t("detect.kindsTitle")}</legend>
        {TOGGLES.map((toggle) => (
          <label key={toggle}>
            <input
              type="checkbox"
              value={toggle}
              checked={enabled.includes(toggle)}
              disabled={running}
              onChange={(event) => toggleKind(toggle, event.target.checked)}
            />
            <span>{t(KIND_LABELS[toggle])}</span>
          </label>
        ))}
        <p className="hint">{t("detect.kindsHint")}</p>
      </fieldset>
      <fieldset className="terms">
        <legend>{t("detect.terms.title")}</legend>
        <p className="hint">{t("detect.terms.hint")}</p>
        <div className="field">
          <label htmlFor={`${id}term-input`}>{t("detect.terms.input")}</label>
          <input
            id={`${id}term-input`}
            ref={termInput}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={draft}
            aria-invalid={draftError !== null}
            aria-describedby={draftError ? `${id}term-error` : undefined}
            onChange={(event) => setDraft(event.target.value)}
            onInput={() => setDraftError(null)}
            onKeyDown={onEnter}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}term-mode`}>{t("detect.terms.mode")}</label>
          <select
            id={`${id}term-mode`}
            value={draftMode}
            onChange={(event) => {
              setDraftMode(event.target.value as TermMode);
              setDraftError(null);
            }}
          >
            <option value="text">{t("detect.terms.modes.text")}</option>
            <option value="regex">{t("detect.terms.modes.regex")}</option>
          </select>
        </div>
        {draftMode === "regex" && (
          <p className="hint">{t("detect.terms.patternHint")}</p>
        )}
        {draftError && (
          <p id={`${id}term-error`} className="error" role="alert">
            {t(draftError, {
              max:
                draftError === "detect.terms.errors.limit"
                  ? MAX_TERMS
                  : MAX_TERM_LENGTH,
            })}
          </p>
        )}
        <button
          type="button"
          disabled={running || draft.trim() === ""}
          onClick={() => void addTerm()}
        >
          {t("detect.terms.add")}
        </button>
        <p className="visually-hidden" role="status">
          {termAnnouncement && t(...termAnnouncement)}
        </p>
        {terms.length > 0 && (
          <ul
            ref={termList}
            className="terms-list"
            aria-label={t("detect.terms.title")}
          >
            {terms.map((term, index) => (
              <li
                key={`${term.mode}:${term.value}`}
                onKeyDown={(event) => {
                  if (event.key !== "Delete" && event.key !== "Backspace") {
                    return;
                  }
                  event.stopPropagation();
                  event.preventDefault();
                  removeTerm(index);
                }}
              >
                <span className="term-mode">
                  {t(`detect.terms.modes.${term.mode}`)}
                </span>
                <code>{term.value}</code>
                <button
                  type="button"
                  disabled={running}
                  aria-label={t("detect.terms.removeTerm", {
                    kind: t(`detect.terms.modes.${term.mode}`),
                    term: term.value,
                  })}
                  onClick={() => removeTerm(index)}
                >
                  {t("detect.terms.remove")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      <div className="row">
        <button
          ref={findButton}
          type="button"
          className="primary grow"
          disabled={running || nothingToLookFor}
          onClick={() => void run()}
        >
          {t("detect.find")}
        </button>
        {running && (
          <button ref={cancelButton} type="button" onClick={cancel}>
            {t("detect.cancel")}
          </button>
        )}
      </div>
      {nothingToLookFor && (
        <p className="notice" role="status">
          {t("detect.noKind")}
        </p>
      )}
      {running && (
        <progress
          aria-label={status}
          max={100}
          value={Math.round(progress * 100)}
        />
      )}
      <p className="notice" role="status" data-testid="detect-status">
        {status}
      </p>
      {phase === "failed" && (
        <p className="error" role="alert">
          {t("detect.error")}
        </p>
      )}
      <ReviewList
        proposals={proposals}
        onAccept={onAccept}
        onDismiss={onDismiss}
        onAcceptAll={onAcceptAll}
        onDismissAll={onDismissAll}
        onHighlight={onHighlight}
        onEmptied={() => findButton.current?.focus()}
      />
    </fieldset>
  );
}
