import {
  type ChangeEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  firstFile,
  firstImageFile,
  ImageLoadError,
  type LoadedImage,
  loadImage,
} from "../input/load-image";
import { useTranslation } from "./i18n";
import type { UrlFormHandle, UrlFormProps } from "./url-form";

interface ImageInputProps {
  compact?: boolean;
  onLoad: (image: LoadedImage) => void;
  onDragging?: (value: boolean) => void;
}

// True when the editor around `node` is the one an event is for: the one it happened in, or the
// only one on the page when it happened on the blank page.
export function isForEditor(node: Element | null, event: Event): boolean {
  const editor = node?.closest(".mask-editor");
  if (!editor) return false;
  const path = event.composedPath();
  if (path.includes(editor)) return true;
  const [target] = path;
  const editors = document.querySelectorAll(".mask-editor");
  return (
    (target === window ||
      target === document.body ||
      target === document.documentElement) &&
    editors.length === 1 &&
    editors[0] === editor
  );
}

type TooLarge = { width: number; height: number; max: number };

type LazyForm = (props: UrlFormProps) => ReactNode;

// The address field loads on demand so its code stays out of the first-load bundle.
function LazyUrlForm(props: UrlFormProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState<{ Form: LazyForm } | "failed" | null>(null);

  useEffect(() => {
    let current = true;
    import("./url-form").then(
      (module) => {
        if (current) setForm({ Form: module.UrlForm });
      },
      () => {
        if (current) setForm("failed");
      },
    );
    return () => {
      current = false;
    };
  }, []);

  if (form === "failed") {
    return (
      <p className="error" role="alert">
        {t("input.url.unavailable")}
      </p>
    );
  }
  return form && <form.Form {...props} />;
}

export function ImageInput({
  compact = false,
  onLoad,
  onDragging,
}: ImageInputProps) {
  const { t } = useTranslation();
  const root = useRef<HTMLElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const urlForm = useRef<UrlFormHandle>(null);
  const [failed, setFailed] = useState(false);
  const [warning, setWarning] = useState<TooLarge | null>(null);
  const [dragging, setDragging] = useState(false);
  const latest = useRef({ onLoad, onDragging });

  useLayoutEffect(() => {
    latest.current = { onLoad, onDragging };
  });

  const clearNotices = useCallback(() => {
    setFailed(false);
    setWarning(null);
  }, []);

  const show = useCallback((image: LoadedImage) => {
    setWarning(
      image.tooLarge
        ? {
            width: image.bitmap.width,
            height: image.bitmap.height,
            max: image.maxTextureSize,
          }
        : null,
    );
    latest.current.onLoad(image);
  }, []);

  const loadFile = useCallback(
    async (file: File) => {
      urlForm.current?.supersede();
      clearNotices();
      try {
        show(await loadImage(file, file.name));
      } catch (cause) {
        if (!(cause instanceof ImageLoadError)) throw cause;
        setFailed(true);
      }
    },
    [clearNotices, show],
  );

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const target = event.target;
    const file = target.files?.[0];
    target.value = "";
    if (file) void loadFile(file);
  }

  useEffect(() => {
    let depth = 0;

    function setDrag(value: boolean) {
      setDragging(value);
      latest.current.onDragging?.(value);
    }

    const mine = (event: Event) => isForEditor(root.current, event);

    function onPaste(event: ClipboardEvent) {
      if (!mine(event)) return;
      const file = firstImageFile(event.clipboardData);
      if (!file) return;
      event.preventDefault();
      void loadFile(file);
    }

    function onDragEnter(event: DragEvent) {
      if (!mine(event)) return;
      depth += 1;
      setDrag(true);
    }

    function onDragLeave(event: DragEvent) {
      if (!mine(event)) return;
      depth -= 1;
      if (depth <= 0) {
        depth = 0;
        setDrag(false);
      }
    }

    function onDragOver(event: DragEvent) {
      if (event.dataTransfer && mine(event)) event.preventDefault();
    }

    function onDrop(event: DragEvent) {
      if (!mine(event)) return;
      event.preventDefault();
      depth = 0;
      setDrag(false);
      const file = firstFile(event.dataTransfer);
      if (file) void loadFile(file);
    }

    window.addEventListener("paste", onPaste);
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [loadFile]);

  const openPicker = () => picker.current?.click();

  return (
    <section
      ref={root}
      className={`input${dragging ? " dragging" : ""}${compact ? " compact" : ""}`}
    >
      {compact ? (
        <button type="button" onClick={openPicker}>
          {t("input.chooseAnother")}
        </button>
      ) : (
        <button type="button" className="drop-zone" onClick={openPicker}>
          {t("input.dropZone")}
        </button>
      )}
      {!compact && <p className="hint">{t("input.pasteHint")}</p>}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        onChange={onChange}
      />
      <LazyUrlForm ref={urlForm} onStart={clearNotices} onLoad={show} />
      {failed && (
        <p className="error" role="alert">
          {t("input.error")}
        </p>
      )}
      {warning && (
        <p className="warning" role="status">
          {t("input.tooLarge", warning)}
        </p>
      )}
    </section>
  );
}
