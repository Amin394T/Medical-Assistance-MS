import "server-only";

import { access, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const documentFolders = new Set(["FACT", "CERT", "DECL", "PEC", "VERI", "CLOT", "OUVE", "FILE", "COVE", "CLOS", "OPEN"]);
const safeFilename = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

type StoredFileOptions = {
  year: number;
  folder: string;
  filename: string;
  contents: Buffer | Uint8Array;
};

function getFilesRoot() {
  const configuredRoot = process.env.FILES_DIR?.trim();
  if (!configuredRoot) throw new Error("FILES_DIR must be configured to store medical files.");
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), configuredRoot);
}

function resolveStoredPath(relativePath: string) {
  const segments = relativePath.split("/");
  if (
    segments.length !== 3 ||
    !/^\d{4}$/.test(segments[0] ?? "") ||
    !documentFolders.has(segments[1] ?? "") ||
    !safeFilename.test(segments[2] ?? "")
  ) {
    throw new Error("The stored file path is invalid.");
  }
  const root = getFilesRoot();
  const absolutePath = path.resolve(/*turbopackIgnore: true*/ root, ...segments);
  if (!absolutePath.startsWith(`${root}${path.sep}`)) throw new Error("The stored file path is outside FILES_DIR.");
  return { root, absolutePath };
}

function toRelativePath(absolutePath: string) {
  const relativePath = path.relative(getFilesRoot(), absolutePath).split(path.sep).join("/");
  resolveStoredPath(relativePath);
  return relativePath;
}

function withNumberedSuffix(filename: string, suffix: string) {
  const extension = path.extname(filename);
  const basename = filename.slice(0, -extension.length);
  return `${basename}-${suffix}${extension}`;
}

async function fileExists(filePath: string) {
  try {
    await access(filePath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

async function nextAvailablePath(directory: string, filename: string) {
  let candidate = path.join(directory, filename);
  let sequence = 2;
  while (await fileExists(candidate)) {
    candidate = path.join(directory, withNumberedSuffix(filename, String(sequence)));
    sequence += 1;
  }
  return candidate;
}

async function nextArchivePath(absolutePath: string) {
  const directory = path.dirname(absolutePath);
  const filename = path.basename(absolutePath);
  const extension = path.extname(filename);
  const basename = filename.slice(0, -extension.length);
  const existingFiles = await readdir(directory);
  const archivePattern = new RegExp(`^${escapeRegExp(basename)}-old-(\\d+)${escapeRegExp(extension)}$`);
  const previousNumbers = existingFiles.flatMap((name) => {
    const match = archivePattern.exec(name);
    return match?.[1] ? [Number(match[1])] : [];
  });
  const nextNumber = Math.max(0, ...previousNumbers) + 1;
  return path.join(directory, withNumberedSuffix(filename, `old-${nextNumber}`));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function ensureSafeDirectory(absoluteDirectory: string, root: string) {
  await mkdir(absoluteDirectory, { recursive: true });
  const [realRoot, realDirectory] = await Promise.all([realpath(root), realpath(absoluteDirectory)]);
  if (!realDirectory.startsWith(`${realRoot}${path.sep}`)) throw new Error("The file directory is outside FILES_DIR.");
}

async function writeFileAt(options: StoredFileOptions) {
  if (!Number.isInteger(options.year) || options.year < 1900 || options.year > 9999) {
    throw new Error("The file year is invalid.");
  }
  if (!documentFolders.has(options.folder)) throw new Error("The file category is invalid.");
  if (!safeFilename.test(options.filename)) throw new Error("The filename is invalid.");

  const root = getFilesRoot();
  const directory = path.join(/*turbopackIgnore: true*/ root, String(options.year), options.folder);
  await ensureSafeDirectory(directory, root);
  const absolutePath = await nextAvailablePath(directory, options.filename);
  await writeFile(absolutePath, options.contents, { flag: "wx" });
  return toRelativePath(absolutePath);
}

export async function saveNewStoredFile(options: StoredFileOptions) {
  return writeFileAt(options);
}

export async function saveCertificateImageFile(options: {
  year: number;
  recordReference: number;
  certificateType: string;
  upload: File;
  previousPath?: string | null;
}) {
  if (options.upload.size === 0) throw new Error("The certificate image is empty.");
  if (options.upload.size > 3 * 1024 * 1024) throw new Error("Certificate images must be 3 MB or smaller.");

  const contents = Buffer.from(await options.upload.arrayBuffer());
  const isJpeg = options.upload.type === "image/jpeg" &&
    contents.length >= 3 && contents[0] === 0xff && contents[1] === 0xd8 && contents[2] === 0xff;
  const isPng = options.upload.type === "image/png" &&
    contents.length >= 8 &&
    contents.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!isJpeg && !isPng) throw new Error("Certificate files must be valid JPEG or PNG images.");

  const extension = isJpeg ? ".jpg" : ".png";
  const fileOptions = {
    year: options.year,
    folder: "CERT",
    filename: `CERT-${options.recordReference}-${options.certificateType}${extension}`,
    contents,
  };
  if (options.previousPath !== undefined) {
    return replaceStoredFile({ ...fileOptions, previousPath: options.previousPath });
  }
  const filePath = await saveNewStoredFile(fileOptions);
  return { filePath, rollback: () => discardStoredFile(filePath) };
}

export async function replaceStoredFile(options: StoredFileOptions & { previousPath: string | null }) {
  let archivedPath: string | null = null;
  let previousAbsolutePath: string | null = null;
  if (options.previousPath) {
    const resolved = resolveStoredPath(options.previousPath);
    previousAbsolutePath = resolved.absolutePath;
    if (await fileExists(previousAbsolutePath)) {
      archivedPath = await nextArchivePath(previousAbsolutePath);
      await rename(previousAbsolutePath, archivedPath);
    }
  }

  try {
    const filePath = await writeFileAt(options);
    let rolledBack = false;
    return {
      filePath,
      rollback: async () => {
        if (rolledBack) return;
        rolledBack = true;
        const { absolutePath: newAbsolutePath } = resolveStoredPath(filePath);
        await rm(newAbsolutePath, { force: true });
        if (archivedPath && previousAbsolutePath) await rename(archivedPath, previousAbsolutePath);
      },
    };
  } catch (error) {
    if (archivedPath && previousAbsolutePath) await rename(archivedPath, previousAbsolutePath);
    throw error;
  }
}

export async function discardStoredFile(relativePath: string) {
  const { absolutePath } = resolveStoredPath(relativePath);
  await rm(absolutePath, { force: true });
}

export async function readStoredFile(relativePath: string) {
  const { root, absolutePath } = resolveStoredPath(relativePath);
  const [realRoot, realFilePath] = await Promise.all([
    realpath(/*turbopackIgnore: true*/ root),
    realpath(/*turbopackIgnore: true*/ absolutePath),
  ]);
  if (!realFilePath.startsWith(`${realRoot}${path.sep}`)) throw new Error("The stored file is outside FILES_DIR.");
  return { contents: await readFile(realFilePath), filename: path.basename(realFilePath) };
}
