"use client";
import { useState, useEffect } from "react";
import {
  Camera,
  CalendarHeart,
  Check,
  ChevronDown,
  Feather,
  Heart,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Art, tabs } from "./Cover";
import { fold, getShots, imageUrl, formatDate, type Kind, type Entry } from "@/lib/story";
import { regions, provinces, otherNames } from "@/lib/provinces";
import type { ViewProps, Actions } from "./BookApp";

function Intro({ kind, subtitle, create }: { kind: Kind; subtitle: string; create?: () => void }) {
  const labels = {
    gallery: "Thêm ảnh",
    letters: "Viết thư",
    timeline: "Thêm dấu mốc",
    vietnam: "Thêm chuyến đi",
  };
  const Icon = kind === "letters" ? Feather : kind === "gallery" ? Camera : Plus;
  return (
    <div className="intro">
      <div>
        <h1>{tabs.find((t) => t.id === kind)?.name}</h1>
        <p>{subtitle}</p>
      </div>
      {create && (
        <button className="primary" onClick={create}>
          <Icon size={20} />
          {labels[kind]}
        </button>
      )}
    </div>
  );
}
function Empty({ kind, title, desc }: { kind: Kind; title: string; desc: string }) {
  return (
    <div className="empty">
      <Art kind={kind} />
      <h2>{title}</h2>
      <p>{desc}</p>
    </div>
  );
}
export function Gallery({ book, actions }: ViewProps) {
  const [filter, choose] = useState("all"),
    [search, type] = useState("");
  const all = getShots(book.entries);
  const pics = all.filter(
    ({ entry: e, pic }) =>
      (filter === "all" || e.kind === filter) &&
      fold([e.title, e.province, e.body, pic.name, e.date, formatDate(e.date)].join(" ")).includes(
        fold(search.trim()),
      ),
  );
  return (
    <main className="page">
      <Intro
        kind="gallery"
        subtitle="Những khoảnh khắc mình muốn giữ mãi."
        create={() => actions.add("gallery")}
      />
      {!all.length ? (
        <Empty
          kind="gallery"
          title="Bức ảnh đầu tiên của chúng mình"
          desc="Chọn Thêm ảnh để lưu ảnh từ điện thoại hoặc máy tính. Ảnh trong dấu mốc và chuyến đi cũng sẽ hiện ở đây."
        />
      ) : (
        <>
          <div className="galleryFilters">
            <div className="filters">
              {[
                ["all", "Tất cả"],
                ["gallery", "Album"],
                ["timeline", "Dấu mốc"],
                ["vietnam", "Chuyến đi"],
              ].map(([id, label]) => (
                <button key={id} aria-pressed={id === filter} onClick={() => choose(id)}>
                  {label}
                </button>
              ))}
            </div>
            <SearchField value={search} set={type} label="Tìm ảnh, địa điểm…" />
          </div>
          {pics.length ? (
            <div className="gridPics">
              {pics.map(({ pic, entry }, i) => (
                <button className="snap" key={pic.id} onClick={() => actions.view(pics, i)}>
                  <img src={imageUrl({ entry, pic }, true)} alt={entry.title} loading="lazy" />
                  <div>
                    <h3>{entry.title}</h3>
                    <p>
                      {formatDate(entry.date)}
                      {entry.province ? " · " + entry.province : ""}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="noResults">Không có ảnh phù hợp.</p>
          )}
        </>
      )}
    </main>
  );
}
function SearchField({
  value,
  set,
  label,
}: {
  value: string;
  set: (val: string) => void;
  label: string;
}) {
  return (
    <label className="search">
      <Search size={19} />
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Letters({ book, actions }: ViewProps) {
  const letters = book.entries.filter((e) => e.kind === "letters");
  return (
    <main className="page">
      <Intro
        kind="letters"
        subtitle="Có những lời mình muốn viết riêng cho nhau."
        create={() => actions.add("letters")}
      />
      {!letters.length ? (
        <Empty
          kind="letters"
          title="Lá thư đầu tiên"
          desc="Viết vài dòng về hôm nay, để một ngày nào đó cả hai cùng đọc lại."
        />
      ) : (
        <div className="lettersGrid">
          {letters.map((e) => (
            <button className="envelope" key={e.id} onClick={() => actions.open(e)}>
              <div className="meta">
                <Mail size={21} />
                {formatDate(e.date)}
              </div>
              <h2>{e.title}</h2>
              <p>{e.body}</p>
              <div className="signature">
                {e.author || "Thương gửi"}
                <Heart fill="currentColor" size={17} />
              </div>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
function StoryCard({ entry: e, actions }: { entry: Entry; actions: Actions }) {
  const shots = getShots([e]);
  return (
    <article className="storyCard">
      <button onClick={() => actions.open(e)} className="storyBody">
        <span className="meta">
          <CalendarHeart size={17} />
          {formatDate(e.date)}
        </span>
        <h3>{e.title}</h3>
        {e.body && <p>{e.body}</p>}
      </button>
      <button
        className="editSmall"
        aria-label={"Chỉnh sửa " + e.title}
        onClick={() => actions.edit(e)}
      >
        <Pencil size={16} />
      </button>
      {shots.length > 0 && (
        <div className="miniPics">
          {shots.slice(0, 3).map((s, i) => (
            <button key={s.pic.id} onClick={() => actions.view(shots, i)}>
              <img src={imageUrl(s, true)} loading="lazy" alt={s.pic.name} />
              {i === 2 && shots.length > 3 && <span>+{shots.length - 3}</span>}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
export function Timeline({ book, actions, settings }: ViewProps & { settings: () => void }) {
  const [ascending, sort] = useState(false);
  const events = [
    ...book.entries.filter((e) => e.kind === "timeline"),
    { id: "begin", date: book.start } as Entry,
  ].sort((a, b) => a.date.localeCompare(b.date) * (ascending ? 1 : -1));
  return (
    <main className="page">
      <Intro
        kind="timeline"
        subtitle="Từ ngày đầu tiên đến những lần đầu cùng nhau."
        create={() => actions.add("timeline")}
      />
      {events.length > 1 && (
        <button className="order" onClick={() => sort(!ascending)}>
          {ascending ? "Cũ nhất trước" : "Mới nhất trước"} <ChevronDown size={17} />
        </button>
      )}
      <div className="journey">
        {events.map((e) => (
          <div key={e.id} className="moment">
            <span className="marker">
              <Heart fill="currentColor" size={16} />
            </span>
            {e.id === "begin" ? (
              <article className="storyCard firstEvent">
                <button className="storyBody" onClick={settings}>
                  <span className="meta">
                    <CalendarHeart size={17} />
                    {formatDate(e.date)}
                  </span>
                  <h3>Ngày mình yêu nhau</h3>
                  <p>Câu chuyện của chúng mình bắt đầu từ đây.</p>
                  <Art kind="timeline" />
                </button>
              </article>
            ) : (
              <StoryCard entry={e} actions={actions} />
            )}
          </div>
        ))}
      </div>
    </main>
  );
}

function Atlas({
  selected,
  visited,
  select,
}: {
  selected: string;
  visited: Set<string>;
  select: (name: string) => void;
}) {
  const [paths, setPaths] = useState<Record<string, string>>({});
  const [hover, setHover] = useState("");
  useEffect(() => {
    void import("@/lib/paths.json").then((m) => setPaths(m.default));
  }, []);
  return (
    <div className="atlas">
      <div className="mapKey">
        <span />
        Đã đến <span />
        Chưa đến
      </div>
      <svg
        viewBox="-10 -12 730 884"
        aria-label="Bản đồ kỷ niệm Việt Nam"
        role="img"
        onMouseLeave={() => setHover("")}
      >
        {paths.hanoi &&
          provinces.map((name) => (
            <g
              key={name}
              className={
                (visited.has(name) ? "visited " : "") +
                (selected === name || hover === name ? "picked" : "")
              }
              onClick={() => select(name)}
              onMouseEnter={() => setHover(name)}
              onMouseLeave={() => setHover("")}
            >
              <title>{name}</title>
              {regions[name].split(" ").map((id) => (
                <path key={id} d={paths[id]} />
              ))}
              {regions[name].includes(" ") &&
                regions[name]
                  .split(" ")
                  .map((id) => <path className="surface" key={"fill-" + id} d={paths[id]} />)}
            </g>
          ))}
        <text x="505" y="404">
          QĐ. Hoàng Sa
        </text>
        <text x="480" y="790">
          QĐ. Trường Sa
        </text>
      </svg>
      <div className="mapLabel">
        <MapPin size={17} />
        {hover || selected || "Chọn một tỉnh, thành"}
      </div>
    </div>
  );
}

export function Travel({ book, actions }: ViewProps) {
  const [selected, select] = useState(""),
    [search, type] = useState(""),
    [visitedOnly, setOnly] = useState(false);
  const trips = book.entries.filter((e) => e.kind === "vietnam");
  const visited = new Set(trips.map((e) => e.province));
  const matching = trips.filter((t) => t.province === selected);
  const term = fold(search).replace(/[^a-z0-9]/g, "");
  const list = provinces.filter(
    (p) =>
      (!visitedOnly || visited.has(p)) &&
      fold(p + regions[p] + (otherNames[p] || ""))
        .replace(/[^a-z0-9]/g, "")
        .includes(term),
  );
  function pick(p: string) {
    select(p);
    if (window.innerWidth < 810)
      requestAnimationFrame(() =>
        document.getElementById("province")?.scrollIntoView({ block: "start", behavior: "smooth" }),
      );
  }
  return (
    <main className="page travel">
      <Intro kind="vietnam" subtitle="Đánh dấu những nơi chúng mình đã cùng đi qua." />
      <div className="travelGrid">
        <Atlas selected={selected} visited={visited} select={pick} />
        <section id="province" className="places">
          <div className="progress">
            <b>
              {visited.size} / {provinces.length} tỉnh, thành
            </b>
            <div>
              <i style={{ width: (visited.size / provinces.length) * 100 + "%" }} />
            </div>
          </div>
          {selected ? (
            <div className="chosen">
              <button className="textButton" onClick={() => select("")}>
                <X size={17} /> Chọn nơi khác
              </button>
              <div className="chosenHead">
                <h2>{selected}</h2>
                <button className="primary" onClick={() => actions.add("vietnam", selected)}>
                  <Plus size={17} />
                  {matching.length ? "Thêm chuyến đi" : "Đánh dấu đã đến"}
                </button>
              </div>
              {!matching.length ? (
                <Empty
                  kind="vietnam"
                  title="Mình đến đây khi nào?"
                  desc="Chọn ngày, viết lại chuyến đi và thêm ảnh. Địa điểm sẽ được tô màu khi lưu."
                />
              ) : (
                matching.map((e) => <StoryCard key={e.id} entry={e} actions={actions} />)
              )}
            </div>
          ) : (
            <>
              <SearchField value={search} set={type} label="Tìm tỉnh, thành theo tên cũ hoặc mới" />
              <div className="filters">
                <button onClick={() => setOnly(false)} aria-pressed={!visitedOnly}>
                  Tất cả
                </button>
                <button onClick={() => setOnly(true)} aria-pressed={visitedOnly}>
                  Đã đến ({visited.size})
                </button>
              </div>
              <div className="provinceList">
                {list.map((p) => (
                  <button key={p} onClick={() => pick(p)} className={visited.has(p) ? "been" : ""}>
                    {visited.has(p) ? <Check size={17} /> : <MapPin size={16} />} {p}
                  </button>
                ))}
              </div>
              {!list.length && (
                <p className="noResults">
                  {visitedOnly && !visited.size
                    ? "Bạn chưa đánh dấu địa điểm nào."
                    : "Không tìm thấy tỉnh, thành phù hợp."}
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
