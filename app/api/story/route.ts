import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { readBook, saveBook, putFile, loadFile, copyFile, clearFiles } from "@/lib/store";
import { z } from "zod";
import {
  CHUNK,
  isoToday,
  kinds,
  MAX_UPLOAD,
  MAX_SINGLE,
  MAX_PICTURES,
  slug,
  type Picture,
} from "@/lib/story";
import { provinces } from "@/lib/provinces";
import { failure, guard, InputError, reply } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 60;
const day = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d$/)
  .refine((s) => {
    const d = Date.parse(s);
    return (
      Number.isFinite(d) &&
      new Date(d).toISOString().slice(0, 10) === s &&
      s >= "1900-01-01" &&
      s <= isoToday()
    );
  });
const uuid = z.string().uuid();
const version = z.number().int().positive();
const form = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), start: day }),
  z.object({ action: z.literal("delete"), id: uuid, updated: version }),
  z.object({
    action: z.literal("save"),
    id: uuid.optional(),
    updated: version.optional(),
    kind: z.enum(kinds),
    date: day,
    title: z.string().trim().min(1).max(150),
    body: z.string().trim().max(40000),
    author: z.string().trim().max(80),
    province: z.string().max(60),
    keep: z.array(uuid).max(MAX_PICTURES),
    files: z
      .array(
        z.object({
          parts: z.array(uuid).min(1).max(4),
          name: z.string().max(160),
          size: z.number().positive().int().max(MAX_SINGLE),
        }),
      )
      .max(MAX_PICTURES),
    copies: z.array(z.object({ entry: uuid, id: uuid })).max(MAX_PICTURES),
  }),
]);
const conflict = () =>
  new InputError("Kỷ niệm này vừa thay đổi. Hãy mở lại trước khi sửa tiếp.", 409);
const keys = (p: Picture) => [p.key + "/original." + p.type, p.key + "/preview.jpg"];
export async function GET(req: Request) {
  try {
    await guard(req);
    const { book } = await readBook();
    return reply(book);
  } catch (e) {
    return failure(e);
  }
}

export async function POST(req: Request) {
  const staged: Picture[] = [];
  const parts: string[] = [];
  let saving = false;
  try {
    await guard(req);
    if (Number(req.headers.get("content-length")) > 250000)
      throw new InputError("Nội dung quá dài.");
    const checked = form.safeParse(await req.json());
    if (!checked.success) throw new InputError("Kiểm tra ngày, tiêu đề và ảnh.");
    const input = checked.data;
    const { book, version } = await readBook();
    if (input.action === "start") {
      book.start = input.start;
      await saveBook(book, version);
      return reply({ start: input.start });
    }
    const id = input.id || randomUUID();
    const old = book.entries.find((e) => e.id === id);
    if (input.id && (!old || old.updated !== input.updated)) throw conflict();
    book.entries = book.entries.filter((e) => e.id !== id);
    if (input.action === "delete") {
      await saveBook(book, version);
      await clearFiles(old!.photos.flatMap(keys));
      return reply({ removed: id });
    }
    const { kind, province, body, author, title, date, keep, copies } = input;
    if (
      (old && (kind !== old.kind || province !== old.province)) ||
      (kind === "vietnam" ? !provinces.includes(province) : province !== "")
    )
      throw new InputError("Tỉnh, thành phố không hợp lệ.");
    const photos = old?.photos.filter((p) => keep.includes(p.id)) || [];
    const files = input.files;
    const count = photos.length + files.length + copies.length;
    if (count > MAX_PICTURES || keep.length !== photos.length)
      throw new InputError("Mỗi kỷ niệm lưu được tối đa 10 ảnh.");
    if (kind === "letters" && (!body || count)) throw new InputError("Hãy viết nội dung thư.");
    if (kind === "gallery" && !count) throw new InputError("Hãy chọn ít nhất một ảnh.");
    if (files.reduce((n, f) => n + f.size, 0) > MAX_UPLOAD)
      throw new InputError("Tổng dung lượng ảnh mới không vượt quá 24 MB.");
    const folder = kind + "/" + (province ? slug(province) + "/" : "") + id;
    function allocate(name: string, type: string, size: number) {
      const uid = randomUUID();
      const picture = {
        id: uid,
        name: name.replace(/[\\/]/g, "_").slice(0, 160),
        key: folder + "/" + uid,
        type,
        size,
      };
      staged.push(picture);
      photos.push(picture);
      return keys(picture);
    }
    for (const file of files) {
      if (file.parts.length !== Math.ceil(file.size / CHUNK))
        throw new InputError("Thiếu dữ liệu ảnh.");
      const segments: Buffer[] = [];
      for (const [i, chunk] of file.parts.entries()) {
        const key = "upload/" + chunk;
        parts.push(key);
        const stream = await loadFile(key);
        if (!stream) throw new InputError("Ảnh tải lên chưa đủ. Hãy thử lại.");
        const bytes = Buffer.from(await new Response(stream).arrayBuffer());
        if (bytes.length !== Math.min(CHUNK, file.size - i * CHUNK))
          throw new InputError("Ảnh không đầy đủ.");
        segments.push(bytes);
      }
      const original = Buffer.concat(segments);
      const image = sharp(original, { limitInputPixels: 64000000 });
      let type: string | undefined;
      let small: Buffer;
      try {
        const info = await image.metadata();
        type =
          info.format === "jpeg"
            ? "jpg"
            : info.format === "heif" && info.compression === "av1"
              ? "avif"
              : info.format;
        if (!type || !["jpg", "webp", "png", "gif", "avif"].includes(type)) throw Error();
        small = await image
          .rotate()
          .resize({ width: 720, height: 720, fit: "inside", withoutEnlargement: true })
          .flatten({ background: "#ffffff" })
          .jpeg({ quality: 83 })
          .toBuffer();
      } catch {
        throw new InputError(
          "Hãy chọn ảnh JPG, WebP, GIF, PNG hoặc AVIF hợp lệ, tối đa 64 triệu điểm ảnh.",
        );
      }
      const [a, b] = allocate(file.name, type, file.size);
      await putFile(a, original, "image/" + (type === "jpg" ? "jpeg" : type));
      await putFile(b, small, "image/jpeg");
    }
    for (const ref of copies) {
      const source = book.entries
        .find((e) => e.id === ref.entry)
        ?.photos.find((p) => p.id === ref.id);
      if (!source) throw new InputError("Ảnh không còn trong thư viện.");
      const dest = allocate(source.name, source.type, source.size);
      for (const [i, key] of keys(source).entries()) await copyFile(key, dest[i]);
    }
    const row = {
      id,
      kind,
      province,
      body,
      author: kind === "letters" ? author : "",
      title,
      date,
      photos,
      updated: Math.max(Date.now(), (old?.updated || 0) + 1),
    };
    book.entries.push(row);
    book.entries.sort((a, b) => b.date.localeCompare(a.date) || b.updated - a.updated);
    saving = true;
    await saveBook(book, version);
    if (old) await clearFiles(old.photos.filter((p) => !keep.includes(p.id)).flatMap(keys));
    return reply({ entry: row });
  } catch (e) {
    // Do not remove originals when a network error obscures the result of the catalog write.
    if (!saving || (e instanceof InputError && e.status === 409))
      await clearFiles(staged.flatMap(keys));
    return failure(e);
  } finally {
    await clearFiles(parts);
  }
}
