import { get, put, del, copy, BlobPreconditionFailedError } from "@vercel/blob";
import { readFile, writeFile, rename, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { InputError } from "./auth";
import type { Book } from "./story";
const onDisk = process.env.LOVE_LOCAL === "1" && !process.env.VERCEL;
const root = path.join(process.cwd(), ".love-local");
const catalog = "book/memories.json";
const conflict = () =>
  new InputError(
    "Sổ vừa được cập nhật trên thiết bị khác. Mở lại kỷ niệm trước khi sửa tiếp.",
    409,
  );
function localFile(key: string) {
  if (!/^[a-zA-Z0-9._/-]+$/.test(key) || key.includes("..") || key.startsWith("/"))
    throw new InputError("Đường dẫn không hợp lệ.");
  return path.join(root, key);
}
async function localRead(key: string) {
  try {
    return await readFile(localFile(key));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}
const tag = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
export async function readBook(): Promise<{ book: Book; version: string | null }> {
  let version = null,
    raw: string | undefined;
  if (onDisk) {
    const b = await localRead(catalog);
    if (b) {
      version = tag(b);
      raw = b.toString();
    }
  } else {
    const result = await get(catalog, { access: "private", useCache: false });
    if (result?.statusCode === 200) {
      raw = await new Response(result.stream).text();
      version = result.blob.etag;
    }
  }
  if (raw === undefined) return { book: { start: "2025-08-19", entries: [] }, version: null };
  const book = JSON.parse(raw);
  if (!book.start || !Array.isArray(book.entries))
    throw new InputError("Không thể mở dữ liệu sổ.", 500);
  return { book, version };
}
export async function saveBook(book: Book, version: string | null) {
  const bytes = Buffer.from(JSON.stringify(book));
  if (onDisk) {
    const file = localFile(catalog);
    await mkdir(path.dirname(file), { recursive: true });
    try {
      await mkdir(file + ".lock");
    } catch {
      throw conflict();
    }
    try {
      const prev = await localRead(catalog);
      if ((prev ? tag(prev) : null) !== version) throw conflict();
      const tmp = file + "." + randomUUID();
      await writeFile(tmp, bytes);
      await rename(tmp, file);
    } finally {
      await rm(file + ".lock", { recursive: true, force: true });
    }
  } else {
    try {
      await put(catalog, bytes, {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
        allowOverwrite: true,
      });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError || /already exists/i.test(String(e)))
        throw conflict();
      throw e;
    }
  }
}
export async function putFile(key: string, buffer: Buffer, type: string, temporary = false) {
  if (onDisk) {
    const f = localFile(key);
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(f, buffer, { flag: "wx" });
  } else
    await put(key, buffer, {
      access: "private",
      contentType: type,
      addRandomSuffix: false,
      allowOverwrite: false,
      ...(temporary ? { ttlDays: 1 } : {}),
    });
}
export async function loadFile(key: string) {
  if (onDisk) {
    const data = await localRead(key);
    return data ? new Response(new Uint8Array(data)).body : null;
  }
  const o = await get(key, { access: "private", useCache: false });
  return o?.stream || null;
}
export async function copyFile(from: string, to: string) {
  if (onDisk) {
    const data = await localRead(from);
    if (!data) throw new InputError("Không tìm thấy ảnh.", 404);
    return putFile(to, data, "application/octet-stream");
  }
  await copy(from, to, { access: "private", addRandomSuffix: false, allowOverwrite: false });
}
export async function clearFiles(keys: string[]) {
  if (!keys.length) return;
  try {
    if (onDisk) await Promise.all(keys.map((k) => rm(localFile(k), { force: true })));
    else await del(keys);
  } catch {
    console.warn("Một số tệp cần được dọn sau.");
  }
}

// The song pointer lives separately so a change of music never rewrites memories.json.
const playlist = "music/current.json";
export async function readPlaylist() {
  const stream = await loadFile(playlist);
  if (!stream) return null;
  const data = await new Response(stream).json();
  return data.track ?? null;
}
export async function writePlaylist(track: import("./music").Track | null) {
  const bytes = Buffer.from(JSON.stringify({ track }));
  if (onDisk) {
    const target = localFile(playlist);
    await mkdir(path.dirname(target), { recursive: true });
    const tmp = target + "." + randomUUID();
    await writeFile(tmp, bytes);
    await rename(tmp, target);
  } else {
    await put(playlist, bytes, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  }
}
