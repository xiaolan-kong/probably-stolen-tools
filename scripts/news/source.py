"""Public Steam feeds for Probably Stolen. No account, cookies or API key."""
import html
import http.client
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict

APP = 4348910
CLAN = '46226174'
CLAN_STEAM_ID = '103582791475747582'
FEED = 'steam_community_announcements'
STORE = f'https://store.steampowered.com/news/app/{APP}'
API = 'https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/'
EVENTS = 'https://store.steampowered.com/events/ajaxgetpartnereventspageable/'
PAGE_SIZE = 12
MAX_BYTES = 16 * 1024 * 1024


class DataError(ValueError):
    """The source or a saved snapshot fails the publication checks."""


def download(url, *, opener=urllib.request.urlopen, sleep=time.sleep):
    request = urllib.request.Request(url, headers={
        'User-Agent': 'ProbablyStolenTools/0.6 (+https://xiaolan-kong.github.io/probably-stolen-tools/)',
        'Accept-Encoding': 'identity',
    })
    for attempt in range(3):
        retry_after = 0
        try:
            with opener(request, timeout=24) as response:
                if response.status != 200:
                    raise DataError(f'HTTP {response.status} for {url}')
                data = response.read(MAX_BYTES + 1)
            if not data or len(data) > MAX_BYTES:
                raise DataError(f'Empty or oversized response from {url}')
            return data.decode('utf-8-sig')
        except urllib.error.HTTPError as error:
            if error.code not in (408, 429, 500, 502, 503, 504):
                raise
            wait = error.headers.get('Retry-After', '')
            if wait.isdecimal():
                retry_after = int(wait)
            if attempt == 2 or retry_after > 60:
                raise
        except (OSError, http.client.HTTPException):
            if attempt == 2:
                raise
        sleep(max(retry_after, 2 ** (attempt + 1)))


def request_json(endpoint, params, get):
    url = endpoint + '?' + urllib.parse.urlencode(params)
    payload = json.loads(get(url))
    if not isinstance(payload, dict):
        raise DataError(f'Invalid response at {endpoint}')
    return payload


def gid(value):
    # Keep all three identifiers as strings, including in browser code.
    if not isinstance(value, str) or not re.fullmatch(r'[1-9][0-9]{0,19}', value) or int(value) >= 2**64:
        raise DataError('Missing or malformed Steam identifier')
    return value


def stamp(value):
    if type(value) is not int or not 0 < value <= 4294967295:
        raise DataError('Invalid Steam timestamp')
    return value


def official(item):
    return (item.get('appid') == APP and item.get('feed_type') == 1
            and item.get('feedname') == FEED)


def news_feed(get, full, size=100):
    """The reported count is not a reliable end cursor. enddate may be inclusive."""
    found = {}
    end = None
    limit = size
    for _ in range(250):
        params = dict(appid=APP, count=limit, maxlength=0, feeds=FEED)
        if end is not None:
            params['enddate'] = end
        page = request_json(API, params, get)['appnews']
        items = page['newsitems']
        if page['appid'] != APP or not isinstance(items, list):
            raise DataError('Unexpected Steam news feed')
        for item in items:
            if official(item):
                key = gid(item['gid'])
                if key in found and any(found[key][k] != item[k] for k in ('title', 'date', 'contents')):
                    raise DataError(f'Conflicting Steam feed item {key}')
                found[key] = item
        if not full or len(items) < limit:
            break
        oldest = min(stamp(item['date']) for item in items)
        if end is not None and oldest > end:
            raise DataError('Steam news pagination moved forward')
        if oldest == end:
            if limit >= 1000:
                raise DataError('Too many simultaneous posts to establish a safe boundary')
            limit *= 2
        else:
            limit = size
        end = oldest
    else:
        raise DataError('Steam news pagination did not terminate')
    if not found:
        raise DataError('Steam returned no official announcement feed')
    return list(found.values())


def public_announcement(event):
    if event.get('appid') != APP or event.get('clan_steamid') != CLAN_STEAM_ID:
        return False
    if event['published'] != 1 or event['hidden'] or event['unlisted']:
        return False
    body = event['announcement_body']
    if body['clanid'] != CLAN or body['hidden'] or body['banned']:
        return False
    if gid(body['event_gid']) != gid(event['gid']):
        raise DataError('Event and announcement IDs disagree')
    gid(body['gid'])
    stamp(body['posttime'])
    if not body['headline'].strip() or not body['body'].strip():
        raise DataError(f"Missing announcement title or body {body['gid']}")
    return True


def event_pages(language, get, full):
    """Offset paging does not lose posts sharing a timestamp."""
    found = {}
    offset = 0
    stagnant = 0
    for _ in range(250):
        page = request_json(EVENTS, dict(clan_accountid=CLAN, appid=APP, count=PAGE_SIZE,
                                        l=language, offset=offset), get)
        if page.get('success') != 1:
            raise DataError(f'Steam rejected {language} announcement page {offset}')
        rows = page.get('events', [])
        if not isinstance(rows, list):
            raise DataError(f'Invalid Steam page {offset}')
        if not rows:
            break
        before = len(found)
        for event in rows:
            if not public_announcement(event):
                continue
            body = event['announcement_body']
            prior = found.get(body['gid'])
            if prior and any(prior['announcement_body'][k] != body[k]
                             for k in ('event_gid', 'posttime', 'language', 'headline', 'body')):
                raise DataError(f"Conflicting copies of announcement {body['gid']}")
            found[body['gid']] = event
        if not full:
            break
        stagnant = stagnant + 1 if before == len(found) else 0
        if stagnant > 1:
            raise DataError('Steam event pagination stopped advancing')
        offset += len(rows)
    else:
        raise DataError('Steam event pagination did not terminate')
    if not found:
        raise DataError(f'No official Steam events ({language})')
    return found


def check_center(events, language, get):
    """Check the public news hub independently of the pageable endpoint."""
    page = get(STORE + '?l=' + language)
    field = re.search(r'data-initialEvents="([^"]+)"', page, re.I)
    if not field:
        raise DataError('Steam news center did not supply its public index')
    listing = json.loads(html.unescape(field[1]))
    ids = {gid(doc['unique_id']) for doc in listing['documents']
           if doc['appid'] == APP and str(doc['clanid']) == CLAN}
    actual = {e['gid'] for e in events.values()}
    complete = listing.get('forwardComplete') and listing.get('backwardComplete')
    if not ids or not ids.issubset(actual) or (complete and ids != actual):
        raise DataError(f'{language} news hub and event archive disagree ({len(ids)}/{len(actual)})')
    for event in listing['events']:
        if not public_announcement(event):
            continue
        body = event['announcement_body']
        saved = events[body['gid']]['announcement_body']
        if any(saved[key] != body[key] for key in ('headline', 'body', 'language', 'posttime')):
            raise DataError(f"Steam news center changed during import: {body['gid']}")
    return len(ids)


def cover_image(event, language):
    meta = json.loads(event.get('jsondata') or '{}')
    covers = meta.get('localized_capsule_image') or []
    for slot in (language, 0):
        if len(covers) > slot and covers[slot]:
            name = covers[slot]
            if re.fullmatch(r'[0-9a-f]{40}\.(png|jpg|jpeg|webp|gif)', name):
                return f'https://clan.fastly.steamstatic.com/images/{CLAN}/{name}'
    return ''


def edition(body):
    return {'language': body['language'], 'title': body['headline'], 'body': body['body']}


def join_feeds(english, chinese, feed, full):
    """A player's display name or the word 'update' never qualifies a post."""
    if english.keys() != chinese.keys():
        raise DataError('Steam language feeds are incomplete or out of step')
    by_time = defaultdict(list)
    for item in feed:
        by_time[stamp(item['date'])].append(item)
    joined = []
    for posts in by_time.values():
        posts.sort(key=lambda p: int(p['gid']))
    for key in sorted(english, key=int):
        event = english[key]
        original = event['announcement_body']
        localized = chinese[key]['announcement_body']
        if any(original[k] != localized[k] for k in ('event_gid', 'posttime', 'gid')):
            raise DataError(f'Mismatched localization for {key}')
        posts = by_time[original['posttime']]
        match = next((entry for entry in posts if entry['title'] == original['headline']
                      and entry['contents'] == original['body']), None)
        if not match:
            raise DataError(f'No matching official Steam feed record for {key}')
        posts.remove(match)
        if type(event['event_type']) is not int or event['event_type'] != chinese[key]['event_type']:
            raise DataError(f'Invalid event type for {key}')
        record = {
            'id': key, 'event': event['gid'], 'feedId': match['gid'],
            'published': original['posttime'], 'type': event['event_type'],
            'author': match.get('author') or '', 'original': edition(original),
            'cover': cover_image(chinese[key], localized['language']),
        }
        if localized['language'] == 6:
            record['chinese'] = edition(localized)
        joined.append(record)
    if full and any(by_time.values()):
        raise DataError('Announcement feed contains additional posts missing from the archive')
    return joined


def validate_record(item):
    for key in ('id', 'event', 'feedId'):
        gid(item[key])
    stamp(item['published'])
    if type(item['type']) is not int or not isinstance(item['author'], str):
        raise DataError('Missing source information')
    if item.get('cover') and not re.fullmatch(
            rf'https://clan\.fastly\.steamstatic\.com/images/{CLAN}/[a-f0-9]{{40}}\.(png|jpg|jpeg|webp|gif)',
            item['cover']):
        raise DataError('Unknown cover URL')
    if 'chinese' in item and item['chinese']['language'] != 6:
        raise DataError('Chinese edition has no official language marker')
    for version in [item['original']] + ([item['chinese']] if 'chinese' in item else []):
        if (type(version['language']) is not int or not 0 <= version['language'] < 256
                or not version['title'].strip() or not version['body'].strip()):
            raise DataError('Incomplete localization')


def validate_items(items):
    if not isinstance(items, list) or not items:
        raise DataError('No announcements available')
    for item in items:
        validate_record(item)
    for key in ('id', 'event', 'feedId'):
        if len({item[key] for item in items}) != len(items):
            raise DataError(f'Duplicate {key} in Steam announcements')


def sort_key(item):
    return item['published'], int(item['id'])


def synchronize(previous, full=False, get=download):
    """Read an overlapping recent window. Escalate to full coverage after gaps."""
    old = {entry['id']: entry for entry in previous}
    full = full or not old
    feed = news_feed(get, full)
    english = event_pages('english', get, full)
    chinese = event_pages('schinese', get, full)
    if not full:
        # An unknown feed ID can sit at the exact same second as the last row.
        # Any new publication or a gap in either window warrants a full comparison.
        known = {entry['feedId']: entry['original'] for entry in previous}
        expected = {entry['id'] for entry in previous[:PAGE_SIZE]}
        feed_changed = any(item['gid'] not in known or
                           known[item['gid']]['body'] != item['contents'] or
                           known[item['gid']]['title'] != item['title'] for item in feed)
        if (feed_changed or len(feed) < min(100, len(previous))
                or english.keys() != expected or chinese.keys() != expected):
            return synchronize(previous, True, get)
    hub = {}
    if full:
        for language, records in [('english', english), ('schinese', chinese)]:
            hub[language] = check_center(records, language, get)
    recent = join_feeds(english, chinese, feed, full)
    incoming = {row['id']: row for row in recent}
    if full and old.keys() - incoming.keys():
        raise DataError('Historical announcements missing. Keeping the last complete archive.')
    for key in old.keys() & incoming.keys():
        if incoming[key]['event'] != old[key]['event']:
            raise DataError(f'Original event changed for announcement {key}')
        if 'chinese' in old[key] and 'chinese' not in incoming[key]:
            raise DataError(f'Official translation temporarily missing for {key}')
    merged = sorted((old | incoming).values(), key=sort_key, reverse=True)
    validate_items(merged)
    report = {
        'mode': 'full' if full else 'recent', 'checked': len(recent), 'center': hub,
        'added': sorted(incoming.keys() - old.keys()),
        'edited': sorted(k for k in incoming.keys() & old.keys() if incoming[k] != old[k]),
    }
    return merged, report
