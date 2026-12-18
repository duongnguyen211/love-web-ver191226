export const MAX_MUSIC = 24 * 1024 * 1024;
export const audioTypes = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
} as const;
export type Track = {
  id: string;
  name: string;
  ext: keyof typeof audioTypes;
  size: number;
};
export const trackUrl = (track: Track) => "/api/music?id=" + encodeURIComponent(track.id);
