// Lost and found: the rules the form and the server actions share. Pure functions, so they are unit tested.
export const FOUND_KINDS = { lost: "Lost", found: "Found" };
export const FOUND_TABS = [["all", "All"], ["lost", "Lost"], ["found", "Found"], ["mine", "My posts"]];
export const PHOTO_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;
export const PHOTO_BUCKET = "found-photos";
export const NAME_MAX = 60;
export const DETAILS_MAX = 500;

// Anything that is not a known tab falls back to the board.
export function readTab(v) {
  return FOUND_TABS.some(([k]) => k === v) ? v : "all";
}

// The photo must sit in the poster's own folder with a plain file name: "<uid>/<digits>-<name>.<ext>".
const PHOTO_PATH = /^([0-9a-f-]{36})\/\d+-[A-Za-z0-9._-]{1,120}\.(jpg|png|webp)$/i;

export function validPhotoPath(path, uid) {
  const m = PHOTO_PATH.exec(String(path ?? ""));
  return !!m && !!uid && m[1].toLowerCase() === String(uid).toLowerCase() && path.length <= 200;
}

// Upload path for a photo. Only jpg, png and webp are allowed, and the file must be under the size limit.
export function photoPathFor(uid, file, now = Date.now(), rand = Math.random().toString(36).slice(2, 8)) {
  const ext = PHOTO_TYPES[file?.type];
  const base = String(file?.name || "photo").replace(/\.[^.]*$/, "").replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 40) || "photo";
  return `${uid}/${now}-${rand}-${base}.${ext}`;
}

export function checkPhoto(file) {
  if (!file) return { error: "Add a photo of the item." };
  if (!PHOTO_TYPES[file.type]) return { error: "The photo must be a JPG, PNG or WebP image." };
  if (file.size > PHOTO_MAX_BYTES) return { error: "The photo is larger than 3 MB." };
  return { ok: true };
}

// Trims and removes control characters (keeps line breaks in the details).
const clean = (v, keepBreaks = false) => {
  const s = String(v ?? "");
  return (keepBreaks ? s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "") : s.replace(/[\u0000-\u001f\u007f]/g, " ")).trim();
};

export function validateItem(input, uid) {
  const kind = input?.kind;
  if (!Object.hasOwn(FOUND_KINDS, kind)) return { error: "Choose Lost or Found." };
  const name = clean(input.name);
  const details = clean(input.details, true);
  const photoPath = String(input.photoPath ?? "").trim();
  if (name.length < 2 || name.length > NAME_MAX) return { error: `Name the item in 2 to ${NAME_MAX} characters.` };
  if (details.length < 5 || details.length > DETAILS_MAX) return { error: `Say where and when, in 5 to ${DETAILS_MAX} characters.` };
  if (!validPhotoPath(photoPath, uid)) return { error: "Add a photo of the item." };
  return { value: { kind, name, details, photo_path: photoPath } };
}

export const STATUSES = ["open", "returned"];
