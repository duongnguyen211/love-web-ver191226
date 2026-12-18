import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
export const lockedHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};
export const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: lockedHeaders });
export class InputError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export function failure(error: unknown) {
  if (error instanceof InputError) return reply({ error: error.message }, error.status);
  if (error instanceof SyntaxError) return reply({ error: "Dữ liệu không hợp lệ." }, 400);
  console.error("Sổ kỷ niệm", error instanceof Error ? error.name : "Unknown");
  return reply({ error: "Kho lưu trữ tạm thời chưa phản hồi. Vui lòng thử lại." }, 503);
}
export function checkPost(req: Request) {
  if (
    req.method !== "GET" &&
    (req.headers.get("x-story") !== "edit" || req.headers.get("sec-fetch-site") === "cross-site")
  )
    throw new InputError("Yêu cầu không hợp lệ.", 403);
}
function secret() {
  const key = process.env.LOVE_PASSWORD?.trim();
  if (!key || key.length < 16)
    throw new InputError("Chủ sổ cần đặt mã mở sổ trong phần cài đặt máy chủ.", 503);
  return key;
}
const isHosted = !!process.env.VERCEL;
const cookieName = isHosted ? "__Host-our-story" : "our-story";
const lifetime = 7 * 86400;
const hash = (s: string) => createHash("sha256").update(s).digest();
function sign(value: string) {
  return createHmac("sha256", secret())
    .update("ourstory-v1:" + value)
    .digest("base64url");
}
export async function isOpen() {
  const value = (await cookies()).get(cookieName)?.value || "";
  if (!/^\d{13}\.[a-f0-9]{32}\.[\w-]{43}$/.test(value)) return false;
  const [expires, nonce, sig] = value.split(".");
  return (
    Number(expires) > Date.now() && timingSafeEqual(hash(sig), hash(sign(expires + "." + nonce)))
  );
}
export async function guard(req: Request) {
  checkPost(req);
  if (!(await isOpen())) throw new InputError("Mời bạn mở lại sổ.", 401);
}
export async function login(password: string) {
  if (!timingSafeEqual(hash(password), hash(secret())))
    throw new InputError("Mã chưa đúng. Bạn thử lại nhé.", 401);
  const value = String(Date.now() + 1000 * lifetime) + "." + randomBytes(16).toString("hex");
  (await cookies()).set(cookieName, value + "." + sign(value), {
    httpOnly: true,
    secure: isHosted,
    sameSite: "lax",
    maxAge: lifetime,
    path: "/",
  });
}
export async function logout() {
  (await cookies()).set(cookieName, "", {
    httpOnly: true,
    secure: isHosted,
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
}
