"""Offline coverage for the snapshots that will actually be served by Pages."""
import hashlib
import json
import re
import sys
import unittest
from copy import deepcopy
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts/news'))
import render
from source import DataError


class NewsRenderTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dist = ROOT / 'dist'
        snapshot = json.loads((cls.dist / 'steam-news.json').read_bytes())
        cls.items = snapshot['items']
        cls.translations = json.loads((ROOT / 'scripts/news/translations.json').read_bytes())
        cls.home = (cls.dist / 'guides.html').read_text(encoding='utf8')
        cls.archive = (cls.dist / render.ARCHIVE).read_text(encoding='utf8')
        cls.paths = [f"steam-news-{i['id']}.html" for i in cls.items]

    def test_preview_and_archive_match_snapshot(self):
        new = self.home.split(render.START)[1].split(render.END)[0]
        self.assertIn(f'共 {len(self.items)} 篇', new)
        self.assertEqual(re.findall(r'class="mini-story" href="([^"]+)"', new), self.paths[:3])
        self.assertEqual(new.count('class="news-new"'), 1)
        self.assertIn('href="steam-news.html"', new)
        self.assertIn('id="technical"', self.home)
        self.assertIn('id="visual"', self.home)
        self.assertEqual(re.findall(r'href="([^"]+)" class="news-card"', self.archive), self.paths)
        self.assertEqual(self.archive.count('class="news-new"'), 1)
        self.assertIn('北京时间', self.archive)
        self.assertIn('最近同步', self.archive)
        self.assertIn('id="news-year"', self.archive)

    def test_all_editions_and_neighbors(self):
        search = re.findall(r'<template>(.*?)</template>', self.archive, re.S)
        self.assertEqual(len(search), len(self.paths))
        for idx, row in enumerate(self.items):
            with self.subTest(id=row['id']):
                page = (self.dist / self.paths[idx]).read_text(encoding='utf8')
                self.assertIn('data-page="guides"', page)
                self.assertIn('data-feedback', page)
                self.assertIn(render.pub_date(row, True), page)
                self.assertIn(render.STORE + '/view/' + row['event'], page)
                self.assertIn(render.classify(row), page)
                self.assertIn('href="steam-news.html"', page)
                self.assertIn('href="guides.html"', page)
                self.assertIn('class="news-rights"', page)
                self.assertNotRegex(page, r'(?i)<iframe|<object|<script(?! [^>]*src="assets/)')
                neighbors = re.search(r'<nav class="news-neighbors".*?</nav>', page, re.S)[0]
                self.assertEqual(re.findall(r'href="([^"]+)"', neighbors),
                                 [self.paths[i] for i in (idx + 1, idx - 1) if 0 <= i < len(self.paths)])
                main, label = render.choose_edition(row, self.translations)
                if 'chinese' in row:
                    self.assertEqual((label, main), ('官方中文', row['chinese']))
                self.assertIn(f'<strong>{label}</strong>', page)
                for edition in [row['original'], main]:
                    self.assertIn(escape(edition['title']), page)
                    self.assertIn(escape(edition['title']), search[idx])
                    _, _, text = render.render_body(edition['body'], 'en')
                    self.assertIn(escape(text), search[idx])
                if main != row['original']:
                    self.assertIn('data-show="en"', page)
                    self.assertIn('data-show="zh"', page)
                if row['cover']:
                    self.assertIn('src="' + row['cover'] + '"', self.archive)

    def test_revision_disables_obsolete_translation_until_new_official_chinese(self):
        row = deepcopy(self.items[0])
        row.pop('chinese', None)
        src = row['original']
        sha = hashlib.sha256((src['title'] + '\n' + src['body']).encode()).hexdigest()
        translations = {row['id']: {'title': '本站标题', 'body': '修复 10% & 1.2.3', 'sourceSHA256': sha}}
        translated = render.article_view(row, translations)
        self.assertEqual(translated['label'], '本站翻译')
        self.assertIn('10% & 1.2.3', translated['search'])
        self.assertIn('translation-note', translated['body'])
        src['body'] += ' updated'
        current = render.article_view(row, translations)
        self.assertEqual(current['label'], '官方原文')
        self.assertNotIn('本站标题', current['body'])
        self.assertNotIn('translation-note', current['body'])
        self.assertFalse(current['toggle'])
        row['chinese'] = {'language': 6, 'title': '官方措辞', 'body': '新官方版本'}
        official = render.article_view(row, translations)
        self.assertEqual(official['label'], '官方中文')
        self.assertEqual(official['file'], translated['file'])
        self.assertIn('新官方版本', official['body'])
        self.assertNotIn('本站标题', official['search'])

    def test_beijing_year_boundary_and_unknown_category(self):
        row = deepcopy(self.items[0])
        row.pop('chinese', None)
        row.update(id='18446744073709551615', type=888, published=1767196800)
        row['original'] = dict(title='Message', language=0, body='Text')
        self.assertEqual(render.classify(row), '其他公告')
        self.assertEqual(render.beijing(row['published'], True), '2026-01-01 00:00')
        late = dict(row, id='18446744073709551614', published=row['published'] - 1)
        pages = render.render_pages(self.home, [row, late], row['published'])
        for yr in (2025, 2026):
            self.assertIn(f'<option value="{yr}">', pages[render.ARCHIVE])
        for item in [late, row]:
            self.assertIn('steam-news-' + item['id'] + '.html', pages)
        self.assertIn('data-filter="其他公告"', pages[render.ARCHIVE])

    def test_untrusted_metadata_cannot_escape_or_replace_static_content(self):
        row = deepcopy(self.items[0])
        row.pop('chinese', None)
        bad = '</template><script>bad()</script><a href="javascript:alert(1)">'
        row['author'] = bad
        row['original']['title'] = bad
        row['original']['body'] = bad + 'Hello'
        for page in render.render_pages(self.home, [row], row['published']).values():
            self.assertNotIn('<script>bad()', page)
            self.assertNotIn(' href="javascript:', page)
        for invalid in ('../../index', '0', '18446744073709551616', 888):
            with self.assertRaises(DataError):
                render.article_view(dict(row, id=invalid), {})


if __name__ == '__main__':
    unittest.main()
