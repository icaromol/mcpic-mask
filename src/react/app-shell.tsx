import { useCallback, useRef, useState } from "react";
import type { LoadedImage } from "../input/load-image";
import "./app-shell.css";
import { EditorHeader } from "./editor-header";
import { useTranslation } from "./i18n";
import { LandingPage } from "./landing/landing-page";

const loadEditor = () => import("./editor");

type EditorComponent = Awaited<ReturnType<typeof loadEditor>>["Editor"];

export function AppShell() {
  const { t } = useTranslation();
  const [session, setSession] = useState<{
    Editor: EditorComponent;
    image: LoadedImage;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const waiting = useRef<LoadedImage | null>(null);
  const downloading = useRef(false);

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
    <div className="page">
      <EditorHeader className="wrap" />
      {session ? (
        <session.Editor initial={session.image} />
      ) : (
        <LandingPage onLoad={onLoad} />
      )}
      {notice}
    </div>
  );
}
