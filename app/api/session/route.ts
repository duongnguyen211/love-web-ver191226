import { checkPost, login, logout, reply, failure, InputError } from "@/lib/auth";
const failed = new Map<string, { count: number; until: number }>();
export async function POST(req: Request) {
  try {
    checkPost(req);
    if (Number(req.headers.get("content-length")) > 2048) throw new InputError("Yêu cầu quá dài.");
    const body = await req.json();
    if (body.action === "logout") {
      await logout();
      return reply({ ok: true });
    }
    const key =
      req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-real-ip") || "local";
    const now = Date.now();
    if (failed.size >= 1500) for (const [k, v] of failed) if (v.until < now) failed.delete(k);
    const attempts = failed.get(key);
    if (attempts && attempts.until > now && attempts.count >= 8)
      throw new InputError("Bạn thử lại sau một phút nhé.", 429);
    failed.set(
      key,
      attempts && attempts.until > now
        ? { ...attempts, count: attempts.count + 1 }
        : { count: 1, until: now + 60000 },
    );
    await login(typeof body.password === "string" ? body.password : "");
    failed.delete(key);
    return reply({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
