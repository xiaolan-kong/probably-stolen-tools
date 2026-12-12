"""Build, compare or update the static Steam archive. Standard library only."""
import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

import source
from render import render_pages

ROOT = Path(__file__).resolve().parents[2]
REPO = 'xiaolan-kong/probably-stolen-tools'
ARCHIVE = 'steam-news.json'
LIVE = f'https://xiaolan-kong.github.io/probably-stolen-tools/{ARCHIVE}'
MANIFEST = 'release-manifest.json'
GUIDES = 'guides.html'
START = '<!-- steam-news:start -->'
END = '<!-- steam-news:end -->'
NEWS_PAGE = re.compile(r'steam-news(?:-[1-9]\d{0,19})?\.html')


def encode(value):
    # Never allow HTML tags in the raw data file, even if viewed as text/html.
    text = json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False)
    return (text.replace('<', r'\u003c').replace('>', r'\u003e') + '\n').encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def static_guide(page):
    if page.count(START) != 1 or page.count(END) != 1 or page.index(START) >= page.index(END):
        raise source.DataError('Missing or duplicated guide news region')
    return page.partition(START)[0] + START + END + page.partition(END)[2]


def hashes(dist):
    result = {}
    for file in sorted(dist.rglob('*')):
        if file.is_symlink():
            raise source.DataError('A release must not contain symbolic links')
        if file.is_file():
            result[file.relative_to(dist).as_posix()] = digest(file.read_bytes())
    return result


def baseline(files, guides):
    # Independent of new announcements, inclusive of all other static bytes.
    static = {name: value for name, value in files.items()
              if name != ARCHIVE and not NEWS_PAGE.fullmatch(name)}
    static[GUIDES] = digest(static_guide(guides).encode())
    return digest(json.dumps(static, sort_keys=True).encode())


def read_archive(text, expected_base=None):
    archive = json.loads(text)
    if archive['schema'] != 1 or archive['appId'] != source.APP or archive['clanId'] != source.CLAN:
        raise source.DataError('Incompatible Steam snapshot')
    if expected_base is not None and archive['base'] != expected_base:
        raise source.DataError('Published and approved site baselines differ')
    source.stamp(archive['syncedAt'])
    items = archive['items']
    source.validate_items(items)
    if sorted(items, key=source.sort_key, reverse=True) != items:
        raise source.DataError('Steam archive must be newest first')
    if digest(encode(items)) != archive['contentSHA256']:
        raise source.DataError('Incomplete or corrupted archive')
    return archive


def render(guides, items, timestamp, base):
    pages = render_pages(guides, items, timestamp)
    expected = {GUIDES, 'steam-news.html'} | {f"steam-news-{a['id']}.html" for a in items}
    if set(pages) != expected or any(not text.strip() for text in pages.values()):
        raise source.DataError('Renderer supplied missing, empty or unrelated pages')
    if static_guide(pages[GUIDES]) != static_guide(guides):
        raise source.DataError('The renderer modified unrelated guide content')
    files = {name: content.encode() for name, content in pages.items()}
    files[ARCHIVE] = encode({
        'schema': 1, 'appId': source.APP, 'clanId': source.CLAN,
        'syncedAt': timestamp, 'base': base, 'contentSHA256': digest(encode(items)), 'items': items,
    })
    return files


def assert_equal(files, generated):
    stale = [name for name, blob in generated.items() if digest(blob) != files.get(name)]
    stale.extend(k for k in files if NEWS_PAGE.fullmatch(k) and k not in generated)
    if stale:
        raise source.DataError(f'News differs from the archived source: {stale[:4]}')


def apply(root, changes):
    """Prepare everything first. Restore replaced files if an individual write fails."""
    with tempfile.TemporaryDirectory(dir=root, prefix='.steam-stage-') as folder:
        stage = Path(folder)
        previous = {}
        for file, data in changes.items():
            previous[file] = file.read_bytes() if file.exists() else None
            (stage / file.name).write_bytes(data)
        written = []
        try:
            for file in changes:
                (stage / file.name).replace(file)
                written.append(file)
        except BaseException:
            for file in reversed(written):
                if previous[file] is None:
                    file.unlink()
                else:
                    restore = stage / file.name
                    restore.write_bytes(previous[file])
                    restore.replace(file)
            raise


def live_archive(local, base, get, now):
    qualified = (os.getenv('GITHUB_ACTIONS') == 'true' and os.getenv('GITHUB_REPOSITORY') == REPO
                 and os.getenv('GITHUB_REF') == 'refs/heads/main')
    pinned = os.getenv('STEAM_NEWS_RELEASE', '')
    if not qualified or not re.fullmatch('[0-9a-f]{40}', pinned) or pinned != os.getenv('GITHUB_SHA'):
        raise source.DataError('This commit is not the enabled Steam news release')
    published = read_archive(get(f'{LIVE}?check={now}'), base)
    if published['syncedAt'] < local['syncedAt'] or published['syncedAt'] > now:
        raise source.DataError('Unexpected published snapshot timestamp')
    known = {item['id']: item['event'] for item in published['items']}
    if any(known.get(item['id']) != item['event'] for item in local['items']):
        raise source.DataError('Published snapshot is missing approved announcements')
    return published


def run(root, args, get=source.download):
    dist = root / 'dist'
    files = hashes(dist)
    guides = (dist / GUIDES).read_bytes().decode()
    base = baseline(files, guides)
    previous = None
    if ARCHIVE in files:
        previous = read_archive((dist / ARCHIVE).read_bytes())
    elif args.verify or args.render or args.production:
        raise source.DataError('An existing complete snapshot is required')

    manifest = root / MANIFEST
    if manifest.exists() and not (args.production or args.verify):
        raise source.DataError('Build in the source project. A release tree already has a manifest.')
    if args.production or args.verify and manifest.exists():
        approved = json.loads(manifest.read_bytes())
        if approved['files'] != files:
            raise source.DataError('Release manifest mismatch before synchronization')
    if args.production or args.verify:
        assert_equal(files, render(guides, previous['items'], previous['syncedAt'], base))
    if args.production:
        previous = live_archive(previous, base, get, int(time.time()))

    prior = previous['items'] if previous else []
    if args.render or args.verify:
        items = prior
        report = {'mode': 'verify' if args.verify else 'render'}
    else:
        items, report = source.synchronize(prior, args.full, get)

    changed = items != prior
    now = int(time.time())
    synced_at = now if changed else previous['syncedAt']
    report.update(total=len(items), officialChinese=sum('chinese' in row for row in items),
                  changed=changed, syncedAt=synced_at, checkedAt=now)
    if args.verify:
        return report

    generated = render(guides, items, synced_at, base)
    extra_pages = [k for k in files if NEWS_PAGE.fullmatch(k) and k not in generated]
    if extra_pages:
        raise source.DataError(f'Snapshot would orphan existing articles: {extra_pages[:4]}')
    changes = {dist / k: v for k, v in generated.items() if files.get(k) != digest(v)}
    if args.production and changes:
        # Preserve every approved non-news hash, including their original names.
        updated = dict(approved['files'])
        updated.update({f.name: digest(v) for f, v in changes.items()})
        approved['files'] = dict(sorted(updated.items()))
        changes[manifest] = encode(approved)
    if changes:
        if hashes(dist) != files:
            raise source.DataError('The site changed during the synchronization')
        apply(root, changes)
    report['filesWritten'] = len(changes)
    return report


def options(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--verify', action='store_true', help='Check generated pages offline')
    modes.add_argument('--render', action='store_true', help='Rebuild from local data offline')
    modes.add_argument('--production', action='store_true', help='Materialize the pinned GitHub Pages update')
    parser.add_argument('--full', action='store_true', help='Check the entire public history')
    args = parser.parse_args(argv)
    if args.full and (args.verify or args.render):
        parser.error('--full requires an online sync')
    return args


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='backslashreplace')
    sys.stderr.reconfigure(encoding='utf-8', errors='backslashreplace')
    args = options()
    try:
        report = run(ROOT, args)
    except Exception as exc:
        print(f'Steam sync failed ({type(exc).__name__}): {exc}', file=sys.stderr)
        return 1
    print(json.dumps(report, ensure_ascii=False))
    if args.production:
        if output := os.getenv('GITHUB_OUTPUT'):
            with open(output, 'a', encoding='utf-8') as file:
                file.write(f"changed={str(report['changed']).lower()}\n")
        if summary := os.getenv('GITHUB_STEP_SUMMARY'):
            with open(summary, 'a', encoding='utf-8') as file:
                when = datetime.fromtimestamp(report['checkedAt'], timezone.utc).isoformat()
                file.write(f"Steam {report['mode']} check at {when}. "
                           f"{report['checked']} checked, {report['total']} total, "
                           f"{len(report['added'])} added, {len(report['edited'])} revised.\n")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
