"use client";
import { useState } from "react";
import { Heart, Eye, EyeOff, LockKeyhole } from "lucide-react";
export default function Unlock() {
  const [visible, show] = useState(false),
    [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  return (
    <main className="welcome">
      <div className="invitation">
        <div className="heartRule">
          <Heart size={22} fill="currentColor" />
        </div>
        <h1>Our Love Story</h1>
        <p>Chuyện của riêng hai đứa</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const password = new FormData(e.currentTarget).get("pass");
            setBusy(true);
            fail("");
            try {
              const res = await fetch("/api/session", {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-Story": "edit" },
                body: JSON.stringify({ password }),
              });
              if (!res.ok) {
                fail((await res.json()).error);
                return;
              }
              window.location.reload();
            } catch {
              fail("Chưa thể mở sổ. Bạn kiểm tra kết nối nhé.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="passLine">
            <LockKeyhole size={19} />
            <input
              required
              autoComplete="current-password"
              aria-label="Mã mở sổ"
              type={visible ? "text" : "password"}
              name="pass"
              placeholder="Mã mở sổ"
              maxLength={256}
            />
            <button
              type="button"
              aria-label={visible ? "Ẩn mã" : "Hiện mã"}
              onClick={() => show(!visible)}
            >
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Đang mở…" : "Mở sổ kỷ niệm"}
          </button>
        </form>
      </div>
    </main>
  );
}
