export const PRODUCT_STATUSES = ["pending", "approved", "rejected", "archived"];

// File extension -> the file type shown to buyers
export const EXTENSION_TO_TYPE = {
  zip: "ZIP",
  pdf: "PDF",
  psd: "PSD",
  ai: "AI",
  fig: "FIG",
  svg: "SVG",
  png: "PNG",
  jpg: "JPG",
  jpeg: "JPG",
  epub: "EPUB",
  mp4: "MP4",
  mp3: "MP3",
  ttf: "TTF",
  otf: "OTF",
};

export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_PREVIEWS = 5;
export const MAX_TAGS = 8;
export const MIN_PRICE = 0.5;
export const MAX_PRICE = 10000;

export function fileTypeFromName(name) {
  const text = String(name ?? "");
  const dot = text.lastIndexOf(".");
  if (dot < 0) return null;
  return EXTENSION_TO_TYPE[text.slice(dot + 1).toLowerCase()] ?? null;
}
