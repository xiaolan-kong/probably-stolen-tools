# 深空当铺工具站

网站版本 `v0.7.0`，适配正式版 `101-Rev5 / Build 27316719`。网页使用 Module Assembler `v2.7.0` 规划核心，支持 14 类原版机器。犯罪金额计算器、服务方案比较、逐日安排、准确声望、分类罪行与当天追加额度。无需安装依赖或登录；计算在浏览器完成，主题偏好保存在本机。

文字＋图片反馈已接通 Supabase，玩家免登录提交，用私有查询链接查看处理结果；管理员在 `admin.html` 登录、查看、回复。模块组装器支持真实存档、单机与联合装配、共享锁定、按步骤装配指导和实时最佳方案。

## 物品图鉴、人物与玩家问答

[物品图鉴](https://xiaolan-kong.github.io/probably-stolen-tools/items.html)可查状态、用途和取得条件。[人物图鉴](https://xiaolan-kong.github.io/probably-stolen-tools/mechanics.html?tab=people)可反查来访和货单。[机制百科](https://xiaolan-kong.github.io/probably-stolen-tools/mechanics.html)提供专题与试算。仍待确认的条件在对应页面标明。原版图像和游戏内容权利归原权利人所有。

在[玩家问答](https://xiaolan-kong.github.io/probably-stolen-tools/questions.html)按 Tab 补全示例或建议，Esc 取消。点击提问或按 Enter 后网站保存本次问题、分类、游戏版本及匹配结果，供维护者查看和人工回复。选择“只查不提交”可仅在页面内查询。请勿填写隐私信息。请自行保管回执码，持码人可查原文及回复。已匹配的提问仍可转人工。管理页面需登录。后台无自动答复或定时扫描，当前不自动清理历史。需要清理时请通过反馈功能提供问题编号，切勿公开完整回执码。

网站收件复用原有反馈函数。部署新前端前须在同一项目应用新增问答迁移，并更新反馈函数。保持原有管理员与来源配置，问题私表不对外开放。迁移和函数均位于本站发布仓的 backend/supabase 目录，玩家使用工具站无需自行部署。

## 发布到 GitHub Pages

正式站点：https://xiaolan-kong.github.io/probably-stolen-tools/ 。仓库 `xiaolan-kong/probably-stolen-tools`，发布分支 `main`；本包为 v0.7.0 发布包。以 GitHub Actions 成功与公开资源核验为上线依据。

1. 确认公开发布后，将本文件夹内容上传到目标 GitHub 仓库；不要上传整个素材文件夹、本机研究证据、截图、存档或游戏程序。
2. 仓库 **Settings → Pages → Source** 选择 **GitHub Actions**。
3. 在 **Settings → Environments → github-pages** 将部署分支限制为 `main`。
4. 在 Supabase 的 Edge Functions → Secrets，将正式网址的 Origin（例如 `https://<账号>.github.io`，不含仓库路径）加入 `FEEDBACK_ALLOWED_ORIGINS`。不要填写通配符。管理员 UUID 保存在 `FEEDBACK_ADMIN_IDS`，不放网页；当前已绑定站主管理员。
5. 在 **Actions → Publish GitHub Pages → Run workflow**，选择 `main` 后手动运行。工作流会检查反馈接口是否允许该 GitHub Pages Origin，配置遗漏时阻止部署。
6. 检查 `check` 和 `deploy` 都成功，再打开部署输出的网址。网址形式为 `https://<账号>.github.io/probably-stolen-tools/`，实际值以 GitHub 返回为准。

整站工作流只接受手动触发。推送代码不会直接发布。站内资源使用相对路径，可放在项目子目录。公告正文、搜索和页面由本站静态提供，配图按需从 Steam 图片域名加载，不加载外部字体、跟踪脚本或视频播放器。

## 长文阅读

技术攻略和有多节标题的 Steam 公告共用目录。桌面版正文在左，右侧目录高亮当前章节，顶栏在文章标题滚出视口后显示标题，点击可返回文首。宽度不超过 900 像素或高度不超过 480 像素时，章节目录收为正文上方的单行菜单。选择章节、按 Esc 或点击外部可收起。公告原文和中文各自使用对应的章节链接。

## Steam 官方公告

攻略首页展示最近三篇。[官方公告列表](dist/steam-news.html)每页八篇，可搜索中英文标题、正文和版本号。年份按北京时间计算。详情地址为 `steam-news-<公告 ID>.html`，英文版可加 `#en`。列表用网址参数保留关键词、类型、年份及页码。详情页用当前标签页的会话存储恢复列表，禁用存储时仍能用浏览器后退。列表和详情共用攻略访问统计，反馈勾选后只附标题和页面路径。

### 在开发目录同步

只需要 Python 3.10 或更高版本的标准库。命令从网站开发根目录运行。带 `release-manifest.json` 的已打包目录只做离线核验。首次同步自动回查所有公开历史。

```text
python -B scripts/news/sync.py --full
python -B scripts/news/sync.py
python -B scripts/news/sync.py --render
python -B scripts/news/sync.py --verify
```

依次用于全量复核、检查近期变动、用已有数据重新生成页面、离线比对页面及存档。日常检查读取最近 12 篇的两种语言，并与官方新闻源对照。遇到新增、窗口错位或英文修订就全量复核。旧文补充中文等变化由每日全量检查兜底。

- 数据来自 [Steam 新闻接口](https://partner.steamgames.com/doc/webapi/ISteamNews)、游戏官方社区的中英文活动分页和 [Steam 新闻中心](https://store.steampowered.com/news/app/4348910?l=schinese)。校验游戏 4348910、官方社区 46226174（SteamID 103582791475747582）、公开状态、`steam_community_announcements` 和 feed 类型 1。作者昵称与标题关键词不能单独证明来源。类型只用于筛选，无法确定的内容归入“其他公告”。
- `dist/steam-news.json` 保留原始标题和正文。每条的 `id` 是公告 ID，`event` 用于打开 Steam，`feedId` 用于交叉核对。三个 ID 均为十进制字符串。编辑不改变站内地址。同步不使用玩家存档、账号、登录 Cookie、付费服务或翻译 API。
- 简体中文以 Steam 返回的语言标记 6 为准。缺中文则找 `scripts/news/translations.json` 中以公告 ID 建立的译文。条目包含 `title`、`body` 以及 `sourceSHA256`。指纹对英文标题、一个 LF 和原始正文拼接后的 UTF-8 字节计算 SHA-256。英文修订后旧译自动停用，未补译时直接显示官方原文。官方中文发布后优先显示。新增人工译文后在开发目录运行 `--render`、`--verify`，随下一次人工审核的版本发布。
- 正文经白名单转换，视频保留为外链。配图直接使用 Steam CDN，浏览器不发送来源页。断图时仍可阅读并访问 Steam。公告和图片的权利归原作者。请遵守 [Steam Web API 条款](https://steamcommunity.com/dev/apiterms) 和 [Steam 订户协议](https://store.steampowered.com/subscriber_agreement/)。本站用于玩家个人查阅，标明来源、翻译和非官方身份，不保证数据持续可用。公开接口可读并不表示获得了对所有第三方素材的独立转载或改编授权。

### 线上更新的启停与核对

1. 每次新版本打包前从开发目录运行全量同步并与已公开的公告对照，避免回退线上新增记录。经授权后先按上文手动发布完整网站并核验公开内容。**仅生成这份候选不会启动同步。**
2. 经单独确认后，在仓库 Settings → Secrets and variables → Actions → Variables 设置 `STEAM_NEWS_RELEASE`，值是刚刚手动发布并核验的 `main` 提交的完整 40 位 SHA。无需配置 Steam 密钥或仓库写入凭证。删除变量可暂停，新的 `main` 提交也会使旧授权失效。发布下一版后需要重新绑定。
3. 在 Actions → Refresh Steam announcements 可手动运行，默认全量。计划为每小时第 17 分检查一次，每天北京时间 08:17 全量复查。任务由 GitHub 执行，不依赖个人电脑。实际运行可能延迟。公开仓库连续 60 天无活动时 GitHub 会[暂停定时工作流](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)，可在 Actions 重新启用。
4. 自动流程与人工发布共用 `github-pages` 并发组。先校验已批准提交及其 `release-manifest.json`，再读取已部署的公告快照并核对站点基线、内容哈希、时序和既有 ID。只有公告 JSON、公告列表和详情、攻略首页的公告区域以及对应清单哈希允许改变。部署前再检查 `main` 指向。已绑定提交若手动重发，也会先恢复已上线的公告并全量复查。
5. 无内容变化时自动流程不部署、不提交。有变化时在临时运行目录生成完整的 Pages 静态包，通过校验后部署，并单独保留清单制品。仓库保留人工批准的原始快照，自动流程不会向仓库写回。核验自动更新后的公开文件时使用对应 Actions 运行的清单。GitHub Pages 上传会略过空的 `.nojekyll`。
6. 公告页“最近同步”显示上一次实际写入内容的北京时间。每次成功检查的时间、数量和变更 ID 见 Actions 日志，失败步骤输出异常。接口限流、超时会有限重试。空响应、来源冲突、旧文或已存在的官方中文消失、清单不符时保留上一次成功的数据。确有撤稿时先与 Steam 复核，再由维护者处理，避免接口故障造成误删。

## 检查与更新

在发布包根目录使用 Python 和 Node.js 24 运行以下检查。

```text
python -B scripts/news/sync.py --verify
python -B tests/steam_news_sync_test.py
python -B tests/steam_news_markup_test.py
python -B tests/steam_news_render_test.py
node tests/model.test.cjs
node tests/fixer-tiers.test.cjs
node tests/assembler-formal.test.cjs
node tests/assembler-upgrade.test.cjs
node tests/assembler-rev5-inventory.test.cjs
node tests/assembler-rev5-operations.test.cjs
node tests/ranges.test.cjs
node tests/theme.test.cjs
node tests/additions.test.cjs
node tests/fines.test.cjs
node tests/crime-types.test.cjs
node tests/analytics.test.cjs
node tests/feedback-api.test.mjs
node tests/assembler.test.cjs
node tests/assembler-sprites.test.cjs
node tests/assembler-local-pieces.test.cjs
node tests/assembler-retention.test.cjs
node tests/tool-session.test.cjs
node tests/guides.test.cjs
node tests/release.test.cjs
```

`release-manifest.json` 锁定本次审核的网页文件哈希。文件变更后检查会失败；应先重新检查页面和规则，再生成新的候选版本及清单，不要跳过检查来发布。

首次上线后：检查 HTTPS、所有资源、手机布局、满100和冷却输入、方案切换与修改后重新生成。用中国大陆节点测试实际页面及图标；之前第三方测试页可访问不能代替本站验收。正式网址确定前没有添加域名、canonical或sitemap。

回滚：保留前一次已验证版本，恢复其 `dist` 与对应清单，再手动运行工作流；不要只回滚一份脚本造成规则与界面错配。

## 模块组装器

存档在浏览器本机解析，不上传、不改写。单机与联合共享导入数据、锁定和操作进度；切换工具页面保留当前标签页的数据。搜索使用同源 Mod 核心的 WebAssembly 产物，标准约 1 分钟，深度最多 5 分钟；同条件保留历史最佳并实时展示效果，可以随时停止。限时搜索不保证全局最优。

游戏内照图搬移后可在网页确认并锁定机器，或重新保存游戏并导入。工具识别 VERSION 101-Rev5、旧 VERSION 100 系列和 Demo 049-Rev5-L。在新版游戏里继续玩的旧档可能沿用 Demo 标记，可在导入后选择 101-Rev5，网页按新规则重读库存并重新搜索。

本轮覆盖 14 类原版机器，性能、效率、质量可分别设上下限并要求同时满足。已用相同种子和轮数逐件对照工坊 v2.7.0 DLL、本机核心与网页 WASM。两份真实存档另在浏览器核对了回收机、拆解机、净水器与多台集水器。缺失的存档参数会在预测处说明，仍可使用能由现有数据验证的配装目标。

## 规则与边界

本轮于 2026-12-12 核对 Build 27316719。游戏程序集 SHA-256 为 `7736da3ff7d3278d7eea21e7205d1b19fef173643c4f86cad034c829b9997d6d`。请按本局难度填写调查速度、声望损失和服务夜费倍率，四个预设可直接选择。输入已入账的罪名金额时，网页直接采用报告上的数额。三级善后分别15%+50／20%+150／25%+400，按最高等级逐罪名处理；基础夜费25／45／70。依据本机游戏原生程序静态分析和离线边界核算，不代表官方工具或完整游戏实机验收。已核对按罪名减额、调查增长、清除冷却14天、已派警的证据遗失扣20，以及上层区声望≤−60时扣40。治安声望填写准确数值，支持小数；同罪名先合并再减额。

可勾选并按罪名填写当天预计新增的正式犯罪金额，合并生成方案并逐类计算剩余额度；各类上限不能相加。并非成交额或瓶数，不自动转换假水等隐藏追踪器。其后新增、延迟入账、现场搜查或外部声望变化不纳入；隔天报告变化后需重新输入。罚款按能支付计算，所需现金及服务费须留足；付不起可能被拘捕。无可行方案不等于必死。此前玩家观察到的总扣30场景尚未复现，不把它解释为固定扣30。

本站不自动上传计算输入或存档。玩家主动提交反馈时，文字、所选图片及勾选的计算信息发送到 Supabase；截图请避开密码等私人内容。查询链接等同查看凭证，请保存且不要公开分享。表与图片桶保持私有，网页不内置服务密钥。GitHub Pages 和 Supabase 会按各自政策处理访问日志。

反馈初期限额：每条3000字、最多3张图片（每张5 MB），全站滚动24小时最多30条，总图片预留750 MiB。免费项目连续7天低活跃可能暂停，需要站主在 Supabase 恢复；没有付费升级或自动保活。后台会话保留在当前页面内存，刷新后需重新登录。没有邮件通知、追加消息或公开反馈列表。

历史版本已验证过云端提交、图片读取、管理员回复、刷新查询及权限拒绝。本地 v0.7.0 候选以模拟反馈响应验证表单与返回导航。大陆各节点访问／上传不作保证。Supabase 架构在 `backend/supabase`，这些文件不属于 Pages 上传的 `dist`。

## 访问统计

复用 Supabase，按北京时间记录每日及各页面的加载次数（PV），包括刷新。只发送 `calculator`、`assembler`、`feedback` 或 `guides` 页面类别，不上传计算输入、查询凭证、完整网址、来源网址或访客标识。管理员登录 `admin.html` 后查看最近30天；后台、本地预览不计入，不提供独立访客数，也不回填历史。客户端拦截或网络失败会漏计，自动请求可造成虚增；这是基础趋势统计。

部署后台时先执行 `202610140002_page_views.sql`，再执行 `202610150001_assembler_page_views.sql` ，再执行 `202611040001_guides_page_views.sql` 并更新现有 `feedback` 函数，最后发布前端。新增迁移保留原有计数，后台单独显示模块组装器并计入合计。计数表和函数仅服务端可读写，管理员查询沿用现有身份校验；并发计数由数据库原子累加。平台自身访问日志依其政策处理。

## 攻略板块

攻略目录 `guides.html` 按阅读目的分为“技术文章”“一图流／几图流”和“官方公告”。`guide-return-customers.html` 保留八节机制解释，四张表格图转为HTML表格，示意图最大440px、检测截图220px并排。`guide-water-recipes.html` 独立提供四套配方、底水要求和原图查看／保存；两页互相链接。保留旧文章地址和方案锚点，已分享链接仍可到达对应入口。正文沿用作者小黑盒发表版（193981053），配图保留本地原图；目录及两页均以醒目提示撤回其作为正式版上层区回头客玩法的推荐，标为Demo历史资料。

正式版犯罪清理、水商说明及两张可下载的一图流已同步本轮规则。犯罪表格与图片列明调查速度和起始条件，水商正文列明净水质量加成对应的纯度上限。历史调查重置路径仍标注 Build 26337366。攻略目录和所有文章接入 guides 类别统计；不会自动抓取后续小黑盒修改。

游戏名称、服务名称、机器和模组图片来自 Probably Stolen，相关权利归原权利人；本站为非官方玩家工具。此仓库不包含游戏程序、反汇编或玩家存档，未给游戏素材附加开源授权。

## 部署依据

- [GitHub Pages 静态托管及访问数据说明](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
- [GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## v0.4.0 至 v0.4.3 的历史一致性说明

- Windows正式版与Demo共用 `%USERPROFILE%\AppData\LocalLow\Questing Goose Studio\Probably Stolen`。选择 `save_数字.es3`；同目录可混存不同版本。索引、设置文件不能代替槽位存档。
- 搜索使用当前Module Assembler完整Planning源码快照，逐文件散列见 `dist/assets/planner/source-manifest.json`；网页桥接使用标准JSON库与存档参数，游戏程序集不随网站分发。
- 集水器按参与运行的台数逐台进行共享空气单精度取整后分水质汇总，并保留核心给出的停机建议；其他实际运行集水器需一起选入。网页不能操作游戏。净水器显示最高纯度，不将其冒充一夜最终产水。
- 新增水培、DNA、打印、议价和蒸发器的通用目标与布局搜索。游戏内2.1.0的种子/芯片/材料专属快捷目标和模式选择未全部搬到网页；使用必选模块数量保留需要的功能，任务完整流程以游戏为准。
- 网页已冻结并构建工坊 Mod v2.5.1 标签的完整 Planning 核心；版本号仍独立为网站 v0.4.3。网站更新不发布 Mod。
- 犯罪动态上限含罚款/派警后补救；简明表要求全程调查<100，二者条件不同。费用需自备，不清理隐藏待入账记录。

## 管理员访问免计数

管理员登录网站后台成功后，同一浏览器的工具和攻略访问在该次登录有效期内免计数；后台提供新标签页入口。退出或登录到期后恢复计数，历史访问不倒扣，其他设备和无痕窗口不受影响。仅在本地存储到期时间，管理员令牌仍只留在后台页面内存。存储被阻止时提示无法排除，功能保持可用。

## v0.4.3：v2.5.1 配装核心同步

- 完整 Planning 及配套纯模型从正式标签 `v2.5.1`、提交 `1e75df23a1dc2532b78e61af733c334a78347c64` 冻结，27 个源码文件逐一 SHA-256 绑定；浏览器运行时只适配 JSON 与进度观察，不改上游搜索决策。
- 支持 VERSION 100-Rev6 和 Rev13；旧存档可显式选择当前正式版规则，不改写文件。自学习按已保存的当前数值计算。
- 导入时确认启用 ModuleUpgrade 2.1.0 后读取多词条与层数，保持顺序、逐效果取整和启用属性语义；未知效果与不稳定负反馈拒绝参与。该选项不证明其他 Mod 或版本兼容。
- 打印芯片金属打印／CNC 功能自动必选，通用目标也不能删去；缺原料可先配装。产出快捷目标可返回通用目标。
- 已有锁定、跨机唯一分配、独立 JS 结果重算和历史最佳重验保留。升级后旧版浏览器配装会话不自动恢复，需重新导入，以免继续使用旧规则快照。
- 网页仍只从 ES3 读取12类原版机器；128格是核心能力及合成用例验证，不代表能从 ES3 推断扩容舱位。DNA成功率／功能组、水培专属任务、泛用Mod机器、分页外部库存及运行时补丁不在网页支持范围，完整功能请使用游戏内Mod。
- 配装原生规则证据范围 Build 26525552；犯罪计算器和各攻略的版本范围不随配装升级改变。

正式版结果保留核心选定的模组实物、格位、朝向和集水器停机建议。攻略目录和五篇文章均可提交反馈，勾选附带信息后会发出攻略标题与页面路径。
