// Google Drive folders for the Notes page. Each folder must be shared as "Anyone with the link can view".
// A year's folder shows when a student picks that year. The NPTL folder shows under "All".
export const DRIVE_FOLDERS = {
  1: { label: "1st year notes (Semester 1 and 2)", url: "https://drive.google.com/drive/folders/1grvJj407LvDX8ApC-V73cR5ntnpt3UoM" },
  2: { label: "2nd year notes (Semester 3 and 4)", url: "https://drive.google.com/drive/folders/1Twg-ab7IhZpP3wAhKY8u_GPi_domWwRz" },
  3: { label: "3rd year notes (Semester 5 and 6)", url: "https://drive.google.com/drive/folders/1RmCCipg9U7Yw1IgxU-mz1P4AehLwGfDi" },
  4: { label: "4th year notes (Semester 7 and 8)", url: "https://drive.google.com/drive/folders/11NyjiUbmlt-mjQ1zboa1GgPvtoxfK4hl" },
};

export const NPTL_FOLDER = { label: "NPTL course notes", url: "https://drive.google.com/drive/folders/1aotsKV503voElY4LZfnYeTFaMAninWbB" };

// The folders to show for the year a student picked (0 = All).
export function driveFolders(yr) {
  return yr ? [DRIVE_FOLDERS[yr]].filter(Boolean) : [NPTL_FOLDER];
}
