export type TarArchiveEntry = {
  path: string;
  content: string | Buffer;
  mode?: number;
};

function writeString(buffer: Buffer, value: string, offset: number, length: number) {
  const encoded = Buffer.from(value);
  encoded.copy(buffer, offset, 0, Math.min(encoded.length, length));
}

function writeOctal(buffer: Buffer, value: number, offset: number, length: number) {
  const octal = value.toString(8).padStart(length - 1, "0");
  writeString(buffer, `${octal}\0`, offset, length);
}

function splitTarPath(path: string) {
  if (Buffer.byteLength(path) <= 100) {
    return {
      name: path,
      prefix: ""
    };
  }

  for (let index = path.length - 1; index >= 0; index -= 1) {
    if (path[index] !== "/") {
      continue;
    }

    const prefix = path.slice(0, index);
    const name = path.slice(index + 1);

    if (Buffer.byteLength(name) <= 100 && Buffer.byteLength(prefix) <= 155) {
      return { name, prefix };
    }
  }

  throw new Error(`Tar path is too long to encode: ${path}`);
}

function buildTarHeader(path: string, size: number, mode: number) {
  const header = Buffer.alloc(512, 0);
  const { name, prefix } = splitTarPath(path);

  writeString(header, name, 0, 100);
  writeOctal(header, mode, 100, 8);
  writeOctal(header, 0, 108, 8);
  writeOctal(header, 0, 116, 8);
  writeOctal(header, size, 124, 12);
  writeOctal(header, 0, 136, 12);
  writeString(header, "        ", 148, 8);
  writeString(header, "0", 156, 1);
  writeString(header, "ustar\0", 257, 6);
  writeString(header, "00", 263, 2);
  writeString(header, "open-model-hub", 265, 32);
  writeString(header, "open-model-hub", 297, 32);
  writeString(header, prefix, 345, 155);

  let checksum = 0;
  for (const byte of header) {
    checksum += byte;
  }

  const checksumValue = checksum.toString(8).padStart(6, "0");
  writeString(header, `${checksumValue}\0 `, 148, 8);

  return header;
}

export function buildTarArchive(entries: TarArchiveEntry[]) {
  const chunks: Buffer[] = [];

  for (const entry of entries) {
    const contentBuffer = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content, "utf8");
    const header = buildTarHeader(entry.path, contentBuffer.length, entry.mode ?? 0o644);
    chunks.push(header, contentBuffer);

    const remainder = contentBuffer.length % 512;
    if (remainder > 0) {
      chunks.push(Buffer.alloc(512 - remainder, 0));
    }
  }

  chunks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(chunks);
}
