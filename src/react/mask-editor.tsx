import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { setOcrBase } from "../browser/ocr-base";
import type { LoadedImage } from "../input/load-image";
import { HostText, i18n, useTranslation } from "./i18n";
import { ImageInput } from "./image-input";
import "./mask-editor.css";

const loadEditor = () => import("./editor");

type EditorComponent = Awaited<ReturnType<typeof loadEditor>>["Editor"];

export interface MaskEditorProps {
  /** Rendered above everything else. Nothing by default. */
  header?: ReactNode;
  /** Renders the screen shown until an image is loaded; call `onLoad` with the image. */
  landing?: (onLoad: (image: LoadedImage) => void) => ReactNode;
  /** URL where the host serves the OCR runtime files. */
  ocrBase?: string;
  /** Language of this editor. Without it the page's language decides. */
  locale?: "en" | "pt-BR";
  /** Replaces the message shown when the browser can't fetch an image from a link. */
  linkErrorMessage?: string;
}

export function MaskEditor({
  locale,
  linkErrorMessage,
  ...props
}: MaskEditorProps): ReactElement {
  useEffect(() => {
    if (locale) void i18n.preload(locale);
  }, [locale]);

  return (
    <HostText value={{ locale, linkErrorMessage }}>
      <Frame {...props} />
    </HostText>
  );
}

function Frame({ header, landing, ocrBase }: MaskEditorProps): ReactElement {
  const { t, locale } = useTranslation();
  const { locale: pinned } = useContext(HostText);
  const [session, setSession] = useState<{
    Editor: EditorComponent;
    image: LoadedImage;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const waiting = useRef<LoadedImage | null>(null);
  const downloading = useRef(false);

  useEffect(() => {
    setOcrBase(ocrBase);
  }, [ocrBase]);

  // The landing stays up until the editor chunk is here. A file dropped meanwhile replaces the
  // waiting one, and a failed load leaves the landing usable so the file can be dropped again.
  const download = useCallback(async (loaded: LoadedImage) => {
    waiting.current?.bitmap.close();
    waiting.current = loaded;
    if (downloading.current) return;
    downloading.current = true;
    setLoading(true);
    setFailed(false);
    let editor: Awaited<ReturnType<typeof loadEditor>>;
    try {
      editor = await loadEditor();
    } catch {
      setFailed(true);
      waiting.current?.bitmap.close();
      waiting.current = null;
      return;
    } finally {
      downloading.current = false;
      setLoading(false);
    }
    const image = waiting.current;
    waiting.current = null;
    if (image) setSession({ Editor: editor.Editor, image });
  }, []);

  const onLoad = useCallback(
    (loaded: LoadedImage) => {
      void download(loaded);
    },
    [download],
  );

  let notice = null;
  if (loading) {
    notice = (
      <p className="chunk-notice" role="status">
        {t("app.loading")}
      </p>
    );
  } else if (failed) {
    notice = (
      <p className="chunk-notice" role="alert">
        {t("app.loadError")}
      </p>
    );
  }

  return (
    <div className="mask-editor" lang={pinned && locale}>
      {header}
      {session ? (
        <session.Editor initial={session.image} />
      ) : (
        (landing?.(onLoad) ?? <ImageInput onLoad={onLoad} />)
      )}
      {notice}
    </div>
  );
}
