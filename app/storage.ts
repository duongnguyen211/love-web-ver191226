import {
  CHUNK,
  type Book,
  type Entry,
  getShots,
  imageUrl,
  isoToday,
  slug,
  formatDate,
} from "@/lib/story";
import { trackUrl, type Track } from "@/lib/music";
const error = "Chưa đọc được sổ kỷ niệm. Kiểm tra kết nối hoặc đăng nhập lại.";
export async function read<T>(response: Response): Promise<T> {
  if (response.status === 401) {
    window.location.replace("/");
    throw new Error("Phiên mở sổ đã kết thúc.");
  }
  const d = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!d || !response.ok)
    throw new Error(
      d?.error || (response.status === 413 ? "Tệp quá lớn. Hãy chọn ít ảnh hơn." : error),
    );
  return d;
}
export async function fetchBook(): Promise<Book> {
  return read<Book>(
    await fetch("/api/story", { cache: "no-store" }).catch(() => {
      throw new Error(error);
    }),
  );
}
export type Result = { start?: string; entry?: Entry; removed?: string };
export async function save(input: unknown, files: File[] = []): Promise<Result> {
  const photos = [];
  for (const file of files) {
    const parts = [];
    for (let offset = 0; offset < file.size; offset += CHUNK) {
      const part = await read<{ id: string }>(
        await fetch("/api/part", {
          method: "POST",
          headers: { "X-Story": "edit" },
          body: file.slice(offset, offset + CHUNK),
        }),
      );
      parts.push(part.id);
    }
    photos.push({ parts, name: file.name.slice(0, 160), size: file.size });
  }
  const res = await fetch("/api/story", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Story": "edit" },
    body: JSON.stringify({ ...(input as object), files: photos }),
  });
  return read<Result>(res);
}

// Write a portable folder tree. Keep file bytes compressed as-is and stream one photo at a time into the archive.
export async function backup(book: Book, notify: (msg: string) => void) {
  const { Zip, ZipPassThrough, strToU8 } = await import("fflate");
  const pieces: Blob[] = [];
  const zip = new Zip((err, bytes) => {
    if (err) throw err;
    pieces.push(new Blob([bytes as BlobPart]));
  });
  const text = (path: string, words: string) => {
    const part = new ZipPassThrough(path);
    zip.add(part);
    part.push(strToU8(words), true);
  };
  text("Our-Love-Story.json", JSON.stringify(book, null, 2));
  text("Ngay-ben-nhau.txt", "Ngày bắt đầu của chúng mình · " + formatDate(book.start));
  const dir = (e: Entry) =>
    [
      e.kind,
      e.province ? slug(e.province) : "",
      e.date + "-" + slug(e.title).slice(0, 36) + "-" + e.id.slice(0, 8),
    ]
      .filter(Boolean)
      .join("/") + "/";
  for (const e of book.entries)
    text(
      dir(e) + "ky-niem.txt",
      [e.title, formatDate(e.date), e.province, e.author, "", e.body].join("\n"),
    );
  const pics = getShots(book.entries);
  for (const [i, s] of pics.entries()) {
    notify("Đang tải ảnh " + (i + 1) + "/" + pics.length);
    const res = await fetch(imageUrl(s));
    if (!res.ok || !res.body || !res.headers.get("content-type")?.startsWith("image/"))
      throw new Error("Không tải được " + s.pic.name + ". Thử lại sau nhé.");
    const part = new ZipPassThrough(dir(s.entry) + s.pic.id + "/original." + s.pic.type);
    zip.add(part);
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      part.push(value, false);
    }
    part.push(new Uint8Array(), true);
  }
  const { track } = await read<{ track: Track | null }>(
    await fetch("/api/music", { cache: "no-store" }),
  );
  if (track) {
    notify("Đang tải nhạc…");
    const r = await fetch(trackUrl(track));
    if (!r.ok || !r.headers.get("content-type")?.startsWith("audio/"))
      throw new Error("Chưa tải được bài nhạc để sao lưu.");
    const part = new ZipPassThrough("music/song." + track.ext);
    zip.add(part);
    part.push(new Uint8Array(await r.arrayBuffer()), true);
    text("music/ten-bai-hat.txt", track.name);
  }
  zip.end();
  const url = URL.createObjectURL(new Blob(pieces, { type: "application/zip" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "Our-Love-Story-" + isoToday() + ".zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Retrieve only URLs the member selects. Never make a server-side fetch on their behalf.
export async function importLinks(raw: string, limit: number, remaining: number) {
  let urls: string[];
  try {
    urls = raw.trim().startsWith("[")
      ? JSON.parse(raw.trim())
      : raw
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
    if (
      !Array.isArray(urls) ||
      !urls.length ||
      urls.some((s) => typeof s !== "string" || new URL(s).protocol !== "https:")
    )
      throw Error();
  } catch {
    throw new Error("Kiểm tra danh sách liên kết ảnh HTTPS.");
  }
  if (urls.length > limit) throw new Error("Mỗi kỷ niệm lưu tối đa 10 ảnh.");
  const files: File[] = [];
  const exts: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/gif": "gif",
    "image/png": "png",
    "image/avif": "avif",
    "image/webp": "webp",
  };
  for (const [i, url] of urls.entries()) {
    const response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      mode: "cors",
      signal: AbortSignal.timeout(20000),
    }).catch(() => null);
    const type = response?.headers.get("content-type")?.split(";")[0] || "";
    if (!response?.ok || !exts[type] || !response.body)
      throw new Error(
        "Không tải được ảnh thứ " + (i + 1) + ". Hãy thử lưu ảnh về máy rồi chọn tệp.",
      );
    const reader = response.body.getReader(),
      parts: BlobPart[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > Math.min(12 * 1024 * 1024, remaining)) {
        await reader.cancel();
        throw new Error("Tổng ảnh mới tối đa 24 MB và mỗi ảnh tối đa 12 MB.");
      }
      parts.push(value as BlobPart);
    }
    remaining -= size;
    files.push(new File(parts, "thu-vien-" + (i + 1) + "." + exts[type], { type }));
  }
  return files;
}
