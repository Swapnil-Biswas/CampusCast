// Pictures from a found hackathon's listing. Some sites tell browsers not to show their images on other websites
// (Cross-Origin-Resource-Policy: same-origin), so they would only appear as a broken box. Those are skipped:
// CampusCast respects that rule instead of copying or relaying the picture.
export const NO_EMBED_HOSTS = ["hack4hack.com"];

export function foundImage(h) {
  const url = h?.details?.finder?.image;
  if (typeof url !== "string" || !/^https:\/\//.test(url)) return null;
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return null; }
  return NO_EMBED_HOSTS.some((d) => host === d || host.endsWith(`.${d}`)) ? null : url;
}
