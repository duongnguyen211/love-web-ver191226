export const CHUNK = 3 * 1024 * 1024;
export const kinds = ["gallery", "letters", "timeline", "vietnam"] as const;
export type Kind = (typeof kinds)[number];
export type Picture = { id: string; name: string; key: string; type: string; size: number };
export type Entry = {
  id: string;
  kind: Kind;
  date: string;
  title: string;
  body: string;
  province: string;
  author: string;
  photos: Picture[];
  updated: number;
};
export type Book = { start: string; entries: Entry[] };
export type Shot = { entry: Entry; pic: Picture };
export const emptyBook: Book = { start: "", entries: [] };
export const MAX_PICTURES = 10,
  MAX_UPLOAD = 24 * 1024 * 1024,
  MAX_SINGLE = 12 * 1024 * 1024;
export const isoToday = (millis = Date.now()) =>
  new Date(millis + 7 * 3600_000).toISOString().slice(0, 10);
export const formatDate = (iso: string) => iso.split("-").reverse().join("/");
export const imageUrl = ({ entry, pic }: Shot, small = false) =>
  "/api/photo?entry=" + entry.id + "&id=" + pic.id + (small ? "&thumb=1" : "");
export const getShots = (entries: Entry[]) =>
  entries.flatMap((entry) => entry.photos.map((pic) => ({ entry, pic })));
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d");
export const slug = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const timeSince = (start: string, now: number) => {
  const seconds = Math.max(0, Math.floor((now - Date.parse(start + "T00:00:00+07:00")) / 1000));
  return [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
};
