#!/usr/bin/env python3
"""Content fingerprints for build inputs; paths and deletions matter, mtimes do not."""
import hashlib
import pathlib
import sys
import zipfile


def fingerprint(paths, archive_contents=False, relative_to=None):
    files = set()
    for value in paths:
        path = pathlib.Path(value)
        if path.is_dir():
            files.update(p for p in path.rglob('*') if p.is_file() and '.git' not in p.parts)
        else:
            if not path.is_file():
                raise FileNotFoundError(path)
            files.add(path)
    result = hashlib.sha256()
    for path in sorted(files):
        # A relative identity is path-independent: the same source at the same repo-relative location
        # (for example a shared dependency checkout) fingerprints identically across workdirs, so a
        # content key dedups instead of recompiling identical inputs. The absolute path is still the
        # default because some callers rely on path identity to distinguish same-named inputs.
        identity = str(path)
        if relative_to:
            for root in relative_to:
                root = pathlib.Path(root)
                try:
                    identity = str(path.relative_to(root))
                    break
                except ValueError:
                    continue
            else:
                identity = path.name
        result.update(identity.encode() + b'\0')
        content = hashlib.sha256()
        if archive_contents and path.suffix in ('.jar', '.zip', '.aar') and zipfile.is_zipfile(path):
            with zipfile.ZipFile(path) as archive:
                for entry in sorted(archive.infolist(), key=lambda entry: entry.filename):
                    if entry.is_dir():
                        continue
                    content.update(entry.filename.encode() + b'\0')
                    content.update(hashlib.sha256(archive.read(entry)).digest())
        else:
            with path.open('rb') as source:
                for block in iter(lambda: source.read(1024 * 1024), b''):
                    content.update(block)
        result.update(content.digest())
    return result.hexdigest()


if __name__ == '__main__':
    args = sys.argv[1:]
    normalized = bool(args and args[0] == '--archive-contents')
    print(fingerprint(args[1:] if normalized else args, archive_contents=normalized))
