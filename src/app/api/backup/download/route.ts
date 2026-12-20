import { PassThrough } from "node:stream";
import { ZipArchive } from "archiver";
import { NextResponse } from "next/server";
import { authenticated } from "@/lib/api";
import { backupFiles, findBackup } from "@/lib/backupFiles";
import { check } from "@/lib/errors";

export const GET = authenticated(req => {
  const item = findBackup(req.nextUrl.searchParams.get("id"));
  check(item.filePath || item.targetDirectory, "No backup files available", 404);
  const { files } = backupFiles(item);
  check(files.length && files.every(file => file.exists), "Backup file or folder does not exist on disk", 404);
  check(item.status === "SUCCESS", "Backup did not complete", 409);
  const count = item.databases.length;
  const base = item.scheduleName || (count > 1 ? `multiple_${count}_dbs` : item.databases[0])
    || (files.length > 1 ? `multiple_${files.length}_folders` : files[0].name);
  const filename = base.replace(/[/\\?%*:|"<>\s]/g, "_") + "_backup_" + item.id + ".zip";

  const archive = new ZipArchive({ zlib: { level: 6 } });
  const output = new PassThrough();
  const fail = (error: Error) => output.destroy(error);
  archive.on("error", fail).on("warning", fail);
  const cancel = () => { output.destroy(); };
  req.signal.addEventListener("abort", cancel, { once: true });
  output.on("close", () => {
    req.signal.removeEventListener("abort", cancel);
    if (!output.readableEnded) {
      archive.unpipe(output);
      archive.abort();
    }
  });
  archive.pipe(output);
  for (const { file, name, folder } of files) {
    if (folder) {
      archive.append(Buffer.alloc(0), { name: name + "/" });
      archive.directory(file, name);
    } else {
      archive.file(file, { name });
    }
  }
  // Pull on demand so cancellation cannot enqueue buffered chunks into a closed controller.
  const chunks = output[Symbol.asyncIterator]();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const chunk = await chunks.next();
      if (controller.desiredSize === null || controller.desiredSize === 0) return;
      if (chunk.done) controller.close();
      else controller.enqueue(chunk.value);
    },
    cancel,
  });
  void archive.finalize().catch(fail);
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/zip", "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`,
    },
  });
});
