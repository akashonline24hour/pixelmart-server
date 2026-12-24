import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

let client;

function getClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase storage is not configured");

  client ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export const bucketName = () => process.env.SUPABASE_BUCKET || "products";
const bucket = () => getClient().storage.from(bucketName());

// A private storage key: <sellerId>/<random id>-<safe file name>
export function buildFileKey(sellerId, fileName) {
  const safeName = fileName
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .slice(-80);
  return `${sellerId}/${randomUUID()}-${safeName}`;
}

// A one-time link that lets the browser upload this exact file to the private bucket
export async function createUploadTarget(key) {
  const { data, error } = await bucket().createSignedUploadUrl(key);
  if (error) throw new Error(`Could not prepare the upload: ${error.message}`);
  return { path: data.path, token: data.token };
}

// The stored size in bytes, or null when the file is not there
export async function getStoredFileSize(key) {
  const slash = key.lastIndexOf("/");
  const folder = key.slice(0, slash);
  const name = key.slice(slash + 1);

  const { data, error } = await bucket().list(folder, {
    search: name,
    limit: 5,
  });
  if (error) throw new Error(`Could not check the file: ${error.message}`);

  const file = data?.find((entry) => entry.name === name);
  return file ? (file.metadata?.size ?? 0) : null;
}

// A short-lived download link. fileName is the name the browser saves the file as.
export async function createDownloadUrl(key, seconds = 60, fileName = true) {
  const { data, error } = await bucket().createSignedUrl(key, seconds, {
    download: fileName,
  });
  if (error)
    throw new Error(`Could not create the download link: ${error.message}`);
  return data.signedUrl;
}

export async function removeFile(key) {
  const { error } = await bucket().remove([key]);
  if (error) console.error("Could not remove file:", error.message);
}
