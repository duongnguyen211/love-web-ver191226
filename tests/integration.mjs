// Execute after "npm run build". This test uses a temporary, local-only working directory.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import sharp from "sharp";
const folder = await mkdtemp(join(tmpdir(), "love-check-"));
const pass = randomBytes(27).toString("base64url");
const server = createServer();
server.listen(0, "127.0.0.1");
await once(server, "listening");
const port = server.address().port;
server.close();
const url = "http://127.0.0.1:" + port;
let proc;
try {
  for (const d of [
    ".next",
    "public",
    "node_modules",
    "package.json",
    "next.config.mjs",
  ])
    await symlink(
      resolve(d),
      join(folder, d),
      d.includes(".") && d !== ".next" ? "file" : "junction",
    );
  const env = {
    ...process.env,
    LOVE_LOCAL: "1",
    LOVE_PASSWORD: pass,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  for (const k of Object.keys(env))
    if (k.startsWith("VERCEL") || k.startsWith("BLOB_")) delete env[k];
  proc = spawn(
    process.execPath,
    [
      resolve("node_modules/next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    { cwd: folder, env, stdio: "inherit" },
  );
  for (let n = 0; n < 70; n++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 180));
  }
  const html = await (await fetch(url)).text();
  assert.match(html, /Mở sổ kỷ niệm/);
  assert.ok(!/chatgpt|2025-08-19|19\/08\/2025/i.test(html));
  assert.match(html, /og:image/);
  let cookie = "";
  const send = (endpoint, payload) =>
    fetch(url + endpoint, {
      method: payload ? "POST" : "GET",
      headers: {
        Cookie: cookie,
        "X-Story": "edit",
        "Content-Type": Buffer.isBuffer(payload)
          ? "application/octet-stream"
          : "application/json",
      },
      body: payload
        ? Buffer.isBuffer(payload)
          ? payload
          : JSON.stringify(payload)
        : undefined,
    });
  async function json(path, payload) {
    const r = await send(path, payload);
    const body = await r.json();
    if (!r.ok) throw Error(r.status + " " + JSON.stringify(body));
    return body;
  }
  for (const p of ["/api/photo", "/api/story", "/api/part", "/api/music"])
    assert.equal(
      (await send(p, p.endsWith("part") ? Buffer.from("test") : null)).status,
      401,
    );
  assert.equal((await send("/api/session", { password: "wrong" })).status, 401);
  const signin = await send("/api/session", { password: pass });
  assert.equal(signin.status, 200);
  const h = signin.headers.get("set-cookie");
  assert.match(h, /HttpOnly/);
  cookie = h.split(";")[0];
  assert.deepEqual(await json("/api/story"), {
    start: "2025-08-19",
    entries: [],
  });
  console.log("PASS: private access and share metadata");
  assert.ok(html.includes("cover-1908.webp"));
  assert.deepEqual(await json("/api/music"), { track: null });
  const uploadMusic = async (bytes, name, previous = null) => {
    const parts = [];
    for (let i = 0; i < bytes.length; i += 3145728)
      parts.push((await json("/api/part", bytes.subarray(i, i + 3145728))).id);
    return send("/api/music", {
      action: "upload",
      name,
      previous,
      parts,
      size: bytes.length,
    });
  };
  const wav = Buffer.alloc(5300044);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(44100, 24);
  wav.writeUInt32LE(176400, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  wav.writeInt16LE(100, wav.length - 2);
  const track = (await (await uploadMusic(wav, "Bài hát.wav")).json()).track;
  assert.equal(track.ext, "wav");
  const audioPath = "/api/music?id=" + track.id;
  assert.equal((await fetch(url + audioPath)).status, 401);
  assert.deepEqual((await json("/api/music")).track, track);
  assert.equal(
    (await uploadMusic(Buffer.from("ID3 not a song"), "fake.mp3", track.id))
      .status,
    400,
  );
  assert.deepEqual(
    Buffer.from(await (await send(audioPath)).arrayBuffer()),
    wav,
  );
  for (const [range, expected] of [
    ["0-1", wav.subarray(0, 2)],
    ["-16", wav.subarray(-16)],
    ["5300000-", wav.subarray(5300000)],
  ]) {
    const partial = await fetch(url + audioPath, {
      headers: { Cookie: cookie, Range: "bytes=" + range },
    });
    assert.equal(partial.status, 206);
    assert.deepEqual(Buffer.from(await partial.arrayBuffer()), expected);
  }
  assert.equal(
    (
      await fetch(url + audioPath, {
        headers: { Cookie: cookie, Range: "bytes=7000000-" },
      })
    ).status,
    416,
  );
  assert.equal((await uploadMusic(wav, "Stale.wav")).status, 409);
  assert.equal((await json("/api/music")).track.id, track.id);
  const nextTrack = (
    await (await uploadMusic(wav, "Khúc hát.wav", track.id)).json()
  ).track;
  assert.equal((await send(audioPath)).status, 404);
  await json("/api/music", { action: "reset", previous: nextTrack.id });
  assert.equal((await json("/api/music")).track, null);
  assert.deepEqual(await json("/api/story"), {
    start: "2025-08-19",
    entries: [],
  });
  console.log(
    "PASS: music authentication, multipart upload, range, stale edits, replacement, reset",
  );
  const sample = {
    action: "save",
    date: "2025-08-19",
    author: "",
    title: "Nhật ký",
    body: "Kiểm tra",
    keep: [],
    copies: [],
    files: [],
    province: "",
  };
  const create = async (params) =>
    (await json("/api/story", { ...sample, ...params })).entry;
  const mail = await create({ kind: "letters", author: "TN" });
  const changed = await create({
    kind: "letters",
    id: mail.id,
    updated: mail.updated,
    body: "Dòng thứ hai",
  });
  assert.equal(
    (
      await send("/api/story", {
        ...sample,
        kind: "letters",
        id: mail.id,
        updated: mail.updated,
      })
    ).status,
    409,
  );
  const original = await sharp(randomBytes(1600 * 1150 * 3), {
    raw: { width: 1600, height: 1150, channels: 3 },
  })
    .png()
    .toBuffer();
  assert.ok(original.length > 4500000);
  const parts = [];
  for (let i = 0; i < original.length; i += 3145728)
    parts.push((await json("/api/part", original.subarray(i, i + 3145728))).id);
  const album = await create({
    kind: "gallery",
    files: [{ parts, name: "ảnh.png", size: original.length }],
  });
  const ref = { entry: album.id, id: album.photos[0].id };
  const trip = await create({
    kind: "vietnam",
    province: "Hà Nội",
    copies: [ref],
  });
  const event = await create({ kind: "timeline", copies: [ref] });
  assert.equal((await json("/api/story")).entries.length, 4);
  const image = (e) => "/api/photo?entry=" + e.id + "&id=" + e.photos[0].id;
  const remove = (e) =>
    json("/api/story", { action: "delete", id: e.id, updated: e.updated });
  await remove(album);
  assert.equal((await send(image(album))).status, 404);
  assert.deepEqual(
    Buffer.from(await (await send(image(trip))).arrayBuffer()),
    original,
  );
  const thumb = await sharp(
    Buffer.from(await (await send(image(event) + "&thumb=1")).arrayBuffer()),
  ).metadata();
  assert.equal(thumb.width, 720);
  assert.equal(thumb.format, "jpeg");
  console.log(
    "PASS: 5.5 MB upload, download, thumbnail, edit conflict, per-entry folders and independent copies",
  );
  for (const e of [trip, event, changed]) await remove(e);
  await json("/api/story", { action: "start", start: "2025-08-20" });
  assert.deepEqual(await json("/api/story"), {
    start: "2025-08-20",
    entries: [],
  });
  const o = await send("/api/session", { action: "logout" });
  assert.match(o.headers.get("set-cookie"), /Max-Age=0/i);
  cookie = "";
  assert.equal((await send("/api/story")).status, 401);
  console.log("PASS: date, deletion, logout");
} finally {
  if (proc && proc.exitCode === null) {
    proc.kill();
    await once(proc, "exit");
  }
  await rm(folder, { force: true, recursive: true });
}
