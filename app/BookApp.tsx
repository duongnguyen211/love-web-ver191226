"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { Heart, RefreshCw } from "lucide-react";
import Cover, { Header, tabs, type Tab } from "./Cover";
import { emptyBook, type Book, type Entry, type Kind, type Shot } from "@/lib/story";
import { Gallery, Letters, Timeline, Travel } from "./Pages";
import { Compose, Details, Lightbox, SettingsPanel, DeletePanel } from "./Panels";
import { MusicProvider } from "./Music";
import { fetchBook } from "./storage";

export type Actions = {
  add: (kind: Kind, province?: string) => void;
  edit: (entry: Entry) => void;
  open: (entry: Entry) => void;
  view: (shots: Shot[], at: number) => void;
  remove: (entry: Entry) => void;
};
export type ViewProps = { book: Book; actions: Actions };
type Dialog =
  | { mode: "settings" }
  | { mode: "compose"; kind: Kind; province: string; entry?: Entry }
  | { mode: "detail" | "delete"; entry: Entry }
  | { mode: "photos"; shots: Shot[]; at: number };

export default function App() {
  const [book, setBook] = useState<Book>(emptyBook),
    [tab, setTab] = useState<Tab>("home");
  const [dialog, setDialog] = useState<Dialog | null>(null),
    [toast, tell] = useState("");
  const [failed, setFailed] = useState(""),
    [ready, setReady] = useState(false);
  const rev = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++rev.current;
    try {
      const fresh = await fetchBook();
      if (seq === rev.current) {
        setBook(fresh);
        setFailed("");
        setReady(true);
      }
    } catch (err) {
      if (seq === rev.current) setFailed((err as Error).message);
    }
  }, []);
  useEffect(() => {
    const sync = () => {
      setTab(tabs.find((t) => t.id === location.hash.slice(1))?.id ?? "home");
      setDialog(null);
      window.scrollTo(0, 0);
    };
    sync();
    void refresh();
    const check = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener("hashchange", sync);
    window.addEventListener("focus", check);
    const timer = setInterval(check, 180000);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("focus", check);
      clearInterval(timer);
    };
  }, [refresh]);
  useEffect(() => {
    if (!toast) return;
    const time = setTimeout(() => tell(""), 2800);
    return () => clearTimeout(time);
  }, [toast]);
  const actions: Actions = {
    add: (kind, province = "") => setDialog({ mode: "compose", kind, province }),
    edit: (entry) =>
      setDialog({ mode: "compose", kind: entry.kind, province: entry.province, entry }),
    open: (entry) => setDialog({ mode: "detail", entry }),
    view: (shots, at) => setDialog({ mode: "photos", shots, at }),
    remove: (entry) => setDialog({ mode: "delete", entry }),
  };
  const settings = () => setDialog({ mode: "settings" });
  const close = () => setDialog(null);
  function done(result: { entry?: Entry; start?: string; removed?: string }) {
    rev.current++;
    setBook((prev) => {
      const list = prev.entries.filter((e) => e.id !== (result.removed || result.entry?.id));
      if (result.entry) list.push(result.entry);
      list.sort((a, b) => b.date.localeCompare(a.date) || b.updated - a.updated);
      return { start: result.start || prev.start, entries: list };
    });
    close();
    tell(
      result.start
        ? "Đã cập nhật ngày bắt đầu"
        : result.removed
          ? "Đã xóa kỷ niệm"
          : result.entry?.kind === "letters"
            ? "Đã lưu thư"
            : "Đã lưu kỷ niệm",
    );
    void refresh();
  }
  const props = { book, actions };
  return (
    <MusicProvider>
      <Header tab={tab} settings={settings} />
      {failed && (
        <div className="alert" role="alert">
          {failed}
          <button onClick={refresh}>
            <RefreshCw size={16} />
            Thử lại
          </button>
        </div>
      )}
      {tab === "home" && ready ? (
        <Cover book={book} settings={settings} />
      ) : !ready ? (
        <main className="loading">{!failed && "Đang mở sổ…"}</main>
      ) : tab === "gallery" ? (
        <Gallery {...props} />
      ) : tab === "letters" ? (
        <Letters {...props} />
      ) : tab === "timeline" ? (
        <Timeline {...props} settings={settings} />
      ) : (
        <Travel {...props} />
      )}
      <footer>
        <Heart size={15} fill="currentColor" /> Our Love Story
      </footer>
      {dialog?.mode === "settings" && (
        <SettingsPanel book={book} close={close} done={done} ready={ready && !failed} />
      )}
      {dialog?.mode === "compose" && <Compose {...dialog} book={book} close={close} done={done} />}
      {dialog?.mode === "detail" && (
        <Details entry={dialog.entry} actions={actions} close={close} />
      )}
      {dialog?.mode === "photos" && <Lightbox {...dialog} actions={actions} close={close} />}
      {dialog?.mode === "delete" && <DeletePanel entry={dialog.entry} close={close} done={done} />}
      {toast && (
        <div role="status" className="toast">
          <Heart size={17} fill="currentColor" />
          {toast}
        </div>
      )}
    </MusicProvider>
  );
}
