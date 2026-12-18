import { randomUUID } from "node:crypto";
import { guard, reply, failure, InputError } from "@/lib/auth";
import { putFile } from "@/lib/store";
import { CHUNK } from "@/lib/story";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    await guard(req);
    if (Number(req.headers.get("content-length")) > CHUNK)
      throw new InputError("Phần tệp quá lớn.", 413);
    const part = Buffer.from(await req.arrayBuffer());
    if (!part.length || part.length > CHUNK) throw new InputError("Phần tệp không hợp lệ.");
    const id = randomUUID();
    await putFile("upload/" + id, part, "application/octet-stream", true);
    return reply({ id });
  } catch (e) {
    return failure(e);
  }
}
