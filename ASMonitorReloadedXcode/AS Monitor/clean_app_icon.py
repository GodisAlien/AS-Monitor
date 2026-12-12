"""Remove PNG eXIf chunks from the compiled macOS application icon."""
import struct
import sys
import zlib
from pathlib import Path

PNG = b"\x89PNG\r\n\x1a\n"


def clean_png(data):
    result = bytearray(PNG)
    offset = len(PNG)
    while offset < len(data):
        size, kind = struct.unpack_from(">I4s", data, offset)
        end = offset + 12 + size
        crc, = struct.unpack_from(">I", data, end - 4)
        if zlib.crc32(data[offset + 4:end - 4]) != crc:
            raise ValueError("Invalid PNG checksum")
        if kind != b"eXIf":
            result.extend(data[offset:end])
        if kind == b"IEND":
            if size or end != len(data):
                raise ValueError("Invalid PNG end")
            return bytes(result)
        offset = end
    raise ValueError("Missing PNG end")


def clean_icon(data):
    magic, size = struct.unpack_from(">4sI", data)
    if magic != b"icns" or size != len(data):
        raise ValueError("Invalid ICNS header")
    parts = bytearray()
    offset = 8
    while offset < len(data):
        kind, size = struct.unpack_from(">4sI", data, offset)
        if size < 8 or offset + size > len(data):
            raise ValueError("Invalid ICNS element size")
        payload = data[offset + 8:offset + size]
        if payload.startswith(PNG):
            payload = clean_png(payload)
        parts.extend(struct.pack(">4sI", kind, len(payload) + 8))
        parts.extend(payload)
        offset += size
    return struct.pack(">4sI", magic, len(parts) + 8) + parts


if __name__ == "__main__":
    icon = Path(sys.argv[1])
    original = icon.read_bytes()
    cleaned = clean_icon(original)
    if cleaned != original:
        icon.write_bytes(cleaned)
    if clean_icon(icon.read_bytes()) != cleaned:
        raise ValueError("ICNS verification failed")
