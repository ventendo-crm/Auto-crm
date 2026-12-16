import { Readable } from "node:stream";
import { crc32 } from "node:zlib";

/** Максимум ZIP32: один файл и весь архив меньше 4 ГБ, не больше 65535 записей. */
export const ZIP32_LIMIT = 0xffffffff;

export type ZipEntrySource = {
  name: string;
  size: number;
  open: () => Readable | Promise<Readable>;
};

type CentralRecord = {
  name: Buffer;
  crc: number;
  size: number;
  localOffset: number;
  time: number;
  date: number;
};

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
const DATA_DESCRIPTOR_SIGNATURE = 0x08074b50;
const UTF8_AND_DESCRIPTOR = 0x0808;

export function assertSafeZipPath(name: string): void {
  if (!name || name.length > 240 || name.includes("\\") || name.includes("\0")) {
    throw new Error("Недопустимый путь в архиве");
  }
  if (name.startsWith("/") || name.endsWith("/")) {
    throw new Error("Недопустимый путь в архиве");
  }
  const parts = name.split("/");
  if (parts.some((part) => part === "" || part === "." || part === "..")) {
    throw new Error("Недопустимый путь в архиве");
  }
}

function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.max(date.getFullYear(), 1980);
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, date: day };
}

function unsignedCrc(value: number): number {
  return value >>> 0;
}

/**
 * ZIP без сжатия. CRC пишется в data descriptor, поэтому файл можно отдать потоком
 * и не держать его целиком в памяти.
 */
/** Точный размер ZIP, который запишет createStoredZipStream. Нужен заголовку Content-Length. */
export function storedZipByteLength(entries: { name: string; size: number }[]): number {
  let total = 22;
  for (const entry of entries) {
    const nameLength = Buffer.byteLength(entry.name, "utf8");
    total += 30 + nameLength + entry.size + 16;
    total += 46 + nameLength;
  }
  return total;
}

export function createStoredZipStream(entries: ZipEntrySource[], createdAt = new Date()): Readable {
  if (entries.length > 0xffff) {
    throw new Error("В архиве больше 65535 файлов");
  }

  const seen = new Set<string>();
  for (const entry of entries) {
    assertSafeZipPath(entry.name);
    if (entry.size < 0 || entry.size >= ZIP32_LIMIT || !Number.isFinite(entry.size)) {
      throw new Error("Один из файлов больше 4 ГБ, такой архив пока не собирается");
    }
    if (seen.has(entry.name)) {
      throw new Error("В архиве повторяется путь файла");
    }
    seen.add(entry.name);
  }

  const { time, date } = dosDateTime(createdAt);

  async function* generate(): AsyncGenerator<Buffer> {
    const central: CentralRecord[] = [];
    let offset = 0;

    const emit = (chunk: Buffer): Buffer => {
      offset += chunk.length;
      if (offset >= ZIP32_LIMIT) {
        throw new Error("Архив больше 4 ГБ. Напишите, если нужна копия по частям");
      }
      return chunk;
    };

    for (const entry of entries) {
      const name = Buffer.from(entry.name, "utf8");
      if (name.length > 0xffff) {
        throw new Error("Слишком длинное имя файла в архиве");
      }

      const localOffset = offset;
      const local = Buffer.alloc(30);
      local.writeUInt32LE(LOCAL_SIGNATURE, 0);
      local.writeUInt16LE(20, 4);
      local.writeUInt16LE(UTF8_AND_DESCRIPTOR, 6);
      local.writeUInt16LE(0, 8);
      local.writeUInt16LE(time, 10);
      local.writeUInt16LE(date, 12);
      local.writeUInt16LE(name.length, 26);
      yield emit(local);
      yield emit(name);

      const source = await entry.open();
      let crc = 0;
      let seenBytes = 0;
      for await (const chunk of source) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        crc = unsignedCrc(crc32(buf, crc));
        seenBytes += buf.length;
        if (seenBytes > entry.size) {
          throw new Error(`Размер файла изменился во время копирования: ${entry.name}`);
        }
        yield emit(buf);
      }

      if (seenBytes !== entry.size) {
        throw new Error(`Размер файла изменился во время копирования: ${entry.name}`);
      }

      const descriptor = Buffer.alloc(16);
      descriptor.writeUInt32LE(DATA_DESCRIPTOR_SIGNATURE, 0);
      descriptor.writeUInt32LE(crc, 4);
      descriptor.writeUInt32LE(seenBytes, 8);
      descriptor.writeUInt32LE(seenBytes, 12);
      yield emit(descriptor);

      central.push({ name, crc, size: seenBytes, localOffset, time, date });
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const record of central) {
      const header = Buffer.alloc(46 + record.name.length);
      header.writeUInt32LE(CENTRAL_SIGNATURE, 0);
      header.writeUInt16LE(20, 4);
      header.writeUInt16LE(20, 6);
      header.writeUInt16LE(UTF8_AND_DESCRIPTOR, 8);
      header.writeUInt16LE(0, 10);
      header.writeUInt16LE(record.time, 12);
      header.writeUInt16LE(record.date, 14);
      header.writeUInt32LE(record.crc, 16);
      header.writeUInt32LE(record.size, 20);
      header.writeUInt32LE(record.size, 24);
      header.writeUInt16LE(record.name.length, 28);
      header.writeUInt32LE(record.localOffset, 42);
      record.name.copy(header, 46);
      centralSize += header.length;
      yield emit(header);
    }

    const end = Buffer.alloc(22);
    end.writeUInt32LE(END_SIGNATURE, 0);
    end.writeUInt16LE(central.length, 8);
    end.writeUInt16LE(central.length, 10);
    end.writeUInt32LE(centralSize, 12);
    end.writeUInt32LE(centralOffset, 16);
    yield emit(end);
  }

  return Readable.from(generate());
}

export async function readStoredZip(buffer: Buffer): Promise<Map<string, Buffer>> {
  if (buffer.length < 22 || buffer.readUInt32LE(buffer.length - 22) !== END_SIGNATURE) {
    throw new Error("Не архив ZIP");
  }

  const eocd = buffer.length - 22;
  const count = buffer.readUInt16LE(eocd + 8);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  const files = new Map<string, Buffer>();
  let cursor = centralOffset;

  for (let index = 0; index < count; index += 1) {
    if (buffer.readUInt32LE(cursor) !== CENTRAL_SIGNATURE) {
      throw new Error("Повреждён каталог ZIP");
    }
    const method = buffer.readUInt16LE(cursor + 10);
    const crc = buffer.readUInt32LE(cursor + 16);
    const size = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.toString("utf8", cursor + 46, cursor + 46 + nameLength);

    if (method !== 0) {
      throw new Error("Архив сжат, эта копия читает только файлы без сжатия");
    }
    if (buffer.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) {
      throw new Error("Повреждён заголовок файла в архиве");
    }

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const data = buffer.subarray(dataStart, dataStart + size);
    if (unsignedCrc(crc32(data)) !== crc) {
      throw new Error(`CRC не совпал: ${name}`);
    }

    files.set(name, Buffer.from(data));
    cursor += 46 + nameLength + extraLength + commentLength;
  }

  if (cursor !== centralOffset + centralSize) {
    throw new Error("Повреждён каталог ZIP");
  }

  return files;
}
