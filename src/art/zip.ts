const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

export function crc32(bytes: Uint8Array) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export type ZipEntries = Record<string, string | Uint8Array>

interface PreparedEntry {
  nameBytes: Uint8Array
  data: Uint8Array
  crc: number
  offset: number
}

function utf8(text: string) {
  return new TextEncoder().encode(text)
}

function dosDateTime(date: Date) {
  const year = Math.max(1980, date.getFullYear())
  const time = ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | ((date.getSeconds() / 2) & 31)
  const day = (((year - 1980) & 127) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31)
  return { time: time & 0xffff, date: day & 0xffff }
}

export function writeZip(entries: ZipEntries): Uint8Array {
  const prepared: PreparedEntry[] = Object.keys(entries).map((rawName) => {
    const value = entries[rawName]
    const data = value instanceof Uint8Array ? value : utf8(value)
    return {
      nameBytes: utf8(String(rawName).replace(/\\/g, '/').replace(/^\/+/, '')),
      data,
      crc: crc32(data),
      offset: 0,
    }
  })
  const stamp = dosDateTime(new Date())
  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let offset = 0

  for (const file of prepared) {
    const header = new Uint8Array(30 + file.nameBytes.length)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x04034b50, true)
    view.setUint16(4, 20, true)
    view.setUint16(6, 0x0800, true)
    view.setUint16(8, 0, true)
    view.setUint16(10, stamp.time, true)
    view.setUint16(12, stamp.date, true)
    view.setUint32(14, file.crc, true)
    view.setUint32(18, file.data.length, true)
    view.setUint32(22, file.data.length, true)
    view.setUint16(26, file.nameBytes.length, true)
    view.setUint16(28, 0, true)
    header.set(file.nameBytes, 30)
    localParts.push(header, file.data)
    file.offset = offset
    offset += header.length + file.data.length
  }

  let centralSize = 0
  for (const file of prepared) {
    const header = new Uint8Array(46 + file.nameBytes.length)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x02014b50, true)
    view.setUint16(4, 20, true)
    view.setUint16(6, 20, true)
    view.setUint16(8, 0x0800, true)
    view.setUint16(10, 0, true)
    view.setUint16(12, stamp.time, true)
    view.setUint16(14, stamp.date, true)
    view.setUint32(16, file.crc, true)
    view.setUint32(20, file.data.length, true)
    view.setUint32(24, file.data.length, true)
    view.setUint16(28, file.nameBytes.length, true)
    view.setUint16(30, 0, true)
    view.setUint16(32, 0, true)
    view.setUint16(34, 0, true)
    view.setUint16(36, 0, true)
    view.setUint32(38, 0, true)
    view.setUint32(42, file.offset, true)
    header.set(file.nameBytes, 46)
    centralParts.push(header)
    centralSize += header.length
  }

  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(8, prepared.length, true)
  endView.setUint16(10, prepared.length, true)
  endView.setUint32(12, centralSize, true)
  endView.setUint32(16, offset, true)
  endView.setUint16(20, 0, true)

  const all = [...localParts, ...centralParts, end]
  const total = all.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let pos = 0
  for (const part of all) {
    out.set(part, pos)
    pos += part.length
  }
  return out
}

export interface ZipEntry {
  bytes: Uint8Array
  text: () => string
}

export type ZipFiles = Record<string, ZipEntry>

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('このブラウザは圧縮ZIPの展開に対応していません')
  }
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export async function readZip(buffer: ArrayBuffer | Uint8Array): Promise<ZipFiles> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = -1
  const min = Math.max(0, view.byteLength - 65557)
  for (let i = view.byteLength - 22; i >= min; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i
      break
    }
  }
  if (end < 0) throw new Error('ZIPの終端が見つかりません')
  const count = view.getUint16(end + 10, true)
  const centralOffset = view.getUint32(end + 16, true)
  const decoder = new TextDecoder()
  const pending: { name: string; method: number; data: Uint8Array }[] = []
  let pos = centralOffset
  for (let i = 0; i < count; i += 1) {
    if (view.getUint32(pos, true) !== 0x02014b50) break
    const method = view.getUint16(pos + 10, true)
    const compressedSize = view.getUint32(pos + 20, true)
    const nameLength = view.getUint16(pos + 28, true)
    const extraLength = view.getUint16(pos + 30, true)
    const commentLength = view.getUint16(pos + 32, true)
    const localOffset = view.getUint32(pos + 42, true)
    const name = decoder.decode(bytes.slice(pos + 46, pos + 46 + nameLength))
    const localNameLength = view.getUint16(localOffset + 26, true)
    const localExtraLength = view.getUint16(localOffset + 28, true)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    pending.push({ name, method, data: bytes.slice(dataStart, dataStart + compressedSize) })
    pos += 46 + nameLength + extraLength + commentLength
  }
  const contents = await Promise.all(
    pending.map((file) => {
      if (file.method === 0) return Promise.resolve(file.data)
      if (file.method === 8) return inflateRaw(file.data)
      throw new Error(`未対応のZIP圧縮方式です: ${file.method}`)
    })
  )
  const out: ZipFiles = {}
  pending.forEach((file, index) => {
    const entryBytes = contents[index]
    out[file.name] = {
      bytes: entryBytes,
      text: () => decoder.decode(entryBytes),
    }
  })
  return out
}
