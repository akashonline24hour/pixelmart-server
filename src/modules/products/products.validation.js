import { clean } from "../../utils/text.js";
import {
  MAX_PREVIEWS,
  MAX_PRICE,
  MAX_TAGS,
  MIN_PRICE,
} from "./products.constants.js";

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

// "ui, kit , UI" becomes ["ui", "kit"]
function parseTags(value) {
  const list = Array.isArray(value) ? value : String(value ?? "").split(",");
  return [
    ...new Set(list.map((tag) => clean(tag).toLowerCase()).filter(Boolean)),
  ];
}

// Blank means "not provided" (null). A bad number becomes NaN.
function parseMoney(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) / 100 : NaN;
}

// Returns { errors, data }. Use data only when errors is empty.
export function validateProduct(body = {}, categoryNames = []) {
  const errors = [];

  const data = {
    name: clean(body.name),
    category: clean(body.category),
    shortDescription: clean(body.shortDescription),
    description: clean(body.description),
    thumbnail: clean(body.thumbnail),
    previewImages: (Array.isArray(body.previewImages) ? body.previewImages : [])
      .map(clean)
      .filter(Boolean),
    price: parseMoney(body.price),
    discountPrice: parseMoney(body.discountPrice),
    tags: parseTags(body.tags),
    fileKey: clean(body.fileKey),
  };

  if (data.name.length < 3 || data.name.length > 100)
    errors.push("Product name must be 3 to 100 characters");
  if (!categoryNames.includes(data.category))
    errors.push("Choose a valid category");
  if (data.shortDescription.length < 10 || data.shortDescription.length > 160)
    errors.push("Short description must be 10 to 160 characters");
  if (data.description.length < 30 || data.description.length > 5000)
    errors.push("Full description must be 30 to 5000 characters");
  if (!isHttpsUrl(data.thumbnail))
    errors.push("Thumbnail must be an image link starting with https://");

  if (data.previewImages.length < 1 || data.previewImages.length > MAX_PREVIEWS)
    errors.push(`Add 1 to ${MAX_PREVIEWS} preview images`);
  else if (!data.previewImages.every(isHttpsUrl))
    errors.push("Every preview image must be a link starting with https://");

  if (
    data.price === null ||
    Number.isNaN(data.price) ||
    data.price < MIN_PRICE ||
    data.price > MAX_PRICE
  )
    errors.push(
      `Regular price must be between $${MIN_PRICE} and $${MAX_PRICE}`,
    );

  if (data.discountPrice !== null) {
    if (
      Number.isNaN(data.discountPrice) ||
      data.discountPrice < MIN_PRICE ||
      (data.price !== null && data.discountPrice >= data.price)
    )
      errors.push(
        "Discount price must be at least $0.50 and lower than the regular price",
      );
  }

  if (data.tags.length < 1 || data.tags.length > MAX_TAGS)
    errors.push(`Add 1 to ${MAX_TAGS} tags`);
  else if (data.tags.some((tag) => tag.length < 2 || tag.length > 30))
    errors.push("Each tag must be 2 to 30 characters");

  if (
    !/^[\w-]{1,64}\/[\w.-]{1,200}$/.test(data.fileKey) ||
    data.fileKey.includes("..")
  )
    errors.push("Upload the product file first");

  return { errors, data };
}
