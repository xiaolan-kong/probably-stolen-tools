"""Turn Steam announcement BBCode and feed HTML into inert, searchable markup."""
from dataclasses import dataclass, field
from html import escape
from html.parser import HTMLParser
import re
from urllib.parse import urlsplit


BB_TOKEN = re.compile(r'\\\[|\[(/?)(\*|[a-zA-Z][a-zA-Z0-9_-]*)([ =][^\[\]\n]*)?\]')
BB_TAGS = {
    'list': 'ul', 'olist': 'ol', '*': 'li', 'b': 'strong', 'i': 'em',
    'u': 'u', 'strike': 's', 'quote': 'blockquote', 'spoiler': 'spoiler',
    'url': 'a', 'img': 'img', 'dynamiclink': 'dynamic', 'previewyoutube': 'youtube',
    'code': 'code', 'p': 'p', 'hr': 'hr', 'h1': 'h2', 'h2': 'h3', 'h3': 'h4',
}
HTML_TAGS = {
    **{key: BB_TAGS[key] for key in ('p', 'b', 'i', 'u', 'h1', 'h2', 'h3', 'hr', 'img')},
    **{key: key for key in ('a', 'ol', 'ul', 'li', 'br', 's', 'em', 'strong', 'blockquote', 'code', 'pre')},
    'del': 's', 'div': 'div', 'span': 'span', 'h4': 'h5', 'h5': 'h6', 'h6': 'h6',
}
STEAM_CLASSES = {
    'bb_h1': 'h2', 'bb_h2': 'h3', 'bb_h3': 'h4', 'bb_spoiler': 'spoiler',
    'bb_quote': 'blockquote', 'sharedFilePreviewYouTubeVideo': 'youtube',
}
SKIP_CONTENT = {'style', 'script', 'iframe', 'object', 'svg', 'math', 'template', 'noscript'}
HEADINGS = {'h2', 'h3', 'h4', 'h5', 'h6'}
BLOCK = HEADINGS | {'p', 'li', 'ol', 'ul', 'div', 'blockquote', 'pre'}
OUTBOUND = 'target="_blank" rel="noopener noreferrer"'


def https_url(value):
    value = value.strip()
    if re.search(r'[\s\\<>"\x00-\x1f\x7f]', value):
        return ''
    try:
        url = urlsplit(value)
        if (url.scheme == 'https' and url.hostname and url.username is None
                and url.password is None and url.port in (443, None)):
            return value
    except ValueError:
        pass
    return ''


def steam_image(value):
    # Rebuild the URL from its public clan path. Do not relay arbitrary image hosts.
    path = re.fullmatch(
        r'(?:\{STEAM_CLAN_IMAGE\}|https://clan(?:\.(?:fastly|akamai|cloudflare))?\.steamstatic\.com/images)'
        r'/([0-9]+/[a-fA-F0-9]{40}\.(?:gif|png|jpe?g|webp))', value.strip())
    return 'https://clan.fastly.steamstatic.com/images/' + path[1] if path else ''


@dataclass
class Node:
    kind: str
    token: str = ''
    value: str = ''
    children: list = field(default_factory=list)


class SteamParser(HTMLParser):
    """Use the same small tree for RSS and BBCode. Never emit source tags or attributes."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = [Node('root')]
        self.skip = []

    def finish(self, token):
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].token == token:
                del self.stack[index:]
                return

    def begin(self, token, kind, value=''):
        if kind == 'li':
            # Older announcements use [*] as a separator with no closing [/*].
            for index in range(len(self.stack) - 1, 0, -1):
                if self.stack[index].kind in ('ul', 'ol'):
                    del self.stack[index + 1:]
                    break
        if len(self.stack) > 80:
            raise ValueError('Announcement nesting is too deep')
        node = Node(kind, token, value)
        self.stack[-1].children.append(node)
        if kind not in ('hr', 'br', 'youtube') and not (kind == 'img' and (value or token == '<img')):
            self.stack.append(node)

    def handle_starttag(self, tag, attrs):
        if tag in SKIP_CONTENT:
            self.skip.append(tag)
        if self.skip or tag not in HTML_TAGS:
            return
        options = dict(attrs)
        kind = HTML_TAGS[tag]
        if tag in ('div', 'span'):
            for name in (options.get('class') or '').split():
                if name in STEAM_CLASSES:
                    kind = STEAM_CLASSES[name]
                    break
        value = ''
        if kind == 'youtube':
            value = (options.get('data-youtube') or '').strip('"')
        elif kind == 'img':
            value = options.get('src') or ''
        elif kind == 'a':
            value = options.get('href') or ''
        self.begin('<' + tag, kind, value)

    def handle_endtag(self, tag):
        if self.skip:
            if tag == self.skip[-1]:
                self.skip.pop()
            return
        self.finish('<' + tag)

    def handle_data(self, data):
        if self.skip:
            return
        parts = self.stack[-1].children
        start = 0
        for match in BB_TOKEN.finditer(data):
            if start < match.start():
                parts.append(data[start:match.start()])
            start = match.end()
            if match[0] == r'\[':
                parts.append('[')
                continue
            tag = match[2].lower()
            if tag not in BB_TAGS:
                continue
            if match[1]:
                self.finish('[' + tag)
            else:
                value = re.sub(r'^\s*(?:(?:href|src)\s*)?=\s*', '', match[3] or '', flags=re.I)
                self.begin('[' + tag, BB_TAGS[tag], value.strip('"\''))
            parts = self.stack[-1].children
        if data[start:]:
            parts.append(data[start:])


def mark_legacy_sections(children):
    # Older release notes use [p][b]Title[/b][/p] before each list.
    blocks = [child for child in children if isinstance(child, Node)]
    if any(block.kind in HEADINGS for block in blocks):
        return
    labels = []
    for block, following in zip(blocks, blocks[1:]):
        if block.kind != 'p' or following.kind not in ('ul', 'ol') or len(block.children) != 1:
            continue
        child = block.children[0]
        if isinstance(child, Node) and child.kind == 'strong':
            labels.append(block)
    if len(labels) >= 2:
        for block in labels:
            block.kind = 'h3'


def render_body(raw: str, prefix: str) -> tuple[str, list[tuple[str, str]], str]:
    """Return safe HTML, unique section anchors and visible full text for search."""
    if not re.fullmatch(r'[a-z][a-z0-9-]*', prefix):
        raise ValueError('Invalid section prefix')
    parser = SteamParser()
    parser.feed(raw.replace('\r\n', '\n').replace('\r', '\n'))
    parser.close()
    mark_legacy_sections(parser.stack[0].children)
    headings = []

    def render(node, in_link=False):
        kind = node.kind
        if kind in ('br', 'hr'):
            return f'<{kind}>', '\n'
        if kind == 'youtube':
            video = node.value.partition(';')[0]
            if not in_link and re.fullmatch(r'[-_a-zA-Z0-9]{11}', video):
                return (f'<a class="news-video" href="https://www.youtube.com/watch?v={video}" '
                        f'{OUTBOUND}>在 YouTube 观看视频 ↗</a>', '\n')
            return '', ''
        content, text = [], []
        for child in node.children:
            if isinstance(child, str):
                if kind in ('root', 'ul', 'ol', 'li') and '\n' in child and not child.strip():
                    continue
                value = escape(child, quote=False)
                content.append(value if kind == 'pre' else value.replace('\n', '<br>'))
                text.append(child)
            else:
                fragment, words = render(child, in_link or kind in ('a', 'dynamic'))
                content.append(fragment)
                text.append(words)
        markup = ''.join(content)
        plain = ''.join(text)
        if kind == 'img':
            url = steam_image(node.value or plain)
            if not url:
                return '', ''
            image = (f'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" '
                     f'src="{url}" alt="Steam 公告配图">')
            if not in_link:
                image = f'<a class="news-image" href="{url}" {OUTBOUND}>{image}</a>'
            return image, '\n'
        if kind in ('a', 'dynamic'):
            url = https_url(node.value or plain)
            if in_link or not url:
                return markup, plain
            attrs = ''
            label = markup or escape(url)
            if kind == 'dynamic' and not markup:
                host = urlsplit(url).hostname
                if host in ('www.youtube.com', 'youtube.com', 'youtu.be'):
                    attrs, label = ' class="news-video"', '在 YouTube 观看视频 ↗'
                elif host == 'store.steampowered.com':
                    attrs, label = ' class="news-dynamic"', '前往 Steam 商店 ↗'
            return f'<a{attrs} href="{escape(url)}" {OUTBOUND}>{label}</a>', plain
        if kind in ('root', 'span'):
            return markup, plain
        if kind in BLOCK:
            # Normalize only generated breaks. A suffix regex over untrusted
            # runs of whitespace is quadratic on long paragraphs.
            if kind != 'pre':
                markup = markup.replace('<br>', '\n').strip().replace('\n', '<br>')
            if not markup:
                return '', ''
            plain = plain.strip() + '\n'
        if kind == 'spoiler':
            return f'<span class="news-spoiler">{markup}</span>', plain
        attrs = ''
        if kind in HEADINGS and plain.strip():
            anchor = f'{prefix}-{len(headings) + 1}'
            headings.append((anchor, ' '.join(plain.split())))
            attrs = f' id="{anchor}"'
        return f'<{kind}{attrs}>{markup}</{kind}>', plain

    markup, plain = render(parser.stack[0])
    return markup, headings, plain.strip()
