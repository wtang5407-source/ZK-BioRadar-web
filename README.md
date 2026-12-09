# BioRadar 网页前端

这是正式前端的第一条纵向链路。页面继承交互图纸 S 的工作台、日报和证据抽屉样式。源码按页面结构、视觉基线、日报交互和接口适配拆分。

## 本地预览

根路径显示官网。访问 `?demo=1#/login` 时会默认填入演示管理员账号，点击「登录」即可进入工作台。也可用 `?demo=1#/app/daily` 直接预览。演示凭据只用于本地界面体验，不授予网关权限。正式模式从登录页向移动网关认证。

在项目根目录运行：

```powershell
python -m http.server 8080 --bind 127.0.0.1 --directory bioradar-web
```

访问 `http://127.0.0.1:8080/?demo=1`。样例取自业务截图中的两条试验案例。样例证据页显示截图摘要、采集时间和官方来源链接。独立存证链接只在服务实际提供时显示。

## 联调入口

### 移动网关

移动端接口以 `LazyLazyFolivora/BioRadar-APP` 的 `156027c381165ecf52f100214a6f073a9fe4db12` 为当前基线。网页工作台沿用交互图纸 S 的配色、侧栏、卡片和证据抽屉，从「连接移动网关」使用已有账号登录。

默认从网页同源的 `/api/v1/mobile/` 访问移动后端。部署时可通过反向代理保留该路径，或在 `index.html` 的 `bioradar-mobile-api` 中设置 HTTPS 网关根地址并配置允许网页源的 CORS。网关 Bearer 会话保存在页面内存中，刷新后需重新连接。应用的资讯和专题卡片可在当前浏览器收藏，收藏暂未跨端同步。

资讯流、我的资讯、文章及专题简报、订阅、生成任务、站内通知、原件溯源、反馈和专题简报导出使用移动网关。问雷达、关键日历、态势总览和按名称查对象使用移动端离线样例，仅在 `?demo=1` 中启用。样例目录与正式 API 的内容状态相互独立。部署连通性可先检查相同域名下的网关路径，再验证已有账号的资讯、专题和原件读取。

### 洞察报告

「洞察报告」的日、周、月视图沿用日报读取接口。周按周一到周日，月按自然月。周和月在浏览器汇集既有日报并按情报 ID 去重，保留每条情报的收录日期与证据引用。

「智库月报」是只读 PDF 阅读页。`GET daily/journals` 读取目录，`GET daily/journals/:id/pdf` 读取 `application/pdf`。上传和发布由共用后端管理侧负责。当前演示显示未发布状态。

正式模式使用 `index.html` 中的 `bioradar-mobile-api` 配置和共用网关的 Bearer 会话。API 返回标准网关响应，前端适配层从 `data` 读取业务字段。页面处理 401、403、加载、失败重试和四类业务状态，线上请求失败时不会回退到样例。

以下是前端适配层提供给页面的读取契约。

| 请求 | 响应 |
| --- | --- |
| GET `daily/issues` | `{ status, coverageStatement?, issues: [{ date }] }` |
| GET `daily/issues/:date` | `{ status, coverageStatement?, issue: { date, cutoff?, triggered?, headlineId?, highlights?, signals?, sections } \| null }` |
| GET `daily/evidence/:id` | `{ status, coverageStatement?, evidence: { id, label?, capturedAt?, disclosedAt?, locator?, sha256?, excerpt?, snapshotUrl?, url? } \| null }` |

`status` 支持 `normal`、`partial_coverage`、`unresolved`、`ambiguous`。栏目为 `{ title, cards }`。卡片必需字段为 `id`、`title` 和 `summary`；可选字段及日期精度、事实引证和对照格式可查看 `daily-fixture.mjs`。版本或字段缺失时页面显示已提供的部分。样例数据与正式读取模式分开。
