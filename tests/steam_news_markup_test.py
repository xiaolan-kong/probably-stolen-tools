"""Regression tests for the Steam BBCode and RSS HTML variants seen on App 4348910."""
from html.parser import HTMLParser
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts/news'))
from markup import render_body

IMAGE = '46226174/' + 'a' * 40 + '.gif'
IMAGE_URL = 'https://clan.fastly.steamstatic.com/images/' + IMAGE


class Links(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.tags = []
        self.urls = []
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        self.tags.append(tag)
        for name, value in attrs:
            if name in ('href', 'src'):
                self.urls.append(value)


class AnnouncementMarkupTests(unittest.TestCase):
    def test_headings_and_implicit_list_separators(self):
        raw = (r'[h1]更新[/h1][p][/p][h2][b]改动[/b][/h2]' '\n'
               '[list]\n[*]A & B\n[*]C[olist][*]甲[/*][*]乙[/olist]\n[/list]'
               r'[hr][/hr][h3]改动[/h3][quote]7% [i]后[/i] \[Poison][/quote]')
        markup, headings, plain = render_body(raw, 'zh')
        self.assertEqual(headings, [('zh-1', '更新'), ('zh-2', '改动'), ('zh-3', '改动')])
        self.assertIn('<h2 id="zh-1">更新</h2>', markup)
        self.assertIn('<h4 id="zh-3">改动</h4>', markup)
        self.assertIn('<ul><li>A &amp; B</li><li>C<ol><li>甲</li><li>乙</li></ol></li></ul>', markup)
        self.assertIn('<blockquote>7% <em>后</em> [Poison]</blockquote>', markup)
        self.assertIn('A & B', plain)
        self.assertNotIn('<p></p>', markup)
        self.assertEqual(markup.count('<hr>'), 1)

    def test_older_patch_log_labels(self):
        raw = '[p][b]新增[/b][/p][list][*]甲[/list][p][b]修正[/b][/p][list][*]乙[/list]'
        self.assertEqual(render_body(raw, 'zh')[1], [('zh-1', '新增'), ('zh-2', '修正')])

    def test_safe_bbcode_and_rss_media(self):
        bbcode = (f'[img src="{{STEAM_CLAN_IMAGE}}/{IMAGE}"][/img]'
                  '[previewyoutube="abcdefghijk;full"][/previewyoutube]'
                  '[url="https://example.com/?n=1&t=2"]read[/url][spoiler]正文[/spoiler]')
        rss = (f'<img src="{IMAGE_URL}" onerror="bad()">'
               '<div class="sharedFilePreviewYouTubeVideo" data-youtube="&quot;abcdefghijk">'
               '<iframe src="https://example.com/player">frame</iframe></div>'
               '<a href="https://example.com/?n=1&amp;t=2" onclick="bad()">read</a>'
               '<span class="bb_spoiler"><span>正文</span></span>')
        for source in (bbcode, rss):
            with self.subTest(source=source[:8]):
                markup, _, plain = render_body(source, 'en')
                self.assertEqual(Links(markup).urls, [
                    IMAGE_URL, IMAGE_URL, 'https://www.youtube.com/watch?v=abcdefghijk',
                    'https://example.com/?n=1&t=2'])
                self.assertIn('referrerpolicy="no-referrer"', markup)
                self.assertIn('<span class="news-spoiler">正文</span>', markup)
                self.assertNotIn('bad()', markup)
                self.assertEqual(plain, 'read正文')

    def test_html_formatting_and_escaped_text(self):
        raw = ('<div class="bb_h1">Title &amp; more</div><div class="bb_h2">Two</div>'
               '<p>&lt;abc&gt;<br>2.7.0</p><ol><li>first<li>second</ol>')
        markup, headings, plain = render_body(raw, 'en')
        self.assertEqual(headings, [('en-1', 'Title & more'), ('en-2', 'Two')])
        self.assertIn('Title & more', plain)
        self.assertIn('<p>&lt;abc&gt;<br>2.7.0</p>', markup)
        self.assertIn('<ol><li>first</li><li>second</li></ol>', markup)

    def test_disallowed_links_and_markup(self):
        source = (
            '[url="DISCORD"]保留名称[/url][url=javascript:alert(1)]文本[/url]'
            '<script>inject()</script><style>body{}</style><a href="data:text/html,x">data</a>'
            '<a href="javascript&#58;inject()">JS</a><svg><a href="https://evil.invalid">SVG</a></svg>'
            '[url=https://user@example.com/]user[/url][url=https://bad.invalid\\@host/]bad[/url]'
            '[dynamiclink href="http://example.com/"][/dynamiclink]'
            '<img src="https://example.com/track.gif" onload="inject()">'
            f'<img src="https://clan.fastly.steamstatic.com.evil.invalid/images/{IMAGE}">'
            '[previewyoutube="bad;full"][/previewyoutube]'
        )
        markup, _, plain = render_body(source, 'zh')
        self.assertIn('保留名称文本', plain)
        self.assertEqual(Links(markup).urls, [])
        self.assertNotRegex(markup, r'inject|<script|<svg|<style|<iframe|<img')
        with self.assertRaises(ValueError):
            render_body('x', '" onerror="bad()')
        with self.assertRaises(ValueError):
            render_body('[b]' * 100, 'zh')

    def test_dynamic_links_and_text_preservation(self):
        raw = ('[dynamiclink href="https://store.steampowered.com/app/4348910/"][/dynamiclink]'
               '[p]A' + ' ' * 30000 + 'B[/p]')
        markup, _, plain = render_body(raw, 'en')
        self.assertIn('class="news-dynamic"', markup)
        self.assertEqual(plain.split(), ['A', 'B'])

    def test_current_archive_if_available(self):
        archive = ROOT / 'dist/steam-news.json'
        if not archive.exists():
            self.skipTest('Archive not built yet')
        items = json.loads(archive.read_bytes())['items']
        for item in items:
            for edition in ('original', 'chinese'):
                if edition not in item:
                    continue
                with self.subTest(item=item['id'], edition=edition):
                    raw = item[edition]['body']
                    markup, headings, plain = render_body(raw, 'zh')
                    self.assertTrue(plain or '<img ' in markup or 'news-video' in markup)
                    self.assertTrue(all(f'id="{key}"' in markup for key, _ in headings))
                    self.assertTrue(all(url.startswith('https://') for url in Links(markup).urls))
                    self.assertNotRegex(markup, r'<(?:script|style|iframe|object|svg)\b')
                    self.assertNotRegex(plain, r'\[/?(?:h[123]|img|url|list|p|previewyoutube)\]')
                    if '[*]' in raw:
                        self.assertEqual(markup.count('<li>'), raw.count('[*]'))


if __name__ == '__main__':
    unittest.main()
