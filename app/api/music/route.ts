import { randomUUID } from "node:crypto";
import { z } from "zod";
import { failure, guard, InputError, lockedHeaders, reply } from "@/lib/auth";
import { CHUNK } from "@/lib/story";
import { MAX_MUSIC, audioTypes, type Track } from "@/lib/music";
import { clearFiles, loadFile, putFile, readPlaylist, writePlaylist } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;
const uuid = z.string().uuid();
const ext = z.enum(["mp3", "m4a", "wav", "ogg"]);
const trackInfo = z.object({
  id: uuid,
  name: z.string(),
  ext,
  size: z.number().int().positive().max(MAX_MUSIC),
});
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reset"), previous: uuid }),
  z.object({
    action: z.literal("upload"),
    previous: uuid.nullable(),
    name: z.string().trim().min(1).max(180),
    size: z.number().int().positive().max(MAX_MUSIC),
    parts: z
      .array(uuid)
      .min(1)
      .max(Math.ceil(MAX_MUSIC / CHUNK)),
  }),
]);
const pathFor = (track: Track) => "music/" + track.id + "/song." + track.ext;
const current = async () => trackInfo.nullable().parse(await readPlaylist());

function format(b: Buffer): Track["ext"] {
  const head = b.toString("latin1", 0, 64);
  if (
    head.startsWith("RIFF") &&
    head.slice(8, 12) === "WAVE" &&
    b.includes("fmt ") &&
    b.includes("data") &&
    b.length > 44
  )
    return "wav";
  if (head.startsWith("OggS") && (head.includes("vorbis") || head.includes("OpusHead")))
    return "ogg";
  if (
    head.slice(4, 8) === "ftyp" &&
    b.includes("soun") &&
    b.includes("mdat") &&
    !b.includes("vide")
  )
    return "m4a";
  let from = 0;
  if (head.startsWith("ID3") && b.length >= 10) {
    from = 10;
    for (let i = 6; i <= 9; i++) from += (b[i] & 127) * 128 ** (9 - i);
  }
  // Require an MPEG Layer III frame, not just a filename or an ID3 tag.
  for (let i = from; i < Math.min(from + 512, b.length - 32); i++) {
    if (
      b[i] === 255 &&
      (b[i + 1] & 0xe6) === 0xe2 &&
      (b[i + 1] & 24) !== 8 &&
      b[i + 2] >> 4 > 0 &&
      b[i + 2] >> 4 < 15 &&
      (b[i + 2] & 12) !== 12
    )
      return "mp3";
  }
  throw new InputError("Tệp nhạc không hợp lệ. Hãy thử MP3, M4A, WAV hoặc OGG.");
}
export async function POST(req: Request) {
  let chunks: string[] = [];
  let staged = "";
  let committing = false;
  try {
    await guard(req);
    if (Number(req.headers.get("content-length")) > 4096) throw new InputError("Yêu cầu quá dài.");
    const parsed = input.safeParse(await req.json());
    if (!parsed.success) throw new InputError("Hãy chọn một bài nhạc tối đa 24 MB.");
    const data = parsed.data;
    let next: Track | null = null;
    if (data.action === "upload") {
      chunks = data.parts.map((id) => "upload/" + id);
      if (chunks.length !== Math.ceil(data.size / CHUNK) || new Set(chunks).size !== chunks.length)
        throw new InputError("Tệp nhạc chưa đầy đủ.");
      const blocks = await Promise.all(
        chunks.map(async (key, i) => {
          const s = await loadFile(key);
          if (!s) throw new InputError("Tệp nhạc đã hết hạn. Hãy chọn lại.");
          const bytes = Buffer.from(await new Response(s).arrayBuffer());
          if (bytes.length !== Math.min(CHUNK, data.size - i * CHUNK))
            throw new InputError("Tệp nhạc chưa đầy đủ.");
          return bytes;
        }),
      );
      const bytes = Buffer.concat(blocks);
      const type = format(bytes);
      next = {
        id: randomUUID(),
        name: data.name.replace(/[\\/\x00-\x1f]/g, "_"),
        size: bytes.length,
        ext: type,
      };
      staged = pathFor(next);
      await putFile(staged, bytes, audioTypes[type]);
    }
    const old = await current();
    if ((old?.id ?? null) !== data.previous)
      throw new InputError(
        "Bài nhạc vừa thay đổi trên thiết bị khác. Tải lại trang để tiếp tục.",
        409,
      );
    committing = true;
    await writePlaylist(next);
    if (old) await clearFiles([pathFor(old)]);
    return reply({ track: next });
  } catch (error) {
    if (staged && !committing) await clearFiles([staged]);
    return failure(error);
  } finally {
    await clearFiles(chunks);
  }
}

// Support Safari's initial 0–1 byte request as well as seeking and open-ended ranges.
function interval(range: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : null;
}
function sliceStream(source: ReadableStream<Uint8Array>, start: number, end: number) {
  let at = 0;
  return source.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(part, controller) {
        const until = at + part.byteLength;
        if (until > start && at <= end)
          controller.enqueue(part.subarray(Math.max(0, start - at), end + 1 - at));
        at = until;
        if (at > end) controller.terminate();
      },
    }),
  );
}
export async function GET(req: Request) {
  try {
    await guard(req);
    const track = await current();
    const id = new URL(req.url).searchParams.get("id");
    if (id === null) return reply({ track });
    if (!track || id !== track.id) throw new InputError("Bài nhạc không còn trong sổ.", 404);
    const { size } = track;
    const raw = req.headers.get("range");
    const range = raw ? interval(raw, size) : { start: 0, end: size - 1 };
    if (!range)
      return new Response(null, {
        status: 416,
        headers: { ...lockedHeaders, "Content-Range": "bytes */" + size },
      });
    const { start, end } = range;
    const stream = await loadFile(pathFor(track));
    if (!stream) throw new InputError("Không tìm thấy bài nhạc.", 404);
    return new Response(
      start === 0 && end === size - 1 ? stream : sliceStream(stream, start, end),
      {
        status: raw ? 206 : 200,
        headers: {
          ...lockedHeaders,
          "Content-Type": audioTypes[track.ext],
          "Cross-Origin-Resource-Policy": "same-origin",
          "Content-Length": String(end - start + 1),
          "Accept-Ranges": "bytes",
          ...(raw ? { "Content-Range": "bytes " + start + "-" + end + "/" + size } : {}),
        },
      },
    );
  } catch (e) {
    return failure(e);
  }
}
