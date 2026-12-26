import extractChunks from "png-chunks-extract";

export const IMAGE_EXTENSIONS = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
} as const;

export type ImageMime = keyof typeof IMAGE_EXTENSIONS;

function isPng(bytes: Buffer): boolean {
  if (bytes.length < 57 || bytes.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
      bytes.readUInt32BE(8) !== 13 || bytes.toString("latin1", 12, 16) !== "IHDR" ||
      !bytes.readUInt32BE(16) || !bytes.readUInt32BE(20)) return false;

  // png-chunks-extract 会按声明的块长分配内存。先确认所有块都在文件内，再校验 CRC。
  let hasData = false;
  for (let i = 33; i + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(i);
    const type = bytes.toString("latin1", i + 4, i + 8);
    if (type === "IDAT" && size > 0) hasData = true;
    if (type === "IEND") {
      if (!hasData || size !== 0 || i + 12 !== bytes.length || bytes.readUInt32BE(i + 8) !== 0xae426082) {
        return false;
      }
      try {
        extractChunks(bytes);
        return true;
      } catch {
        return false;
      }
    }
    i += 12 + size;
  }
  return false;
}

function isJpeg(bytes: Buffer): boolean {
  if (bytes.length < 12 || bytes.readUInt16BE(0) !== 0xffd8 ||
      bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return false;
  // 逐段跳过 JFIF、EXIF、量化表等，要求在扫描段之前存在有效的帧头。
  let hasFrame = false;
  let i = 2;
  while (i + 4 < bytes.length && bytes[i] === 0xff) {
    while (bytes[i] === 0xff) i++;
    if (i + 3 > bytes.length) return false;
    const marker = bytes[i++];
    const size = bytes.readUInt16BE(i);
    if (size < 2 || i + size > bytes.length - 2) return false;
    if (marker === 0xda) return hasFrame && size >= 6 && i + size < bytes.length - 2;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      hasFrame = size >= 8 && bytes.readUInt16BE(i + 5) > 0;
    }
    i += size;
  }
  return false;
}

/** 只检查文件容器，不解压像素，也不根据图片声明的尺寸分配内存。 */
export function matchesImageFormat(bytes: Buffer, mime: ImageMime): boolean {
  const length = bytes.length;
  switch (mime) {
    case "image/png":
      return isPng(bytes);
    case "image/jpeg":
      return isJpeg(bytes);
    case "image/gif":
      return length > 23 && /^GIF8[79]a$/.test(bytes.toString("latin1", 0, 6)) &&
        !!bytes.readUInt16LE(6) && !!bytes.readUInt16LE(8) &&
        bytes.includes(0x2c, 13) && bytes[length - 1] === 0x3b;
    case "image/webp": {
      if (length < 20 || bytes.toString("latin1", 0, 4) !== "RIFF" ||
          bytes.toString("latin1", 8, 12) !== "WEBP" || bytes.readUInt32LE(4) !== length - 8) {
        return false;
      }
      let hasData = false;
      let i = 12;
      while (i + 8 <= length) {
        const type = bytes.toString("latin1", i, i + 4);
        const size = bytes.readUInt32LE(i + 4);
        if (i + 8 + size > length) return false;
        if ((type === "VP8 " && size >= 10 && bytes.readUIntBE(i + 11, 3) === 0x9d012a) ||
            (type === "VP8L" && size >= 5 && bytes[i + 8] === 0x2f) ||
            (type === "ANMF" && size > 16)) hasData = true;
        i += 8 + size + (size % 2);
      }
      return hasData && i === length;
    }
  }
}
