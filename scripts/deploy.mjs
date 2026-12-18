// Run locally on your own computer. No personal access token is needed.
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const projectName = "chungminh1908";
const slug = "duongnguyen211s-projects";
const teamId = "team_FB6H8A0aA9rzZu44c65DvbqI";
const scope = ["--scope", slug];
const npx = path.join(
  path.dirname(process.execPath),
  "node_modules",
  "npm",
  "bin",
  "npx-cli.js",
);
const projectLink = ".vercel/project.json";
function check(ok, reason) {
  if (!ok) throw Error(reason);
}
function call(args, { json = false, stdin, maybe = false } = {}) {
  const opt = {
    encoding: "utf8",
    windowsHide: false,
    stdio: [
      stdin !== undefined ? "pipe" : "inherit",
      json ? "pipe" : "inherit",
      "inherit",
    ],
    maxBuffer: 8 * 1024 * 1024,
  };
  if (stdin !== undefined) opt.input = stdin;
  const r = spawnSync(
    process.execPath,
    [npx, "--yes", "vercel@69.5.0", ...args],
    opt,
  );
  if (r.status !== 0 && maybe) return null;
  check(
    r.status === 0,
    "Vercel chưa hoàn tất bước " +
      args[0] +
      ". Xem thông báo phía trên và chạy lại khi đã xử lý.",
  );
  if (json) {
    try {
      return JSON.parse(r.stdout);
    } catch {
      throw Error(
        "Chưa đọc được phản hồi của Vercel. Dừng để tránh thao tác nhầm.",
      );
    }
  }
}
function api(endpoint, body, team = true) {
  const args = ["api", endpoint, "--raw"];
  if (team) args.push("-q", "teamId=" + teamId, ...scope);
  if (body) args.push("--method", "POST", "--input", "-");
  return call(args, {
    json: true,
    stdin: body ? JSON.stringify(body) : undefined,
  });
}
async function ask(q, hide = false) {
  process.stdout.write(q);
  const muted = new Writable({
    write(chunk, encoding, done) {
      done();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output: hide ? muted : process.stdout,
    terminal: true,
    historySize: 0,
  });
  try {
    return (await rl.question("")).trim();
  } finally {
    rl.close();
    if (hide) console.log();
  }
}
async function main() {
  check(existsSync(npx), "Cần Node.js 24 có npm. Xem README.md.");
  check(
    !process.env.VERCEL_TOKEN &&
      !process.env.VERCEL_PROJECT_ID &&
      !process.env.VERCEL_ORG_ID,
    "Hãy mở cửa sổ mới không đặt sẵn VERCEL_TOKEN, VERCEL_PROJECT_ID hay VERCEL_ORG_ID để tránh triển khai nhầm.",
  );
  console.log(
    "1/4 · Kiểm tra tài khoản Vercel. Lần đầu sẽ tải Vercel CLI từ npm.",
  );
  if (
    !call(["whoami", "--format", "json"], { json: true, maybe: true })?.loggedIn
  )
    call(["login"]);
  const team = api("/v2/teams/" + teamId, undefined, false);
  check(
    team.id === teamId && team.slug === slug && team.billing?.plan === "hobby",
    "Không xác nhận được đúng nhóm Hobby cá nhân. Chưa tạo hoặc cập nhật dự án.",
  );
  let found = api("/v9/projects?search=" + projectName).projects.find(
    (p) => p.name === projectName,
  );
  const old = existsSync(projectLink)
    ? JSON.parse(readFileSync(projectLink, "utf8"))
    : null;
  if (old)
    check(
      old.orgId === teamId && old.projectId === found?.id,
      "Liên kết cũ không khớp dự án. Giữ nguyên mọi dữ liệu.",
    );
  if (found)
    check(
      found.accountId === teamId && !found.link,
      "Dự án không thuộc nhóm dự kiến hoặc đã liên kết với Git. Giữ nguyên để tránh ghi đè.",
    );
  console.log("2/4 · " + slug + " (Hobby) / " + projectName + " / Production");
  if (found && !old) {
    console.log(
      "Đã có dự án tên này. Chỉ tiếp tục nếu đó là bản Our Love Story của bạn.",
    );
    check(
      (await ask("Nhập tên dự án để tiếp tục hoặc Enter để dừng. ")) ===
        projectName,
      "Đã dừng.",
    );
  } else
    check(
      (
        await ask(
          found
            ? "Cập nhật trang đã liên kết? Nhập Y để tiếp tục. "
            : "Tạo trang mới, kho ảnh riêng và triển khai? Nhập Y để tiếp tục. ",
        )
      ).toLowerCase() === "y",
      "Đã dừng.",
    );
  if (!found)
    found = api("/v11/projects", {
      name: projectName,
      framework: "nextjs",
      publicSource: false,
      serverlessFunctionRegion: "sin1",
      enableProductionFeedback: false,
    });
  check(
    found.name === projectName &&
      found.accountId === teamId &&
      /^prj_[a-zA-Z0-9]+$/.test(found.id),
    "Dự án không khớp. Đã dừng.",
  );
  if (!old) {
    mkdirSync(".vercel", { recursive: true });
    writeFileSync(
      projectLink,
      JSON.stringify({ orgId: teamId, projectId: found.id, projectName }),
      { flag: "wx" },
    );
  }
  console.log("3/4 · Thiết lập kho ảnh và mã mở sổ cho Production.");
  const list = () => {
    const obj = call(
      ["env", "ls", "--environment", "production", "--json", ...scope],
      { json: true },
    );
    const rows =
      obj.envs ??
      obj.environmentVariables ??
      obj.variables ??
      obj.data?.envs ??
      obj.data ??
      obj;
    check(
      Array.isArray(rows) && rows.every((e) => e.key || e.name),
      "Không đọc được danh sách cấu hình.",
    );
    return new Set(rows.map((e) => e.key ?? e.name));
  };
  const keys = list();
  const hasBlob = (k) =>
    k.has("BLOB_STORE_ID") || k.has("BLOB_READ_WRITE_TOKEN");
  if (!keys.has("LOVE_PASSWORD")) {
    console.log(
      "Tạo mã riêng để hai bạn mở sổ. Không dùng mật khẩu tài khoản. Khi nhập, ký tự sẽ ẩn.",
    );
    let secret = await ask("Mã mở sổ (16–256 ký tự) ", true);
    check(
      secret.length >= 16 && secret.length <= 256,
      "Độ dài mã chưa phù hợp. Chạy lại để đặt mã.",
    );
    check(
      secret === (await ask("Nhập lại mã ", true)),
      "Hai lần nhập khác nhau. Chạy lại để đặt mã.",
    );
    call(
      [
        "env",
        "add",
        "LOVE_PASSWORD",
        "--sensitive",
        "--environment",
        "production",
        "--yes",
        ...scope,
      ],
      { stdin: secret },
    );
    secret = "";
  }
  if (!hasBlob(keys))
    call([
      "blob",
      "create-store",
      projectName + "-private",
      "--access",
      "private",
      "--region",
      "sin1",
      "--environment",
      "production",
      "--yes",
      ...scope,
    ]);
  const active = list();
  check(
    hasBlob(active) && active.has("LOVE_PASSWORD"),
    "Chưa thấy đủ cấu hình kho ảnh và mã. Hãy kiểm tra Storage và Environment Variables trước khi chạy lại.",
  );
  console.log(
    "4/4 · Đang đưa trang lên Vercel. Vui lòng chờ đến khi hoàn tất.",
  );
  call(["deploy", "--prod", "--yes", "--force", ...scope]);
  const live = api("/v9/projects/" + found.id).targets?.production;
  const domains = (live?.alias || []).filter(
    (x) => typeof x === "string" && /^[a-z0-9-]+\.vercel\.app$/.test(x),
  );
  domains.sort((a, b) => a.length - b.length);
  console.log(
    "Quản lý dự án tại https://vercel.com/" + slug + "/" + projectName,
  );
  if (live?.readyState === "READY" && domains[0]) {
    const url = "https://" + domains[0];
    console.log("Đường dẫn chính thức theo Vercel", url);
    const page = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    const html = await page.text();
    const locked = await fetch(url + "/api/story", {
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    check(
      page.ok && html.includes("Our Love Story") && locked.status === 401,
      "Bản dựng đã xong. Hãy kiểm tra đường dẫn và khóa bảo vệ trong cửa sổ riêng tư.",
    );
    console.log(
      "Đã kiểm tra trang bìa và khóa truy cập. Mở đường dẫn ở trên để lưu kỷ niệm đầu tiên.",
    );
  } else console.log("Xem tên miền chính thức trong mục Domains của dự án.");
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
