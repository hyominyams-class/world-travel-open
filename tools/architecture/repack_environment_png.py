"""Repack the PNG faces in Babylon .env files without changing RGBD or lighting data."""

import argparse
import copy
import hashlib
import io
import json
from pathlib import Path

from PIL import Image


MAGIC = bytes.fromhex("86168796f6d69636")
DIRECTORIES = ("assets/environment/architecture", "assets/egypt/environment")


def split_env(data):
    if not data.startswith(MAGIC):
        raise ValueError("Invalid Babylon environment signature")
    end = data.index(0, len(MAGIC))
    header = json.loads(data[len(MAGIC):end])
    if header["version"] != 2 or header["imageType"] != "image/png":
        raise ValueError("Only version 2 PNG environments are supported")
    return header, data[end + 1:]


def face_records(header):
    specular = header["specular"]["mipmaps"]
    width = header["width"]
    if width < 1 or width & (width - 1) or len(specular) != width.bit_length() * 6:
        raise ValueError("Invalid specular cube map layout")
    records = [(face, width >> (index // 6)) for index, face in enumerate(specular)]
    irradiance = (header.get("irradiance") or {}).get("irradianceTexture")
    if irradiance:
        if len(irradiance["faces"]) != 6:
            raise ValueError("Invalid irradiance cube map layout")
        records.extend((face, irradiance["size"]) for face in irradiance["faces"])
    return records


def rgba(payload, width):
    with Image.open(io.BytesIO(payload)) as image:
        if image.format != "PNG" or image.mode != "RGBA" or image.size != (width, width) or image.info:
            raise ValueError("Expected an unprofiled RGBA PNG cube face")
        return image.tobytes()


def repack(data):
    header, payload = split_env(data)
    new_header = copy.deepcopy(header)
    faces = face_records(new_header)
    encoded, pixels = [], hashlib.sha256()
    input_offset = output_offset = 0
    for record, width in faces:
        position, size = record["position"], record["length"]
        if position != input_offset or size <= 0 or position + size > len(payload):
            raise ValueError("Invalid or non-contiguous cube face range")
        original = payload[position:position + size]
        original_pixels = rgba(original, width)
        buf = io.BytesIO()
        Image.frombytes("RGBA", (width, width), original_pixels).save(buf, format="PNG", optimize=True)
        replacement = buf.getvalue()
        if rgba(replacement, width) != original_pixels:
            raise ValueError("RGBD sample changed")
        chosen = min(original, replacement, key=len)
        record.update(position=output_offset, length=len(chosen))
        encoded.append(chosen)
        pixels.update(original_pixels)
        input_offset += size
        output_offset += len(chosen)
    if input_offset != len(payload):
        raise ValueError("Unexpected data after the final cube face")
    content = MAGIC + json.dumps(new_header, separators=(",", ":"), ensure_ascii=True).encode("ascii") + b"\0"
    return content + b"".join(encoded), len(faces), pixels.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("build", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("report", type=Path)
    args = parser.parse_args()
    if args.build.resolve() == args.output.resolve():
        parser.error("The source and output directories must be different")
    rows = []
    for directory in DIRECTORIES:
        for source in sorted((args.build / directory).glob("*.env")):
            original = source.read_bytes()
            candidate, faces, texel_hash = repack(original)
            relative_path = source.relative_to(args.build)
            target = args.output / relative_path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(candidate)
            rows.append({
                "path": relative_path.as_posix(), "faces": faces, "rgbaSha256": texel_hash,
                "before": len(original), "after": len(candidate),
                "sourceSha256": hashlib.sha256(original).hexdigest(),
                "candidateSha256": hashlib.sha256(candidate).hexdigest(),
            })
    if not rows:
        parser.error("No source environment maps found")
    total = {key: sum(row[key] for row in rows) for key in ("before", "after", "faces")}
    report = {"scope": "Lossless PNG repacking with per-face decoded RGBA equality", "total": total, "rows": rows}
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n")
    print(f"{len(rows)} maps: {total['before']} → {total['after']} bytes")


if __name__ == "__main__":
    main()
