"""Extract only course videos and subtitles, preserving the numbered modules."""

import argparse
from pathlib import Path, PurePosixPath, PureWindowsPath
import os
import re
import shutil
import stat
import tempfile
import zipfile
from zlib import crc32


def catalog(archive):
    entries = {}
    paths = set()
    for entry in archive.infolist():
        path = PurePosixPath(entry.filename)
        if path.suffix.lower() not in {".mp4", ".srt", ".webm"}:
            continue
        if (path.is_absolute() or ".." in path.parts or "\\" in entry.filename
                or stat.S_ISLNK(entry.external_attr >> 16)):
            raise ValueError(f"Unexpected media path: {path}")
        if not re.match(r"^\d+\.", path.parent.name):
            raise ValueError(f"Expected a numbered course module: {path}")
        components = (path.parent.name, path.name)
        for component in components:
            if (PureWindowsPath(component).is_reserved() or re.search(r'[<>:"|?*\x00-\x1f]', component)
                    or component.rstrip(". ") != component):
                raise ValueError(f"Invalid course file name: {component}")
        target = Path(*components)
        if target.as_posix().casefold() in paths:
            raise ValueError(f"Ambiguous module/file: {target}")
        paths.add(target.as_posix().casefold())
        entries[target] = entry
    if not any(p.suffix.lower() in {".mp4", ".webm"} for p in entries):
        raise ValueError("The archive contains no video lessons.")
    return entries


def file_crc(path):
    result = 0
    with path.open("rb") as source:
        while chunk := source.read(1024 * 1024):
            result = crc32(chunk, result)
    return result


def extract(archive_path, destination):
    destination = destination.resolve()
    destination.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive_path) as archive:
        entries = catalog(archive)
        pending = []
        for subpath, entry in entries.items():
            target = destination / subpath
            if target.resolve() != target:
                raise ValueError(f"Unexpected link in course destination: {target}")
            if target.exists():
                if (not target.is_file() or target.stat().st_size != entry.file_size
                        or file_crc(target) != entry.CRC):
                    raise ValueError(f"Existing media differs from the archive: {target}")
            else:
                pending.append((target, entry))
        if sum(entry.file_size for _, entry in pending) > shutil.disk_usage(destination).free:
            raise ValueError("Insufficient space to extract the course media.")
        for target, entry in pending:
            target.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=target.parent, suffix=".part", delete=False) as tmp:
                temp_path = Path(tmp.name)
            try:
                with archive.open(entry) as source, temp_path.open("wb") as out:
                    shutil.copyfileobj(source, out, 1024 * 1024)
                # ZipFile checks the entry CRC at EOF, before publication.
                os.replace(temp_path, target)
            finally:
                temp_path.unlink(missing_ok=True)
        videos = sum(p.suffix.lower() != ".srt" for p in entries)
        subtitles = len(entries) - videos
        print(f"{videos} videos, {subtitles} subtitles, {len({p.parent for p in entries})} modules, "
              f"{sum(e.file_size for e in entries.values()):,} bytes. "
              f"Extracted {len(pending)} files into {destination}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    extract(args.archive, args.destination)
