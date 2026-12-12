"""Render Steam news as static, independently shareable pages for GitHub Pages."""
import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from html import escape
from pathlib import Path

from markup import render_body
from source import STORE, DataError, gid

START = '<!-- steam-news:start -->'
END = '<!-- steam-news:end -->'
BEIJING = timezone(timedelta(hours=8))
ARCHIVE = 'steam-news.html'
TYPES = ('版本更新', '热修复', '开发计划', '活动公告', '发售公告', '里程碑', '其他公告')
# A few announcements combine plans and milestones, or use generic Steam event types.
TOPICS = {
    '676265139769444162': '开发计划',
    '676262708841021731': '里程碑',
    '678513130127496518': '发售公告',
    '689770861148766945': '开发计划',
    '702153223322992876': '开发计划',
    '694270655661605736': '里程碑',
}
NOTICE = (
    '<p class="news-rights">公告及图片来自 Steam，权利归原作者。本站为独立玩家工具，'
    '与 Valve、游戏开发商及发行商无隶属关系。数据按原样提供，本站及数据提供方不保证内容准确或服务持续可用。请以 '
    f'<a href="{STORE}?l=schinese">Steam 新闻中心</a> 为准。'
    '在法律允许的范围内，数据提供方不对使用数据产生的损失承担责任。</p>'
)


def classify(item):
    if item['id'] in TOPICS:
        return TOPICS[item['id']]
    titles = item['original']['title'] + ' ' + item.get('chinese', {}).get('title', '')
    for pattern, label in [
        (r'hot[ -]?fix|热[修更]', '热修复'),
        (r'roadmap|upcoming|dev(elopment)? plan|路线图|开发计划|更新预告', '开发计划'),
        (r'steam awards|提名|促销|活动公告|festival|livestream', '活动公告'),
        (r'out now|现已发售|正式发售|launch times', '发售公告'),
        (r'wishlists|愿望单|销量|万名店主|million shopkeepers', '里程碑'),
        (r'\bupdate\b|\bpatch\b|补丁|版本更新', '版本更新'),
    ]:
        if re.search(pattern, titles, re.I):
            return label
    if item['type'] in (12, 13, 14):
        return '版本更新'
    return '其他公告'


def beijing(timestamp, clock=False):
    return datetime.fromtimestamp(timestamp, BEIJING).strftime('%Y-%m-%d %H:%M' if clock else '%Y-%m-%d')


def pub_date(item, clock=False):
    iso = datetime.fromtimestamp(item['published'], BEIJING).isoformat()
    return f'<time datetime="{iso}">{beijing(item["published"], clock)}</time>'


def choose_edition(item, translations):
    if 'chinese' in item:
        return item['chinese'], '官方中文'
    original = item['original']
    translated = translations.get(item['id'])
    digest = hashlib.sha256((original['title'] + '\n' + original['body']).encode()).hexdigest()
    if translated and translated['sourceSHA256'] == digest:
        return translated, '本站翻译'
    return original, '官方原文'


def toc(headings):
    if len(headings) < 2:
        return ''
    links = ''.join(f'<a href="#{escape(anchor)}">{escape(label)}</a>' for anchor, label in headings)
    return ('<aside class="article-sidebar"><details open><summary>公告目录</summary>'
            f'<nav aria-label="公告目录">{links}</nav></details></aside>')


def article_edition(edition, prefix, lang, label, steam_link):
    content, headings, plain = render_body(edition['body'], prefix)
    title = escape(edition['title'])
    note = ''
    if label == '本站翻译':
        note = '<p class="translation-note">本站根据 Steam 英文原文翻译。可切换到官方原文核对。</p>'
    directory = toc(headings)
    layout = 'article-layout' if directory else 'news-single'
    body = f'''<section class="news-edition" data-edition="{prefix}" aria-label="{label}">
<h1 lang="{lang}">{title}</h1>
<div class="edition-source"><strong>{label}</strong><a href="{escape(steam_link)}" target="_blank" rel="noopener noreferrer">查看 Steam 原文 ↗</a></div>
{note}
<div class="{layout}">{directory}<article lang="{lang}" class="guide-article news-prose">{content}</article></div>
</section>'''
    return body, plain


def summary(plain, title):
    parts = [' '.join(line.split()) for line in plain.splitlines()]
    useful = next((line for line in parts if len(line) > 24 and line != title and 'https://' not in line), '')
    if not useful:
        useful = ' '.join(part for part in parts if part and part != title)
    return useful[:104].rstrip() + ('…' if len(useful) > 104 else '')


def article_view(item, translations):
    edition, label = choose_edition(item, translations)
    event_url = STORE + '/view/' + gid(item['event'])
    original = item['original']
    primary = 'zh' if label != '官方原文' else 'en'
    use_zh = label == '官方中文'
    primary_lang = 'zh-CN' if primary == 'zh' else ('en' if original['language'] == 0 else 'und')
    rendered, plain = article_edition(
        edition, primary, primary_lang, label,
        event_url + ('?l=schinese' if use_zh else '?l=english'))
    search = [edition['title'], plain]
    toggle = ''
    if edition != original:
        other, original_text = article_edition(original, 'en', 'en' if original['language'] == 0 else 'und',
                                              '官方原文', event_url + '?l=english')
        rendered += other
        search.extend([original['title'], original_text])
        toggle = (f'<div class="edition-switch" role="group" aria-label="选择公告语言" hidden>'
                  f'<button type="button" data-show="zh" aria-pressed="true">{label}</button>'
                  '<button type="button" data-show="en" aria-pressed="false">官方原文</button></div>')
    return {
        'item': item, 'file': 'steam-news-' + gid(item['id']) + '.html',
        'label': label, 'topic': classify(item), 'title': edition['title'],
        'summary': summary(plain, edition['title']), 'search': '\n'.join(search),
        'body': rendered, 'toggle': toggle,
    }


def shell(guides, title, description, main, page_class):
    # Reuse the actual site navigation, feedback wiring, analytics and versioned assets.
    top, content = guides.split('<main id="main"', 1)
    footer = content.split('</main>', 1)[1].replace('附上攻略标题和页面路径', '附上公告标题和页面路径')
    top = top.replace('aria-current="page"', 'aria-current="location"')
    top = re.sub(r'<title>.*?</title>', lambda _: f'<title>{escape(title)} · 深空当铺工具站</title>', top)
    top = re.sub(r'<meta name="description" content="[^"]*">',
                 lambda _: f'<meta name="description" content="{escape(description)}">', top)
    return f'{top}<main id="main" class="guide-main {page_class}">{main}{NOTICE}</main>{footer}'


def preview(views):
    rows = []
    for index, view in enumerate(views[:3]):
        flag = '<span class="news-new">最新</span>' if index == 0 else ''
        rows.append(f'''<a class="mini-story" href="{view['file']}">
<span class="mini-date">{pub_date(view['item'])}</span>
<span class="mini-title">{flag}{escape(view['title'])}</span>
<span class="news-topic">{view['topic']}</span><span class="news-lang">{view['label']}</span></a>''')
    return f'''
<section class="news-preview" aria-labelledby="official">
<header><h2 id="official">官方公告</h2><span>共 {len(views)} 篇</span><a href="{ARCHIVE}">查看全部官方公告 →</a></header>
<div class="mini-stories">{''.join(rows)}</div>
</section>
'''


def list_row(view, first):
    item = view['item']
    label = '<span class="news-new">最新</span>' if first else ''
    image = ''
    if item['cover']:
        loading = 'eager' if first else 'lazy'
        image = (f'<img alt="" src="{escape(item["cover"])}" loading="{loading}" '
                 'decoding="async" referrerpolicy="no-referrer">')
    year = beijing(item['published'])[:4]
    return f'''<li data-year="{year}" data-topic="{view['topic']}">
<a href="{view['file']}" class="news-card">
<span class="news-thumb">{image}</span>
<span class="news-copy">
<span class="news-meta">{label}<span class="news-topic">{view['topic']}</span>{pub_date(item)}<span class="news-lang">{view['label']}</span></span>
<strong class="news-title">{escape(view['title'])}</strong>
<span class="news-excerpt">{escape(view['summary'])}</span>
</span><span class="story-arrow" aria-hidden="true">→</span>
</a><template>{escape(view['search'])}</template></li>'''


def archive(guides, views, synced_at):
    years = sorted({beijing(v['item']['published'])[:4] for v in views}, reverse=True)
    options = ''.join(f'<option value="{year}">{year} 年</option>' for year in years)
    topics = {v['topic'] for v in views}
    filters = ''.join(f'<button type="button" data-filter="{label}" aria-pressed="false">{label}</button>'
                      for label in TYPES if label in topics)
    entries = '\n'.join(list_row(v, i == 0) for i, v in enumerate(views))
    title = '官方公告'
    cat = re.search(r'src="(assets/cat-mark\.png(?:\?v=[.\d]+)?)"', guides)
    icon = cat[1] if cat else 'assets/cat-mark.png'
    main = f'''
<nav class="breadcrumbs" aria-label="当前位置"><a href="guides.html">攻略手册</a><span>/</span>官方公告</nav>
<header class="guide-index-heading news-heading">
<div><p class="eyebrow">STEAM · 深空当铺：可能是偷的</p><h1>官方公告</h1>
<p class="news-updated">共 {len(views)} 篇 <span>·</span> 最近同步 {beijing(synced_at, True)}<small>（北京时间）</small></p></div>
<img class="guide-cat" alt="" width="96" height="96" src="{icon}">
</header>
<section id="news-filters" aria-label="查找公告" hidden>
<div class="news-tools">
<input id="news-search" type="search" placeholder="搜索标题、正文或版本号" aria-label="搜索标题、正文或版本号" maxlength="120" autocomplete="off">
<select id="news-year" aria-label="按年份筛选"><option value="">全部年份</option>{options}</select>
<button id="news-clear" type="button">清除筛选</button>
</div>
<div class="news-topics" role="group" aria-label="按公告类型筛选"><button type="button" data-filter="" aria-pressed="true">全部公告</button>{filters}</div>
</section>
<p id="news-status" role="status" tabindex="-1"></p>
<ol id="news-posts">{entries}</ol>
<nav id="news-pages" aria-label="公告分页"></nav>
<a class="back-guides" href="guides.html">← 返回攻略手册</a>'''
    return shell(guides, title, '深空当铺 Steam 官方公告，按游戏版本、类型、年份或关键词查找。', main, 'news-index')


def neighbor(view, direction):
    if view is None:
        return ''
    return (f'<a href="{view["file"]}"><span>{direction}</span>'
            f'<strong>{escape(view["title"])}</strong></a>')


def detail(guides, views, index):
    view = views[index]
    item = view['item']
    author = escape(item['author']) or '深空当铺官方'
    older = neighbor(views[index + 1] if index + 1 < len(views) else None, '← 上一篇')
    newer = neighbor(views[index - 1] if index else None, '下一篇 →')
    main = f'''
<nav class="breadcrumbs" aria-label="当前位置"><a href="guides.html">攻略手册</a><span>/</span><a class="back-news" href="{ARCHIVE}">官方公告</a><span>/</span>{view['topic']}</nav>
<div class="news-byline"><p class="news-meta"><span class="news-topic">{view['topic']}</span><span>{pub_date(item, True)}（北京时间）</span><span>Steam · {author}</span></p>{view['toggle']}</div>
{view['body']}
<nav class="news-neighbors" aria-label="相邻公告">{older}{newer}</nav>
<div class="news-returns"><a class="back-news" href="{ARCHIVE}">← 返回公告列表</a><a href="guides.html">返回攻略手册</a></div>'''
    return shell(guides, view['title'], view['summary'], main, 'news-detail')


def render_pages(guides_html, items, synced_at):
    if guides_html.count(START) != 1 or guides_html.count(END) != 1 or not items:
        raise DataError('Missing announcement data or guides insertion point')
    translations = json.loads(Path(__file__).with_name('translations.json').read_text(encoding='utf-8'))
    views = [article_view(item, translations) for item in items]
    header, rest = guides_html.split(START)
    _, footer = rest.split(END)
    result = {
        'guides.html': header + START + preview(views) + END + footer,
        ARCHIVE: archive(guides_html, views, synced_at),
    }
    for index, view in enumerate(views):
        result[view['file']] = detail(guides_html, views, index)
    return result
