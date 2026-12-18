"use client";
import { useState, useEffect } from "react";
import {
  CalendarHeart,
  Home,
  Images,
  Mail,
  MapPinned,
  Pencil,
  Settings,
  Waypoints,
} from "lucide-react";
import { MusicButton } from "./Music";
import { formatDate, kinds, timeSince, type Kind, type Book } from "@/lib/story";
export const tabs = [
  { id: "home", name: "Trang chủ", short: "Trang chủ", Icon: Home },
  { id: "gallery", name: "Thư viện ảnh", short: "Album", Icon: Images },
  { id: "letters", name: "Thư tình", short: "Thư tình", Icon: Mail },
  { id: "timeline", name: "Dòng thời gian", short: "Dấu mốc", Icon: Waypoints },
  { id: "vietnam", name: "Khắp Việt Nam", short: "Việt Nam", Icon: MapPinned },
] as const;
export type Tab = (typeof tabs)[number]["id"];
export function Art({ kind }: { kind: Kind }) {
  return <div aria-hidden className={"art " + kind} />;
}
function Hearts() {
  return (
    <svg aria-hidden viewBox="0 0 70 66" className="hearts">
      <path
        d="M35 55C31 47 2 41 5 22C8 8 21 10 30 28C35 6 54 6 51 22C49 33 41 42 35 55Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M43 51Q42 45 46 36C49 29 56 32 54 41C67 34 70 43 61 48Q52 52 43 51Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function Header({ tab, settings }: { tab: Tab; settings: () => void }) {
  return (
    <header className="top">
      <div className="topInner">
        <a className="brand" href="#home">
          <Hearts />
          Our Love Story
        </a>
        <nav aria-label="Sổ kỷ niệm">
          {tabs.map(({ id, name, short, Icon }) => (
            <a key={id} href={"#" + id} aria-current={tab === id ? "page" : undefined}>
              <Icon size={19} strokeWidth={1.8} />
              <span className="wide">{name}</span>
              <span className="compact">{short}</span>
            </a>
          ))}
        </nav>
        <div className="tools">
          <MusicButton />
          <button className="round" title="Cài đặt" aria-label="Cài đặt" onClick={settings}>
            <Settings size={21} />
          </button>
        </div>
      </div>
    </header>
  );
}
function Counter({ start, settings }: { start: string; settings: () => void }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const [days, ...clock] = timeSince(start, now);
  return (
    <div className="counter">
      <h1>Chúng mình đã bên nhau</h1>
      <div className={"big" + (days >= 10000 ? " long" : days >= 1000 ? " thousand" : "")}>
        <strong>{now ? days.toLocaleString("vi-VN") : "…"}</strong>
        <em>
          ngày
          <svg className="swash" aria-hidden viewBox="0 0 120 16">
            <path
              d="M3 11Q52 -1 116 6Q58 5 21 15"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </em>
        <Hearts />
      </div>
      <div className="clock">
        {clock.map((value, i) => (
          <div key={i}>
            <b>{now ? String(value).padStart(2, "0") : "–"}</b>
            <span>{["giờ", "phút", "giây"][i]}</span>
          </div>
        ))}
      </div>
      <button className="dateChip" onClick={settings} title="Đổi ngày bắt đầu">
        <CalendarHeart size={18} /> Từ ngày {formatDate(start)} <Pencil size={14} />
      </button>
    </div>
  );
}
export default function Cover({ book, settings }: { book: Book; settings: () => void }) {
  const counts = [
    book.entries.reduce((n, e) => n + e.photos.length, 0),
    book.entries.filter((e) => e.kind === "letters").length,
    book.entries.filter((e) => e.kind === "timeline").length + 1,
    new Set(book.entries.filter((e) => e.kind === "vietnam").map((e) => e.province)).size,
  ];
  const captions = [
    "Khoảnh khắc của đôi mình",
    "Gửi lời yêu thương",
    "Từng dấu mốc đáng nhớ",
    "Những nơi mình đã đến",
  ];
  const units = [" bức ảnh", " lá thư", " dấu mốc", " / 34 tỉnh, thành"];
  return (
    <main className="home">
      <section className="hero">
        <div className="painting" role="img" aria-label="Hai đứa bên hồ lúc hoàng hôn" />
        <div className="light" />
        <div className="petals" aria-hidden>
          {Array.from({ length: 7 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <div className="heroInner">
          <Counter start={book.start} settings={settings} />
        </div>
      </section>
      <section className="corners">
        <h2>
          <span />
          Góc nhỏ của chúng mình
          <span />
        </h2>
        <div className="cards">
          {kinds.map((kind, i) => (
            <a key={kind} href={"#" + kind} className={"paperCard " + kind}>
              <Art kind={kind} />
              <h3>{tabs[i + 1].name}</h3>
              <p>{counts[i] && (i !== 2 || counts[i] > 1) ? counts[i] + units[i] : captions[i]}</p>
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}
