import { guard, InputError, failure, lockedHeaders } from "@/lib/auth";
import { loadFile, readBook } from "@/lib/store";
export const runtime = "nodejs";
export async function GET(req: Request) {
  try {
    await guard(req);
    const q = new URL(req.url).searchParams;
    const { book } = await readBook();
    const pic = book.entries
      .find((e) => e.id === q.get("entry"))
      ?.photos.find((p) => p.id === q.get("id"));
    if (!pic) throw new InputError("Ảnh không tồn tại.", 404);
    const thumb = q.has("thumb");
    const stream = await loadFile(pic.key + (thumb ? "/preview.jpg" : "/original." + pic.type));
    if (!stream) throw new InputError("Ảnh không tồn tại.", 404);
    return new Response(stream, {
      headers: {
        ...lockedHeaders,
        "Content-Type": thumb || pic.type === "jpg" ? "image/jpeg" : "image/" + pic.type,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch (e) {
    return failure(e);
  }
}
