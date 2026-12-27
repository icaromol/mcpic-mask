import {
  type Ref,
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { ImageLoadError, type LoadedImage } from "../input/load-image";
import {
  loadFromUrl,
  URL_MAX_MB,
  type UrlErrorCode,
  UrlLoadError,
} from "../input/load-url";
import { HostText, useTranslation } from "./i18n";

export interface UrlFormHandle {
  supersede: () => void;
}

export interface UrlFormProps {
  ref?: Ref<UrlFormHandle>;
  onStart: () => void;
  onLoad: (image: LoadedImage) => void;
}

interface UrlError {
  key: Exclude<UrlErrorCode, "cancelled"> | "notImage";
  status?: number;
}

export function UrlForm({ ref, onStart, onLoad }: UrlFormProps) {
  const { t } = useTranslation();
  const { linkErrorMessage } = useContext(HostText);
  const id = useId();
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<UrlError | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);
  const refocus = useRef(false);

  // Aborts the pending load and frees the form at once; a decode already running finishes
  // on its own and loadFromUrl drops its result.
  const stop = useCallback(() => {
    request.current?.abort();
    request.current = null;
    // The Cancel button is about to leave; keep the keyboard user's place.
    refocus.current = document.activeElement === cancelButton.current;
    setLoading(false);
  }, []);

  useEffect(() => {
    if (loading || !refocus.current) return;
    refocus.current = false;
    field.current?.focus();
  }, [loading]);

  useEffect(() => () => request.current?.abort(), []);

  // A file, drop or paste load took over: stop a pending address load and clear its message.
  useImperativeHandle(
    ref,
    () => ({
      supersede() {
        stop();
        setError(null);
      },
    }),
    [stop],
  );

  async function submit() {
    if (loading || !address.trim()) return;
    onStart();
    setError(null);
    const current = new AbortController();
    request.current = current;
    setLoading(true);
    try {
      const image = await loadFromUrl(address, current.signal);
      if (!image) return;
      setAddress("");
      onLoad(image);
    } catch (cause) {
      if (current.signal.aborted) return;
      if (cause instanceof ImageLoadError) {
        setError({ key: "notImage" });
      } else if (cause instanceof UrlLoadError) {
        const code = cause.code;
        if (code !== "cancelled") setError({ key: code, status: cause.status });
      } else {
        throw cause;
      }
    } finally {
      if (request.current === current) stop();
    }
  }

  return (
    <form
      className="url"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label htmlFor={id}>{t("input.url.label")}</label>
      <div className="row">
        <input
          id={id}
          ref={field}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={t("input.url.placeholder")}
          aria-describedby={`${id}-note`}
        />
        <button type="submit" disabled={loading || !address.trim()}>
          {t("input.url.load")}
        </button>
        {loading && (
          <button type="button" ref={cancelButton} onClick={stop}>
            {t("input.url.cancel")}
          </button>
        )}
      </div>
      <p id={`${id}-note`} className="hint">
        {t("input.url.note")}
      </p>
      {loading && (
        <p className="hint" role="status">
          {t("input.url.loading")}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {(error.key === "network" && linkErrorMessage) ||
            t(`input.url.errors.${error.key}`, {
              status: error.status ?? 0,
              max: URL_MAX_MB,
            })}
        </p>
      )}
    </form>
  );
}
