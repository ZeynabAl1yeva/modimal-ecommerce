import { parentPort, workerData } from "node:worker_threads";
import { open } from "node:fs/promises";
import { createFile, Log } from "mp4box";
Log.setLogLevel("error");
const invalid = () => {
  throw new Error("Invalid MP4 structure");
};
const containers = new Set([
  "moov",
  "trak",
  "mdia",
  "minf",
  "stbl",
  "mvex",
  "moof",
  "traf",
  "mfra",
  "edts",
  "dinf",
]);
async function inspect(path) {
  const handle = await open(path, "r");
  try {
    const { size } = await handle.stat();
    let boxCount = 0,
      trackCount = 0,
      metadataBytes = 0;
    const mdats = [],
      tops = [];
    async function read(position, length) {
      if (
        !Number.isSafeInteger(position) ||
        position < 0 ||
        position + length > size
      )
        invalid();
      const buffer = Buffer.alloc(length);
      const result = await handle.read(buffer, 0, length, position);
      if (result.bytesRead !== length) invalid();
      return buffer;
    }
    async function boxes(start, end, depth = 0) {
      if (depth > 12) invalid();
      let position = start;
      while (position < end) {
        if (++boxCount > 10000 || end - position < 8) invalid();
        const head = await read(position, 8),
          type = head.toString("ascii", 4, 8);
        if (!/^[a-zA-Z0-9 ]{4}$/.test(type)) invalid();
        let length = head.readUInt32BE(0),
          header = 8;
        if (length === 1) {
          const extended = await read(position + 8, 8);
          const n = extended.readBigUInt64BE();
          if (n > BigInt(Number.MAX_SAFE_INTEGER)) invalid();
          length = Number(n);
          header = 16;
        }
        if (length === 0) {
          if (type !== "mdat") invalid();
          length = end - position;
        }
        if (length < header || position + length > end) invalid();
        const payload = position + header,
          bytes = length - header;
        if (depth === 0) {
          if (
            ![
              "ftyp",
              "moov",
              "moof",
              "mdat",
              "free",
              "skip",
              "wide",
              "sidx",
              "mfra",
              "styp",
            ].includes(type)
          )
            invalid();
          tops.push(type);
          if (type !== "mdat" && (metadataBytes += length) > 8 * 1024 * 1024)
            invalid();
          if (type === "mdat") mdats.push([payload, position + length]);
          if (["moov", "moof"].includes(type) && bytes > 8 * 1024 * 1024)
            invalid();
        }
        if (type === "ftyp") {
          if (position !== 0 || bytes < 8 || bytes > 1024 || bytes % 4)
            invalid();
          const data = await read(payload, bytes);
          const brands = [data.toString("ascii", 0, 4)];
          for (let i = 8; i < bytes; i += 4)
            brands.push(data.toString("ascii", i, i + 4));
          if (
            !brands.some((b) =>
              /^(isom|iso[2-9]|mp41|mp42|avc1|dash|cmfc|cmfs|msdh|msix|M4V )$/.test(
                b,
              ),
            )
          )
            invalid();
        }
        if (type === "trak" && ++trackCount > 8) invalid();
        if (
          [
            "stsz",
            "stz2",
            "stts",
            "ctts",
            "stsc",
            "stco",
            "co64",
            "stss",
            "trun",
          ].includes(type)
        ) {
          if (bytes < (type === "stsz" || type === "stz2" ? 12 : 8)) invalid();
          const data = await read(payload, Math.min(bytes, 12));
          const count = data.readUInt32BE(
            type === "stsz" || type === "stz2" ? 8 : 4,
          );
          if (count > 100000) invalid();
          const row = { stts: 8, ctts: 8, stsc: 12, stco: 4, co64: 8, stss: 4 }[
            type
          ];
          if (row && 8 + count * row > bytes) invalid();
          if (
            type === "stsz" &&
            data.readUInt32BE(4) === 0 &&
            12 + count * 4 > bytes
          )
            invalid();
          if (type === "stz2") {
            const bits = data[7];
            if (
              ![4, 8, 16].includes(bits) ||
              12 + Math.ceil((count * bits) / 8) > bytes
            )
              invalid();
          }
          if (type === "trun") {
            const flags = data.readUInt32BE(0) & 0xffffff;
            const rowBytes =
              [0x100, 0x200, 0x400, 0x800].filter((f) => flags & f).length * 4;
            if (
              8 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0) + count * rowBytes >
              bytes
            )
              invalid();
          }
        }
        if (containers.has(type))
          await boxes(payload, position + length, depth + 1);
        position += length;
      }
      if (position !== end) invalid();
    }
    await boxes(0, size);
    if (
      tops[0] !== "ftyp" ||
      tops.filter((t) => t === "ftyp").length !== 1 ||
      tops.filter((t) => t === "moov").length !== 1 ||
      !mdats.length
    )
      invalid();
    const file = createFile(false);
    let parserError = false;
    file.onError = () => {
      parserError = true;
    };
    for (let position = 0; position < size;) {
      const buffer = await read(
        position,
        Math.min(1024 * 1024, size - position),
      );
      const chunk = buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength,
      );
      chunk.fileStart = position;
      file.appendBuffer(chunk);
      position += buffer.length;
      if (parserError) invalid();
    }
    file.flush();
    if (parserError) invalid();
    const info = file.getInfo();
    if (!info?.tracks?.length || info.tracks.length > 8) invalid();
    const videos = info.tracks.filter((t) => t.type === "video");
    if (
      !videos.length ||
      info.tracks.some((t) =>
        t.type === "video"
          ? !/^avc[13]\./.test(t.codec)
          : t.type !== "audio" || t.codec !== "mp4a.40.2",
      )
    )
      throw new Error("Use H.264 video with optional AAC-LC audio in MP4");
    let duration = 0,
      nalCount = 0,
      hasSlice = false;
    for (const track of info.tracks) {
      const samples = file.getTrackSamplesInfo(track.id);
      if (
        !samples?.length ||
        samples.length > 100000 ||
        !Number.isFinite(track.timescale) ||
        track.timescale <= 0
      )
        invalid();
      for (const sample of samples) {
        if (
          !Number.isSafeInteger(sample.offset) ||
          !Number.isSafeInteger(sample.size) ||
          sample.size <= 0 ||
          !mdats.some(
            ([a, b]) => sample.offset >= a && sample.offset + sample.size <= b,
          ) ||
          !Number.isFinite(sample.duration) ||
          sample.duration <= 0
        )
          invalid();
        duration = Math.max(
          duration,
          (sample.dts + sample.duration) / track.timescale,
        );
        if (track.type !== "video") continue;
        const config = sample.description?.avcC,
          nalBytes = (config?.lengthSizeMinusOne ?? -1) + 1;
        if (
          ![1, 2, 4].includes(nalBytes) ||
          !config.SPS?.length ||
          !config.PPS?.length
        )
          invalid();
        let position = sample.offset,
          end = position + sample.size;
        while (position < end) {
          if (++nalCount > 200000 || position + nalBytes + 1 > end) invalid();
          const prefix = await read(position, nalBytes + 1);
          const length = prefix.readUIntBE(0, nalBytes),
            type = prefix[nalBytes] & 31;
          if (
            !length ||
            position + nalBytes + length > end ||
            prefix[nalBytes] & 128 ||
            type < 1 ||
            type > 23
          )
            invalid();
          if (type === 1 || type === 5) hasSlice = true;
          position += nalBytes + length;
        }
        if (position !== end) invalid();
      }
    }
    if (!hasSlice || !Number.isFinite(duration) || duration <= 0) invalid();
    const first = videos[0];
    if (!first.video?.width || !first.video?.height) invalid();
    return {
      duration,
      width: first.video.width,
      height: first.video.height,
      codecs: info.tracks.map((t) => t.codec),
    };
  } finally {
    await handle.close();
  }
}
try {
  parentPort.postMessage({ data: await inspect(workerData.path) });
} catch (error) {
  parentPort.postMessage({
    error:
      error.message === "Use H.264 video with optional AAC-LC audio in MP4"
        ? error.message
        : "Invalid or corrupted MP4 file",
  });
}
