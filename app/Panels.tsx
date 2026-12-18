"use client";
import { useState, useEffect, useRef, type ReactNode, type FormEvent } from "react";
import {
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  Check,
  Download,
  Heart,
  Images,
  LoaderCircle,
  MapPin,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  formatDate,
  getShots,
  isoToday,
  imageUrl,
  MAX_PICTURES,
  MAX_SINGLE,
  MAX_UPLOAD,
  type Book,
  type Kind,
  type Entry,
  type Shot,
} from "@/lib/story";
import type { Actions } from "./BookApp";
import { MusicSettings } from "./Music";
import { backup, save, importLinks, type Result } from "./storage";

type Finish = { close: () => void; done: (result: Result) => void };
function Modal({
  children,
  close,
  title,
  style = "",
  busy = false,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
  style?: string;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const popup = ref.current!;
    popup.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      popup.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      className={style}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <div className="modalBody">
        <button
          type="button"
          aria-label="Đóng"
          className="round exit"
          onClick={close}
          disabled={busy}
        >
          <X size={21} />
        </button>
        {title && style !== "viewer" && <h2>{title}</h2>}
        {children}
      </div>
    </dialog>
  );
}
function useJob() {
  const [busy, set] = useState(""),
    [error, fail] = useState("");
  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return;
    set(label);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Không thể lưu thay đổi.");
    } finally {
      set("");
    }
  }
  return {
    busy,
    fail,
    run,
    set,
    message: error ? (
      <p className="error" role="alert">
        {error}
      </p>
    ) : null,
  };
}
function Submit({ busy, text }: { busy: string; text: string }) {
  return (
    <button className="primary" type="submit" disabled={!!busy}>
      {busy ? <LoaderCircle className="spin" size={18} /> : <Check size={18} />}
      {busy || text}
    </button>
  );
}
export function SettingsPanel({
  book,
  close,
  done,
  ready,
}: Finish & { book: Book; ready: boolean }) {
  const { busy, run, message, set } = useJob();
  const [start, change] = useState(book.start);
  useEffect(() => change(book.start), [book.start]);
  return (
    <Modal title="Cài đặt sổ kỷ niệm" close={close} busy={!!busy} style="settings">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run("Đang lưu…", async () => done(await save({ action: "start", start })));
        }}
      >
        <fieldset disabled={!!busy || !ready}>
          <label>
            Ngày bắt đầu bên nhau
            <input
              type="date"
              min="1900-01-01"
              max={isoToday()}
              value={start}
              required
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <p className="help">Bộ đếm tính từ 0 giờ của ngày đã chọn, theo giờ Việt Nam.</p>
          <div className="formActions">
            <Submit busy={busy === "Đang lưu…" ? busy : ""} text="Lưu ngày" />
          </div>
        </fieldset>
      </form>
      <MusicSettings ready={ready} run={run} busy={busy} />
      <section className="backup">
        <h3>Bản sao kỷ niệm</h3>
        <p className="help">
          Tải nhạc nền, thư, dấu mốc, chuyến đi và ảnh gốc theo từng thư mục. Bạn có thể cất tệp ZIP
          này trên Google Drive.
        </p>
        <button
          type="button"
          className="secondary"
          disabled={!!busy || !ready}
          onClick={() => run("Đang tạo bản sao…", () => backup(book, set))}
        >
          <Download size={18} />
          {busy.startsWith("Đang tạo") || busy.startsWith("Đang tải") ? busy : "Tải bản sao (.zip)"}
        </button>
      </section>
      <button
        type="button"
        disabled={!!busy}
        className="lockAgain"
        onClick={() =>
          run("Đang khóa…", async () => {
            const r = await fetch("/api/session", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Story": "edit" },
              body: JSON.stringify({ action: "logout" }),
            });
            if (!r.ok) throw new Error("Chưa khóa được sổ.");
            window.location.replace("/");
          })
        }
      >
        Khóa sổ trên thiết bị này
      </button>
      {message}
    </Modal>
  );
}
function Thumbnail({ file }: { file: File }) {
  const [url, change] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    change(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url ? <img src={url} alt={file.name} /> : null;
}

export function Compose({
  book,
  kind,
  province,
  entry,
  close,
  done,
}: Finish & { book: Book; kind: Kind; province: string; entry?: Entry }) {
  const { busy, run, message, fail } = useJob();
  const title = {
    letters: "Viết thư",
    vietnam: "Thêm chuyến đi",
    timeline: "Thêm dấu mốc",
    gallery: "Thêm ảnh",
  }[kind];
  const action = entry ? "Chỉnh sửa" : title;
  const letter = kind === "letters",
    trip = kind === "vietnam",
    album = kind === "gallery";
  const [picked, setPicked] = useState<Shot[]>([]),
    [files, setFiles] = useState<File[]>([]);
  const [kept, keep] = useState(entry ? getShots([entry]) : []);
  const [showLibrary, toggle] = useState(false);
  const library = getShots(book.entries.filter((e) => e.id !== entry?.id));
  const count = files.length + picked.length + kept.length;
  const [dirty, mark] = useState(false);
  const askClose = () => {
    if (!dirty || window.confirm("Bỏ những thay đổi chưa lưu?")) close();
  };
  const [links, changeLinks] = useState("");
  function addFiles(list: FileList | File[] | null) {
    if (!list?.length) return;
    const fresh = [...files, ...Array.from(list)];
    if (count + list.length > MAX_PICTURES) return fail("Mỗi kỷ niệm lưu tối đa 10 ảnh.");
    if (fresh.some((f) => !/^image\/(png|jpe?g|webp|gif|avif)$/i.test(f.type)))
      return fail("Hãy chọn ảnh JPG, PNG, WebP, GIF hoặc AVIF.");
    if (
      fresh.some((f) => f.size > MAX_SINGLE) ||
      fresh.reduce((n, f) => n + f.size, 0) > MAX_UPLOAD
    )
      return fail("Mỗi ảnh tối đa 12 MB, tổng ảnh mới tối đa 24 MB.");
    setFiles(fresh);
    fail("");
    mark(true);
    return true;
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (album && links.trim())
      return fail("Nhấn Nạp liên kết hoặc xóa liên kết chưa nạp trước khi lưu.");
    if (album && !count) return fail("Chọn ít nhất một bức ảnh để lưu.");
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    const date = String(fields.date);
    const subject =
      String(fields.title || "").trim() ||
      (trip ? province : album ? "Album " + formatDate(date) : "");
    if (!subject || (letter && !String(fields.body).trim()))
      return fail("Hãy điền đầy đủ tiêu đề và nội dung.");
    const input = {
      action: "save",
      kind,
      province,
      id: entry?.id,
      updated: entry?.updated,
      title: subject,
      date,
      author: fields.author || "",
      body: fields.body || "",
      copies: picked.map((s) => ({ entry: s.entry.id, id: s.pic.id })),
      keep: kept.map((s) => s.pic.id),
    };
    void run("Đang lưu…", async () => done(await save(input, files)));
  }
  return (
    <Modal title={action} close={askClose} busy={!!busy} style={letter ? "writer" : "composer"}>
      {trip && (
        <p className="meta place">
          <MapPin size={17} />
          {province}
        </p>
      )}
      <form onSubmit={submit} onChange={() => mark(true)}>
        <fieldset disabled={!!busy}>
          <div className="inputRow">
            <label>
              {letter
                ? "Tiêu đề thư"
                : trip
                  ? "Địa điểm cụ thể"
                  : album
                    ? "Tên album"
                    : "Tên dấu mốc"}
              <input
                name="title"
                required={!album && !trip}
                maxLength={150}
                defaultValue={entry?.title}
                placeholder={
                  letter
                    ? "Gửi người thương…"
                    : trip
                      ? "Tên nơi mình ghé thăm"
                      : album
                        ? "Đặt tên nếu muốn"
                        : "Buổi hẹn đầu tiên…"
                }
              />
            </label>
            <label>
              {letter ? "Ngày viết" : trip ? "Ngày đến" : "Ngày kỷ niệm"}
              <input
                type="date"
                name="date"
                min="1900-01-01"
                max={isoToday()}
                defaultValue={entry?.date || isoToday()}
                required
              />
            </label>
          </div>
          <label>
            {letter ? "Nội dung thư" : album ? "Chú thích" : "Câu chuyện"}
            <textarea
              name="body"
              rows={letter ? 8 : 3}
              maxLength={40000}
              defaultValue={entry?.body}
              required={letter}
              placeholder={
                letter ? "Hôm nay, mình muốn nói với bạn rằng…" : "Điều mình nhớ nhất hôm ấy…"
              }
            />
          </label>
          {letter ? (
            <label>
              Người viết
              <input
                name="author"
                maxLength={80}
                placeholder="Ký tên nếu muốn"
                defaultValue={entry?.author}
              />
            </label>
          ) : (
            <>
              <div className="uploads">
                <label
                  className="picker"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    addFiles(e.dataTransfer.files);
                  }}
                >
                  <Upload size={19} />
                  Chọn ảnh từ máy
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/gif,image/webp,image/avif"
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                {!!library.length && (
                  <button type="button" className="secondary" onClick={() => toggle(!showLibrary)}>
                    <Images size={18} />
                    {showLibrary ? "Đóng thư viện" : "Từ thư viện"}
                  </button>
                )}
              </div>
              {album && (
                <details className="linkImport">
                  <summary>Nhập ảnh từ liên kết</summary>
                  <p className="help">
                    Dán mỗi đường dẫn ảnh HTTPS một dòng hoặc dán danh sách INITIAL_GALLERY dạng
                    JSON. Nếu nguồn chặn tải trực tiếp, hãy lưu ảnh về máy rồi chọn tệp.
                  </p>
                  <textarea
                    rows={3}
                    aria-label="Liên kết ảnh"
                    value={links}
                    onChange={(e) => changeLinks(e.target.value)}
                    placeholder="https://…/anh-ky-niem.jpg"
                  />
                  <button
                    type="button"
                    className="secondary"
                    disabled={!links.trim() || !!busy}
                    onClick={() =>
                      run("Đang nạp ảnh…", async () => {
                        const loaded = await importLinks(
                          links,
                          MAX_PICTURES - count,
                          MAX_UPLOAD - files.reduce((n, f) => n + f.size, 0),
                        );
                        if (addFiles(loaded)) changeLinks("");
                      })
                    }
                  >
                    Nạp liên kết
                  </button>
                </details>
              )}
              <p className="help">Đã chọn {count}/10 ảnh · Tối đa 12 MB/ảnh và 24 MB/lượt.</p>
              {showLibrary && (
                <div className="pickerGrid">
                  {library.map((s) => {
                    const chosen = picked.some((p) => p.pic.id === s.pic.id);
                    return (
                      <button
                        type="button"
                        key={s.pic.id}
                        aria-pressed={chosen}
                        onClick={() => {
                          if (!chosen && count >= MAX_PICTURES)
                            return fail("Mỗi kỷ niệm lưu tối đa 10 ảnh.");
                          setPicked(
                            chosen ? picked.filter((p) => p.pic.id !== s.pic.id) : [...picked, s],
                          );
                          mark(true);
                          fail("");
                        }}
                      >
                        <img src={imageUrl(s, true)} alt={s.entry.title} loading="lazy" />
                        {chosen && <Check size={22} />}
                      </button>
                    );
                  })}
                </div>
              )}
              {!!count && (
                <div className="previews">
                  {[...kept, ...picked].map((s) => (
                    <button
                      type="button"
                      key={s.pic.id}
                      title="Bỏ ảnh"
                      onClick={() => {
                        keep(kept.filter((p) => p.pic.id !== s.pic.id));
                        setPicked(picked.filter((p) => p.pic.id !== s.pic.id));
                        mark(true);
                        fail("");
                      }}
                    >
                      <img src={imageUrl(s, true)} alt={s.pic.name} />
                      <X size={17} />
                    </button>
                  ))}
                  {files.map((f, i) => (
                    <button
                      type="button"
                      key={i}
                      title="Bỏ ảnh"
                      onClick={() => {
                        setFiles(files.filter((_, k) => k !== i));
                        mark(true);
                        fail("");
                      }}
                    >
                      <Thumbnail file={f} />
                      <X size={17} />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {message}
          <div className="formActions">
            <button className="cancel" type="button" onClick={askClose}>
              Hủy
            </button>
            <Submit
              busy={busy}
              text={
                entry
                  ? "Lưu thay đổi"
                  : letter
                    ? "Lưu thư"
                    : album
                      ? "Lưu ảnh"
                      : trip
                        ? "Lưu chuyến đi"
                        : "Lưu dấu mốc"
              }
            />
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

function Controls({ entry, actions }: { entry: Entry; actions: Actions }) {
  return (
    <div className="controls">
      <button type="button" onClick={() => actions.edit(entry)}>
        <Pencil size={16} />
        Sửa
      </button>
      <button type="button" onClick={() => actions.remove(entry)}>
        <Trash2 size={16} />
        Xóa
      </button>
    </div>
  );
}
export function Details({
  entry: e,
  actions,
  close,
}: {
  entry: Entry;
  actions: Actions;
  close: () => void;
}) {
  const pics = getShots([e]);
  return (
    <Modal title={e.title} close={close} style="reading">
      <div className="meta">
        <CalendarHeart size={17} />
        {formatDate(e.date)}
        {e.province && " · " + e.province}
      </div>
      <p className="letterBody">{e.body}</p>
      {e.kind === "letters" && (
        <div className="signature">
          {e.author}
          <Heart size={20} fill="currentColor" />
        </div>
      )}
      {!!pics.length && (
        <div className="previews">
          {pics.map((s, i) => (
            <button key={s.pic.id} onClick={() => actions.view(pics, i)}>
              <img src={imageUrl(s, true)} alt={s.pic.name} />
            </button>
          ))}
        </div>
      )}
      <Controls entry={e} actions={actions} />
    </Modal>
  );
}
export function DeletePanel({ entry, close, done }: Finish & { entry: Entry }) {
  const { busy, message, run } = useJob();
  return (
    <Modal
      title={
        entry.kind === "gallery"
          ? "Xóa album?"
          : entry.kind === "letters"
            ? "Xóa lá thư?"
            : "Xóa kỷ niệm?"
      }
      busy={!!busy}
      close={close}
    >
      <p>
        “{entry.title}”
        {entry.photos.length > 0 ? " và " + entry.photos.length + " ảnh đính kèm" : ""} sẽ bị xóa
        khỏi sổ chung. Thao tác này không thể hoàn tác.
      </p>
      {message}
      <div className="formActions">
        <button className="cancel" disabled={!!busy} onClick={close}>
          Hủy
        </button>
        <button
          className="primary"
          disabled={!!busy}
          onClick={() =>
            run("Đang xóa…", async () =>
              done(await save({ action: "delete", id: entry.id, updated: entry.updated })),
            )
          }
        >
          <Trash2 size={17} />
          {busy || "Xác nhận xóa"}
        </button>
      </div>
    </Modal>
  );
}
export function Lightbox({
  shots,
  at,
  close,
  actions,
}: {
  shots: Shot[];
  at: number;
  close: () => void;
  actions: Actions;
}) {
  const [index, choose] = useState(at),
    start = useRef(0);
  const end = shots.length;
  const shift = (i: number) => choose((k) => (k + i + end) % end);
  const s = shots[index];
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") shift(-1);
      if (e.key === "ArrowRight") shift(1);
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [end]);
  return (
    <Modal title="Xem ảnh" style="viewer" close={close}>
      <div
        className="largeImage"
        onTouchStart={(e) => (start.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = start.current - e.changedTouches[0].clientX;
          if (Math.abs(dx) > 60) shift(Math.sign(dx));
        }}
      >
        <img src={imageUrl(s)} alt={s.entry.title} />
        {end > 1 && (
          <>
            <button className="prev round" onClick={() => shift(-1)} aria-label="Ảnh trước">
              <ChevronLeft />
            </button>
            <button className="next round" onClick={() => shift(1)} aria-label="Ảnh sau">
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      <div className="caption">
        <div>
          <button onClick={() => actions.open(s.entry)} className="captionLink">
            {s.entry.title}
          </button>
          <p>
            {formatDate(s.entry.date)}
            {s.entry.province ? " · " + s.entry.province : ""} · {index + 1}/{end}
          </p>
        </div>
        <div className="controls">
          <a href={imageUrl(s)} download={s.pic.name} aria-label="Tải ảnh gốc" title="Tải ảnh gốc">
            <Download size={19} />
          </a>
          <button onClick={() => actions.edit(s.entry)}>
            <Pencil size={16} />
            {s.entry.kind === "gallery" ? "Sửa album" : "Sửa"}
          </button>
          <button onClick={() => actions.remove(s.entry)}>
            <Trash2 size={16} />
            {s.entry.kind === "gallery" ? "Xóa album" : "Xóa mục"}
          </button>
        </div>
      </div>
      {s.entry.body && <p className="captionNote">{s.entry.body}</p>}
    </Modal>
  );
}
