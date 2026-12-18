"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Music2, Pause, Check, Upload, RotateCcw, X, LoaderCircle, Disc3 } from "lucide-react";
import { MAX_MUSIC, trackUrl, type Track } from "@/lib/music";
import { CHUNK } from "@/lib/story";
import { read } from "./storage";

type State = {
  track: Track | null;
  change: (track: Track | null) => void;
  loaded: boolean;
  reload: () => void;
  problem: string;
  preview: () => void;
  stopCount: number;
};
const MusicContext = createContext<State>(null!);
export function MusicProvider({ children }: { children: ReactNode }) {
  const [track, setTrack] = useState<Track | null>(null);
  const [loaded, ready] = useState(false);
  const [problem, fail] = useState("");
  const [stopCount, stop] = useState(0);
  const revision = useRef(0);
  const change = useCallback((next: Track | null) => {
    revision.current++;
    setTrack(next);
    ready(true);
    fail("");
  }, []);
  const reload = useCallback(async () => {
    const n = ++revision.current;
    try {
      const result = await read<{ track: Track | null }>(
        await fetch("/api/music", { cache: "no-store" }),
      );
      if (n === revision.current) change(result.track);
    } catch {
      if (n === revision.current) fail("Chưa tải được nhạc nền.");
    }
  }, [change]);
  useEffect(() => {
    void reload();
    const sync = () => {
      if (!document.hidden) void reload();
    };
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      revision.current++;
    };
  }, [reload]);
  return (
    <MusicContext.Provider
      value={{
        track,
        change,
        loaded,
        reload,
        problem,
        stopCount,
        preview: () => stop((v) => v + 1),
      }}
    >
      {children}
    </MusicContext.Provider>
  );
}

export function MusicButton() {
  const { track, stopCount, loaded, reload, problem } = useContext(MusicContext);
  if (!loaded)
    return (
      <button
        type="button"
        className="round music"
        disabled={!problem}
        onClick={reload}
        title={problem || "Đang tải nhạc"}
        aria-label={problem ? "Thử tải lại nhạc" : "Đang tải nhạc"}
      >
        <Music2 size={20} />
      </button>
    );
  return track ? (
    <Uploaded key={track.id} track={track} stopCount={stopCount} />
  ) : (
    <MusicBox key={stopCount} />
  );
}
function Uploaded({ track, stopCount }: { track: Track; stopCount: number }) {
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [error, fail] = useState(false);
  const { reload } = useContext(MusicContext);
  useEffect(() => {
    const a = player.current;
    return () => a?.pause();
  }, [stopCount]);
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => fail(false), 4500);
    return () => clearTimeout(id);
  }, [error]);
  const label = playing ? "Tạm dừng nhạc" : "Bật nhạc";
  return (
    <>
      <audio
        loop
        preload="none"
        ref={player}
        src={trackUrl(track)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          fail(true);
        }}
      />
      <button
        type="button"
        className={"round music" + (playing ? " on" : "")}
        title={label + " · " + track.name}
        aria-label={label}
        aria-pressed={playing}
        onClick={async () => {
          const el = player.current!;
          if (!el.paused) {
            el.pause();
            return;
          }
          fail(false);
          try {
            if (el.error) el.load();
            await el.play();
          } catch (e) {
            if ((e as Error).name !== "AbortError") {
              fail(true);
              setPlaying(false);
              reload();
            }
          }
        }}
      >
        {playing ? <Pause size={19} fill="currentColor" /> : <Music2 size={21} />}
      </button>
      {error && (
        <div className="toast" role="alert">
          Chưa phát được nhạc. Bạn thử lại hoặc đổi bài trong Cài đặt nhé.
        </div>
      )}
    </>
  );
}

type Job = (label: string, fn: () => Promise<void>) => Promise<void>;
export function MusicSettings({ busy, run, ready }: { busy: string; run: Job; ready: boolean }) {
  const { track, loaded, change, problem, reload, preview } = useContext(MusicContext);
  const [file, pick] = useState<File | null>(null);
  const [sample, setSample] = useState("");
  const [status, notify] = useState("");
  const [error, fail] = useState("");
  const [valid, validate] = useState(false);
  const [progress, percent] = useState(0);
  const [confirming, confirm] = useState(false);
  const [previous, setPrevious] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const sending = busy === "Đang lưu nhạc…";
  useEffect(() => {
    if (!file) {
      setSample("");
      return;
    }
    const u = URL.createObjectURL(file);
    setSample(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const save = (f: File | null) =>
    run("Đang lưu nhạc…", async () => {
      fail("");
      notify("");
      percent(0);
      audio.current?.pause();
      try {
        const parts: string[] = [];
        if (f)
          for (let i = 0; i < f.size; i += CHUNK) {
            const part = await read<{ id: string }>(
              await fetch("/api/part", {
                method: "POST",
                headers: { "X-Story": "edit" },
                body: f.slice(i, i + CHUNK),
              }),
            );
            parts.push(part.id);
            percent(Math.round((Math.min(i + CHUNK, f.size) / f.size) * 90));
          }
        const res = await read<{ track: Track | null }>(
          await fetch("/api/music", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Story": "edit" },
            body: JSON.stringify(
              f
                ? { action: "upload", previous, parts, name: f.name.slice(0, 180), size: f.size }
                : { action: "reset", previous },
            ),
          }),
        );
        change(res.track);
        pick(null);
        confirm(false);
        percent(100);
        notify(
          f
            ? "Đã lưu. Nhấn nốt nhạc trên thanh đầu trang để nghe."
            : "Đã khôi phục giai điệu mặc định.",
        );
      } catch (e) {
        fail(e instanceof TypeError ? "Kết nối bị gián đoạn. Hãy thử lại." : (e as Error).message);
        reload();
      }
    });
  return (
    <section className="backup sound" aria-label="Nhạc nền">
      <h3>Nhạc nền</h3>
      <div className="songTitle">
        <Disc3 aria-hidden size={23} />
        <span>{loaded ? track?.name || "Giai điệu mặc định" : "Đang tải…"}</span>
      </div>
      {problem && (
        <p className="error">
          {problem}{" "}
          <button className="textButton" onClick={reload}>
            Thử lại
          </button>
        </p>
      )}
      <p className="help">
        MP3, M4A, WAV hoặc OGG · Tối đa 24 MB. Bài đã lưu dùng chung cho hai bạn.
      </p>
      <fieldset disabled={!!busy || !ready || !loaded}>
        {file ? (
          <div className="sample">
            <div className="songTitle">
              <span>{file.name}</span>
              <button
                type="button"
                aria-label="Bỏ chọn tệp nhạc"
                onClick={() => {
                  pick(null);
                  fail("");
                  notify("");
                }}
              >
                <X size={18} />
              </button>
            </div>
            {sample && (
              <audio
                key={sample}
                ref={audio}
                src={sample}
                controls
                preload="metadata"
                aria-label="Nghe thử"
                onPlay={preview}
                onLoadedMetadata={(e) => {
                  if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0)
                    validate(true);
                  else fail("Không đọc được thời lượng. Hãy chọn tệp khác.");
                }}
                onError={() => {
                  validate(false);
                  fail("Trình duyệt không đọc được tệp. Hãy thử bản MP3.");
                }}
              />
            )}
            {track && <p className="help">Lưu bài mới sẽ thay thế bài hiện tại.</p>}
            <button
              type="button"
              className="primary"
              disabled={!valid || !!busy}
              onClick={() => save(file)}
            >
              {sending ? <LoaderCircle size={18} className="spin" /> : <Check size={18} />}
              {sending
                ? progress === 90
                  ? "Đang lưu…"
                  : "Đang tải " + progress + "%"
                : "Lưu nhạc"}
            </button>
          </div>
        ) : confirming ? (
          <div className="sample">
            <p>Xóa bài đã tải lên và dùng lại giai điệu mặc định?</p>
            <div className="formActions">
              <button className="cancel" type="button" onClick={() => confirm(false)}>
                Hủy
              </button>
              <button className="primary" type="button" onClick={() => save(null)}>
                {sending ? "Đang đổi…" : "Khôi phục"}
              </button>
            </div>
          </div>
        ) : (
          <div className="songActions">
            <label className="picker">
              <Upload size={18} />
              {track ? "Đổi bài" : "Chọn nhạc từ máy"}
              <input
                type="file"
                aria-label="Chọn nhạc từ máy"
                accept=".mp3,.m4a,.ogg,.wav,audio/mpeg,audio/mp4,audio/ogg,audio/wav"
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (!f) return;
                  fail("");
                  notify("");
                  validate(false);
                  if (!f.size || f.size > MAX_MUSIC) {
                    fail("Tệp rỗng hoặc vượt quá 24 MB.");
                    return;
                  }
                  setPrevious(track?.id ?? null);
                  pick(f);
                }}
              />
            </label>
            {track && (
              <button
                type="button"
                className="textButton"
                onClick={() => {
                  setPrevious(track.id);
                  confirm(true);
                  notify("");
                  fail("");
                }}
              >
                <RotateCcw size={16} />
                Dùng nhạc mặc định
              </button>
            )}
          </div>
        )}
      </fieldset>
      {status && (
        <p role="status" className="help">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}

// Original music-box loop. Tone and envelope are synthesized locally on user action.
function MusicBox() {
  const [playing, toggle] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  useEffect(() => {
    if (!playing) return;
    const ctx = audio.current!;
    const notes = [
      76, 79, 83, 86, 84, 83, 79, 76, 74, 78, 81, 83, 81, 79, 78, 0, 72, 76, 79, 84, 83, 79, 76, 74,
      71, 74, 79, 81, 79, 0, 74, 0, 76, 79, 83, 86, 88, 86, 84, 83, 81, 78, 74, 78, 81, 83, 86, 0,
      84, 79, 76, 72, 74, 76, 79, 81, 79, 74, 71, 74, 67, 0, 0, 0,
    ];
    const bass = [48, 55, 50, 57, 45, 52, 43, 50, 48, 55, 50, 57, 48, 55, 43, 55];
    let cursor = ctx.currentTime + 0.05,
      idx = 0;
    function tone(midi: number, at: number, volume: number) {
      if (!midi) return;
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(volume, at + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 2.35);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(at);
      o.stop(at + 2.4);
    }
    const play = () => {
      if (cursor < ctx.currentTime) cursor = ctx.currentTime + 0.03;
      while (cursor < ctx.currentTime + 1.2) {
        if (idx % 4 === 0) tone(bass[idx / 4], cursor, 0.055);
        tone(notes[idx], cursor, idx % 2 ? 0.055 : 0.075);
        if (notes[idx]) tone(notes[idx] + 12, cursor, 0.008);
        idx = (idx + 1) % notes.length;
        cursor += 0.43;
      }
    };
    play();
    const interval = setInterval(play, 400);
    return () => {
      clearInterval(interval);
      void ctx.close();
    };
  }, [playing]);
  const label = playing ? "Tắt nhạc" : "Bật nhạc";
  return (
    <button
      className={"round music" + (playing ? " on" : "")}
      aria-label={label}
      title={label}
      aria-pressed={playing}
      onClick={() => {
        if (!playing) {
          audio.current = new AudioContext();
          void audio.current.resume();
        }
        toggle(!playing);
      }}
    >
      {playing ? <Pause size={19} fill="currentColor" /> : <Music2 size={21} />}
    </button>
  );
}
