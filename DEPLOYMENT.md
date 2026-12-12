# BioRadar 网页端启动与域名接入

生产地址为 **https://radar.jsbpia-ss.com/**。网页端是静态站点，入口为仓库根目录的 `index.html`，可直接由 Nginx 或现有静态站点服务托管。浏览器从同一域名的 `/api/v1/mobile/` 请求现有 App 网关。前端部署无需启动 Node、Python 或独立数据库服务。

## 1. 本地启动

在前端仓库根目录执行。下列端口值为示例，使用已有网关实际监听的地址。

```bash
python3 serve.py --gateway http://127.0.0.1:18765 --port 8081
```

Windows 可使用 `python` 替换 `python3`。真实联调打开 `http://127.0.0.1:8081/#/login`，使用已有网关账号。仅预览界面可打开 `http://127.0.0.1:8081/?demo=1#/app/pulse`。若网关位于另一台服务器，本地启动参数使用该网关的 HTTPS 源地址，例如 `https://gateway.example.com`。

## 2. 准备前端发布目录

如收到前端验收 ZIP，先按交付信息核对 SHA-256，再解压进入其中的 `bioradar-web/`。可直接用第 1 节命令预览。发布时按下方的静态文件清单复制资源，并用验收包的版本标识命名发布目录。

如从 Git 发布，使用前端负责人提供的**已验收提交 SHA**。仓库为 `wtang5407-source/ZK-BioRadar-web`，当前工作分支为 `feat-UI`。用以下命令在单独目录检出交付版本。

```bash
git clone https://github.com/wtang5407-source/ZK-BioRadar-web.git bioradar-web
cd bioradar-web
read -r -p '输入已验收的提交 SHA：' revision
git checkout --detach "$revision"
```

在解压目录或已验收的 Git 工作树根目录，按以下清单发布静态资源。确认版本号与本次交付一致后再切换 `current`。

```bash
(
set -eu
read -r -p '输入已验收提交短 SHA 或验收包版本标识：' version
case "$version" in ''|*[!a-zA-Z0-9_-]*) exit 1 ;; esac
release="/var/www/bioradar-web/releases/$version"
sudo install -d -m 0755 "$release"
sudo install -m 0644 index.html radar-background.html *.mjs *.css report-lab-blue.webp "$release/"
sudo cp -r situation "$release/"
sudo ln -sfnT "$release" /var/www/bioradar-web/current
)
```

发布目录保留 `situation/` 的完整层级，图表脚本、地理数据和本地快照均从中读取。域名正式入口使用真实网关；如需在独立验收环境启用演示模式，可额外复制 `mobile-fixtures.json`。网关凭据由后台管理，不写入发布目录或前端源码。

## 3. 域名、HTTPS 和同源转发

1. 在 DNS 中将 `radar.jsbpia-ss.com` 指向负责 HTTPS 的入口，并确认该入口能访问现有 App 网关。
2. 为域名签发证书并配置续期。HTTPS 入口可使用现有 Nginx、负载均衡或 CDN，HTTP 访问应跳转到 HTTPS。若域名已有虚拟主机，在现有配置内合并规则，并保留已对外提供的 App 和管理后台路径。
3. 保留源码中的 `<meta name="bioradar-mobile-api" content="/api/v1/mobile/">`。先在代理服务器上核对网关的实际监听地址。网关与代理同机时可以走回环地址；跨机时使用已配置的安全内网入口或 HTTPS 上游。

以下为 **Nginx 终止 HTTPS 且网关同机**时可合入该域名 HTTPS `server` 的配置。若服务器已有这些 `location`，按现有配置合并。

```nginx
root /var/www/bioradar-web/current;
index index.html;
autoindex off;

location ^~ /api/v1/mobile/ {
    proxy_pass http://127.0.0.1:18765;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header Authorization $http_authorization;
    proxy_cache off;
}

location = /index.html {
    add_header Cache-Control "no-cache";
    try_files $uri =404;
}

location ~ \.mjs$ {
    types { application/javascript mjs; }
    add_header Cache-Control "no-cache";
    try_files $uri =404;
}

location / {
    try_files $uri $uri/ =404;
}
```

`proxy_pass` 示例末尾没有 URI，原样转发 `/api/v1/mobile/…` 路径及查询字符串。若现有配置通过单独的 HTTPS 上游提供网关，需使用该上游的 HTTPS 地址与主机名，并启用证书校验和 SNI。静态页使用 `#/login`、`#/app/pulse` 等前端路由，片段在浏览器处理。缺失的 JS、CSS 和 API 请求应返回各自的错误响应，方便定位发布问题。[Nginx proxy_pass 说明](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass)

如有 CDN，仅缓存静态文件，并确保 `/api/v1/mobile/` 直接回源。保留 API 的 Authorization、查询字符串、Range 及上游状态码，以便登录、分页和读取 PDF。

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 4. 上线验收

当前前端完成了官网、登录和工作台的交互。正式模式下，【问雷达】的提问、【关键日历】的业务数据、全局对象搜索仍待正式接口对接。目前可在本地演示模式验证这些交互。智库月报由后台发布 PDF，洞察报告日、周、月读取已发布的成刊数据。

```bash
# 网关同机时先单独确认后端就绪
curl -fsS http://127.0.0.1:18765/health/ready

curl -fsSI https://radar.jsbpia-ss.com/
curl -fsSI https://radar.jsbpia-ss.com/app.mjs
curl -fsS https://radar.jsbpia-ss.com/api/v1/mobile/radar/dashboard
```

- 首页与 JS 均应返回 200，JS 的 Content-Type 应为 JavaScript。态势请求应返回 JSON；已发布的看板数据应含 `data.snapshot_date` 和 `data.schema_version`。若 API 返回 HTML，先检查同源转发是否命中；网关 404 则检查接口版本及发布状态。
- 浏览器访问正式域名，不加 `?demo=1`。验证官网动画、登录、刷新保持登录、资讯列表、正文及证据卷宗、态势总览。洞察报告和智库月报在后端有已发布内容时，检查报告原件链接及 PDF。
- 若静态访问正常但登录失败，先看浏览器 Network 里的 API 状态码。401 检查会话或账号，404 检查代理路径和后端版本，502 检查代理到网关的地址与连通性。
- 发版时记录当前与上一版 SHA。需要回滚时，将 `current` 链接指回上一版发布目录，再重新验证首页、JS 和登录。
