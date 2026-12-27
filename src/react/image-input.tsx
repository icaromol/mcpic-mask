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

    function onPaste(event: ClipboardEvent) {
      const file = firstImageFile(event.clipboardData);
      if (!file) return;
      event.preventDefault();
      void loadFile(file);
    }

    function onDragEnter() {
      depth += 1;
      setDrag(true);
    }

    function onDragLeave() {
      depth -= 1;
      if (depth <= 0) {
        depth = 0;
        setDrag(false);
      }
    }

    function onDragOver(event: DragEvent) {
      if (event.dataTransfer) event.preventDefault();
    }

    function onDrop(event: DragEvent) {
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
