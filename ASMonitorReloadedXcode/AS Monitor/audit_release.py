"""Inspect the final ZIP before extraction, signature verification and publication."""
import argparse
import os
from pathlib import Path, PurePosixPath
import pwd
import stat
from urllib.parse import unquote_to_bytes
from zipfile import ZipFile

from clean_app_icon import clean_icon

APP = "AS Monitor.app"
ICON = APP + "/Contents/Resources/AppIcon.icns"


def audit(archive, build_paths):
    user = pwd.getpwuid(os.getuid())
    markers = {"/users/", "/volumes/", "/tmp/", "/var/folders/", "/deriveddata/",
               "/build/intermediates.noindex/", user.pw_dir, *build_paths}
    # A generic service account can share its name with system library symbols.
    if user.pw_name != "root":
        markers.add(user.pw_name)
    markers.update(os.environ.get("AS_MONITOR_PRIVATE_TERMS", "").splitlines())
    needles = [m.encode().lower() for m in markers if m]
    with ZipFile(archive) as package:
        names = set()
        for item in package.infolist():
            name = PurePosixPath(item.filename)
            if (not name.parts or name.parts[0] != APP or ".." in name.parts
                    or name in names or stat.S_ISLNK(item.external_attr >> 16)):
                raise ValueError("Unexpected ZIP entry")
            names.add(name)
            if any(p.lower().endswith((".dsym", ".o", ".swiftmodule", ".ds_store"))
                   or p == "xcuserdata" for p in name.parts):
                raise ValueError("Development file in archive")
            data = package.read(item)  # validates the per-entry CRC
            for field in (item.filename.encode(), data, item.extra, item.comment, package.comment):
                normalized = unquote_to_bytes(field).replace(b"\0", b"").lower()
                if any(n in normalized for n in needles):
                    raise ValueError("Private name or build path in ZIP entry #" + str(len(names)))
            if item.filename == ICON and clean_icon(data) != data:
                raise ValueError("Compiled app icon contains EXIF")
        if PurePosixPath(ICON) not in names:
            raise ValueError("Missing compiled app icon")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("build_paths", nargs="*")
    args = parser.parse_args()
    audit(args.archive, args.build_paths)
