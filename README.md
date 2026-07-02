# SmartOff Web

SmartOff 是一个本地可运行的智能办公网站原型，包含 PPT、交互展示、CAD、海报/视频生成四个模块。

当前原型还包含：

- 本地注册、登录、退出。
- 按账号保存任务历史。
- 本地钱包、测试充值订单、余额和流水。
- 参考附件元数据占位。
- 结果摘要下载接口。
- PPTX、HTML 网页包、DXF/DWG、PNG、MP4、视频队列等交付能力占位。

## Run

```bash
node server.js
```

Open:

```text
http://localhost:4173/index.html
http://localhost:4173/workspace.html
http://localhost:4173/ppt.html
http://localhost:4173/showcase.html
http://localhost:4173/cad.html
http://localhost:4173/media.html
```

## GitHub Pages Demo

GitHub Pages 只能托管静态页面，不能运行 `server.js`。本项目已经内置静态展示模式：

- 在 `localhost` 访问时，前端会调用本地 Node 后端。
- 在 `*.github.io` 或直接打开 HTML 时，前端会自动使用浏览器本地演示数据。
- PPT、交互展示、CAD、海报/视频模块都可以提交 prompt 并看到模拟 Agent 初稿。
- 演示登录、任务历史、展示支付占位都只保存在当前浏览器的 `localStorage`，不会产生真实账号或扣款。

启用 GitHub Pages 后，团队访问地址通常是：

```text
https://suyuz1.github.io/SmartOff/
```

## API Keys

不要把真实 API key 写进前端文件。复制 `.env.example` 为 `.env`，再填入本地环境变量：

```bash
cp .env.example .env
```

Required variables:

- `XIAOAI_API_KEY`: 用于 GPT-5.4 / GPT-5.5。
- `RIGHT_CODES_API_KEY`: 用于 Codex 和 GPT-image-2。
- `IMAGE2_SCRIPT`: 用于 GPT-image-2 的 `image2.py` 脚本路径。

后端接口：

- `GET /api/auth/me`
- `POST /api/auth/login`
- `POST /api/auth/register`
- `POST /api/auth/logout`
- `GET /api/wallet`
- `POST /api/payments/recharge`
- `POST /api/payments/{id}/mock-confirm`
- `POST /api/smartoff/task`
- `POST /api/smartoff/image`
- `GET /api/smartoff/tasks`
- `GET /api/smartoff/tasks/{id}/download`

本地账号、任务历史、钱包、充值订单和流水保存在 `.data/`，这个目录已经加入 `.gitignore`。

当前支付是 `alipay_mock` 本地测试模式，不会真实扣款。正式接入支付宝时，需要把
`POST /api/payments/{id}/mock-confirm` 替换为支付宝 `notify_url` 异步通知验签和入账逻辑。
