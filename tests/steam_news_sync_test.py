"""Offline Steam source, retry and GitHub Pages materialization tests."""
import copy
import html
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts' / 'news'))
import source
import sync

START = 1785000000
GUIDE = ('<!doctype html><title>攻略</title><main id="main">保留原攻略'
         '<!-- steam-news:start --><!-- steam-news:end --></main><footer>反馈</footer>')
PIN = '1' * 40
APPROVED = dict(GITHUB_REPOSITORY=sync.REPO, GITHUB_ACTIONS='true',
                GITHUB_SHA=PIN, GITHUB_REF='refs/heads/main', STEAM_NEWS_RELEASE=PIN)


class Steam:
    """Three independent response shapes. News enddate includes ties."""
    def __init__(self, count=14):
        self.feed = []
        self.events = {'english': [], 'schinese': []}
        self.requested = []
        self.live = None
        for n in range(count):
            self.post(n)

    def post(self, n, timestamp=None):
        date = timestamp or START + n
        title = f'Note {n}'
        text = f'[p]Test content {n}[/p]'
        event = str(17621231234567891000 + n * 2)
        self.feed.insert(0, dict(appid=source.APP, gid=str(11000000000000000 + n),
                                 feedname=source.FEED, feed_type=1, title=title,
                                 author='Studio', date=date, contents=text))
        for language in self.events:
            body = dict(gid=str(int(event) + 1), event_gid=event, clanid=source.CLAN, hidden=0,
                        banned=0, headline=title, body=text, language=0, posttime=date)
            self.events[language].insert(0, dict(gid=event, clan_steamid=source.CLAN_STEAM_ID,
                                                appid=source.APP, event_type=12, published=1,
                                                hidden=0, unlisted=0, announcement_body=body))

    def translate(self, index, text):
        record = self.events['schinese'][index]['announcement_body']
        record.update(language=6, headline='修复补丁', body=text)
        return record['gid']

    def get(self, url):
        self.requested.append(url)
        query = parse_qs(urlsplit(url).query)
        if url.startswith(sync.LIVE + '?check='):
            return self.live
        if url.startswith(source.API):
            end = int(query.get('enddate', ['4294967295'])[0])
            rows = [item for item in self.feed if item['date'] <= end]
            return json.dumps({'appnews': {'appid': source.APP, 'count': len(rows),
                                           'newsitems': rows[:int(query['count'][0])]}})
        events = self.events[query['l'][0]]
        if url.startswith(source.EVENTS):
            offset = int(query['offset'][0])
            page = events[offset:offset + int(query['count'][0])]
            return json.dumps({'success': 1, 'events': page} if page else {'success': 1})
        if url.startswith(source.STORE + '?'):
            docs = [dict(unique_id=row['gid'], clanid=source.CLAN, appid=source.APP) for row in events]
            listing = dict(documents=docs, events=events, forwardComplete=True, backwardComplete=True)
            return '<div data-initialEvents="' + html.escape(json.dumps(listing)) + '"></div>'
        raise AssertionError(url)


class FeedTests(unittest.TestCase):
    def test_community_identity_not_name_or_workshop_tag(self):
        steam = Steam(1)
        item = steam.feed[0]
        item['tags'] = ['workshop']
        self.assertTrue(source.official(item))
        for bad in ({'appid': 123}, {'feedname': 'SteamDB'}, {'feed_type': 0},
                    {'feedname': 'PCGamesN'}, {'feedname': 'workshop'}):
            self.assertFalse(source.official(item | bad))
        announcement = steam.events['english'][0]
        for bad in ({'appid': 42}, {'clan_steamid': '1'}, {'hidden': 1},
                    {'unlisted': 1}, {'published': 0}):
            self.assertFalse(source.public_announcement(announcement | bad))
        for bad in ({'banned': 1}, {'hidden': 1}, {'clanid': '1'}):
            body = announcement['announcement_body'] | bad
            self.assertFalse(source.public_announcement(announcement | {'announcement_body': body}))
        for key in ('001', '1/../foo', str(2**64), 12345):
            with self.assertRaises(source.DataError):
                source.gid(key)

    def test_inclusive_enddate_and_simultaneous_articles(self):
        steam = Steam(2)
        for i in range(2, 9):
            steam.post(i, START + 5)
        rows = source.news_feed(steam.get, True, size=3)
        self.assertEqual([row['gid'] for row in rows], [item['gid'] for item in steam.feed])
        self.assertTrue(any('enddate=' in u for u in steam.requested))
        self.assertEqual(len(source.synchronize([], get=steam.get)[0]), 9)

    def test_overlap_and_conflicting_duplicate(self):
        steam = Steam()
        rows = steam.events['english']
        rows.insert(12, copy.deepcopy(rows[11]))
        self.assertEqual(len(source.event_pages('english', steam.get, True)), 14)
        rows[12]['announcement_body']['body'] = 'Edited between calls'
        with self.assertRaises(source.DataError):
            source.event_pages('english', steam.get, True)

    def test_incremental_and_daily_history(self):
        steam = Steam()
        old, report = source.synchronize([], get=steam.get)
        self.assertEqual(report['center'], {'english': 14, 'schinese': 14})
        self.assertEqual(old[0]['id'], '17621231234567891027')
        latest = steam.translate(0, '新补简中')
        oldest = steam.translate(-1, '旧文更正')
        recent, report = source.synchronize(old, get=steam.get)
        self.assertEqual((report['mode'], report['checked'], report['edited']), ('recent', 12, [latest]))
        self.assertNotIn('chinese', recent[-1])
        full, report = source.synchronize(recent, True, steam.get)
        self.assertEqual(report['edited'], [oldest])
        self.assertEqual(full[-1]['chinese']['body'], '旧文更正')
        steam.translate(0, '已修订')
        updated, report = source.synchronize(full, get=steam.get)
        self.assertEqual(updated[0]['chinese']['body'], '已修订')
        self.assertEqual(report['edited'], [latest])
        steam.events['schinese'][0]['announcement_body']['language'] = 0
        with self.assertRaisesRegex(source.DataError, 'translation temporarily missing'):
            source.synchronize(updated, get=steam.get)

    def test_same_second_outside_window_is_not_missed(self):
        steam = Steam()
        old, _ = source.synchronize([], get=steam.get)
        steam.post(99, old[11]['published'])
        for rows in steam.events.values():
            rows.insert(12, rows.pop(0))
        new, report = source.synchronize(old, get=steam.get)
        self.assertEqual((len(new), report['mode'], len(report['added'])), (15, 'full', 1))
        self.assertEqual(report['added'], ['17621231234567891199'])

    def test_partial_pages_and_inconsistent_sources(self):
        steam = Steam()
        old, _ = source.synchronize([], get=steam.get)
        steam.events['schinese'].pop()
        with self.assertRaises(source.DataError):
            source.synchronize(old, True, steam.get)
        steam.events['english'].pop()
        steam.feed.pop()
        with self.assertRaisesRegex(source.DataError, 'Historical announcements missing'):
            source.synchronize(old, True, steam.get)
        steam = Steam(1)
        steam.feed[0]['contents'] = 'truncated'
        with self.assertRaisesRegex(source.DataError, 'No matching official'):
            source.synchronize([], True, steam.get)

    def test_throttle_and_timeout_retry(self):
        sleeps = []
        response = io.BytesIO(b'complete')
        response.status = 200
        limit = urllib.error.HTTPError(source.API, 429, 'rate limit', {'Retry-After': '8'}, None)
        cases = [limit, TimeoutError('timeout'), response]
        def request(*args, **kwargs):
            item = cases.pop(0)
            if isinstance(item, BaseException):
                raise item
            return item
        self.assertEqual(source.download(source.API, opener=request, sleep=sleeps.append), 'complete')
        self.assertEqual(sleeps, [8, 4])
        cases.extend([TimeoutError()] * 3)
        with self.assertRaises(TimeoutError):
            source.download(source.API, opener=request, sleep=sleeps.append)
        self.assertEqual(len(cases), 0)


class SiteTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.dist = self.root / 'dist'
        self.dist.mkdir()
        self.guide = self.dist / sync.GUIDES
        self.guide.write_bytes(GUIDE.encode())
        self.index = self.dist / 'index.html'
        self.index.write_bytes(b'approved calculator')
        self.archive = self.dist / sync.ARCHIVE
        self.steam = Steam()
        self.invoke()

    def invoke(self, *args):
        return sync.run(self.root, sync.options(list(args)), get=self.steam.get)

    def release(self):
        self.steam.live = self.archive.read_text('utf-8')
        manifest = self.root / sync.MANIFEST
        manifest.write_bytes(sync.encode({'version': '0.6.0', 'files': sync.hashes(self.dist)}))

    def test_no_change_preserves_every_byte(self):
        before = sync.hashes(self.root)
        for args in ([], ['--full'], ['--render'], ['--verify']):
            self.assertFalse(self.invoke(*args)['changed'])
        self.assertEqual(before, sync.hashes(self.root))

    def test_reject_source_failure_without_overwriting_anything(self):
        before = sync.hashes(self.root)
        for text in ('', '<html>fail</html>', '{}', '{"appnews":{"appid":4348910,"newsitems":[]}}'):
            with self.assertRaises((ValueError, KeyError)):
                sync.run(self.root, sync.options([]), get=lambda url: text)
        with self.assertRaises(TimeoutError):
            sync.run(self.root, sync.options([]), get=lambda url: (_ for _ in ()).throw(TimeoutError()))
        self.assertEqual(before, sync.hashes(self.root))

    def test_write_failure_rolls_back(self):
        self.steam.post(20)
        self.release()
        baseline = sync.hashes(self.root)
        real_replace = Path.replace
        def fail_at_manifest(path, target):
            if path.name == sync.MANIFEST:
                raise OSError('disk failure')
            return real_replace(path, target)
        with patch.dict(os.environ, APPROVED), patch.object(Path, 'replace', fail_at_manifest):
            with self.assertRaisesRegex(OSError, 'disk failure'):
                self.invoke('--production')
        self.assertEqual(sync.hashes(self.root), baseline)

    @patch.dict(os.environ, APPROVED)
    def test_production_changing_news_and_replaying_remote(self):
        self.release()
        before = sync.hashes(self.root)
        self.assertFalse(self.invoke('--production')['changed'])
        self.assertEqual(sync.hashes(self.root), before)
        self.steam.post(99)
        self.assertTrue(self.invoke('--production')['changed'])
        self.invoke('--verify')
        self.assertEqual(sync.static_guide(self.guide.read_bytes().decode()), sync.static_guide(GUIDE))
        self.assertEqual(self.index.read_bytes(), b'approved calculator')
        self.assertEqual(len(json.loads(self.archive.read_bytes())['items']), 15)
        self.steam.live = self.archive.read_text('utf-8')
        self.assertFalse(self.invoke('--production', '--full')['changed'])

    @patch.dict(os.environ, APPROVED)
    def test_refuse_unapproved_and_partial_updates(self):
        self.release()
        before = sync.hashes(self.root)
        with patch.dict(os.environ, {'STEAM_NEWS_RELEASE': '9' * 40}):
            with self.assertRaisesRegex(source.DataError, 'not the enabled'):
                self.invoke('--production')
        state = json.loads(self.steam.live)
        self.steam.live = json.dumps(state | {'base': 'different'})
        with self.assertRaisesRegex(source.DataError, 'baselines differ'):
            self.invoke('--production')
        self.steam.live = json.dumps(state | {'items': state['items'][1:]})
        with self.assertRaisesRegex(source.DataError, 'corrupted archive'):
            self.invoke('--production')
        self.assertEqual(sync.hashes(self.root), before)
        self.index.write_bytes(b'unapproved feature')
        with self.assertRaisesRegex(source.DataError, 'manifest mismatch'):
            self.invoke('--production')

    def test_forbid_unrelated_guide_edits(self):
        original = sync.render_pages
        def bad(*args):
            pages = original(*args)
            pages[sync.GUIDES] += 'injected after the guide'
            return pages
        with patch.object(sync, 'render_pages', bad):
            with self.assertRaisesRegex(source.DataError, 'unrelated guide content'):
                self.invoke('--render')


if __name__ == '__main__':
    unittest.main()
