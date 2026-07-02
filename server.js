const childProcess = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const https = require("https");
const path = require("path");

const rootDir = __dirname;
const dataDir = path.join(rootDir, ".data");
const usersDbPath = path.join(dataDir, "users.json");
const tasksDbPath = path.join(dataDir, "tasks.json");
const walletsDbPath = path.join(dataDir, "wallets.json");
const paymentsDbPath = path.join(dataDir, "payments.json");
const ledgerDbPath = path.join(dataDir, "wallet-ledger.json");
const sessionCookieName = "smartoff_session";
const sessions = new Map();

loadLocalEnv();

const port = Number(process.env.PORT || 4173);
const maxBodyBytes = 1024 * 1024;

const config = {
  xiaoaiBaseUrl: process.env.XIAOAI_BASE_URL || "https://xiaoai.plus/v1",
  rightCodesCodexBaseUrl:
    process.env.RIGHT_CODES_CODEX_BASE_URL || "https://www.right.codes/v1",
  rightCodesCodexModel: process.env.RIGHT_CODES_CODEX_MODEL || "codex",
  image2BaseUrl: process.env.IMAGE2_BASE_URL || "https://www.right.codes/draw",
  image2Model: process.env.IMAGE2_MODEL || "gpt-image-2",
  image2Python: process.env.IMAGE2_PYTHON || "python3",
  image2Script: process.env.IMAGE2_SCRIPT || "",
  image2Size: process.env.IMAGE2_SIZE || "768x768",
};

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const engines = {
  "xiaoai:gpt-5.4": {
    label: "GPT-5.4",
    model: "gpt-5.4",
    baseUrl: config.xiaoaiBaseUrl,
    service: "xiaoai",
    keyEnv: "XIAOAI_API_KEY",
  },
  "xiaoai:gpt-5.5": {
    label: "GPT-5.5",
    model: "gpt-5.5",
    baseUrl: config.xiaoaiBaseUrl,
    service: "xiaoai",
    keyEnv: "XIAOAI_API_KEY",
  },
  "rightcode:codex": {
    label: "Codex",
    model: config.rightCodesCodexModel,
    baseUrl: config.rightCodesCodexBaseUrl,
    service: "rightcode",
    keyEnv: "RIGHT_CODES_API_KEY",
  },
};

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (request.method === "GET" && url.pathname === "/api/auth/me") {
      const user = getSessionUser(request);
      sendJson(response, 200, { ok: true, user: user ? publicUser(user) : null });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/register") {
      const body = await readJsonBody(request);
      const result = handleRegister(body);
      sendJson(response, 200, result.payload, { "Set-Cookie": result.cookie });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/login") {
      const body = await readJsonBody(request);
      const result = handleLogin(body);
      sendJson(response, 200, result.payload, { "Set-Cookie": result.cookie });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/logout") {
      handleLogout(request);
      sendJson(response, 200, { ok: true }, { "Set-Cookie": expireSessionCookie() });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/health") {
      sendJson(response, 200, {
        ok: true,
        service: "SmartOff local server",
        engines: Object.keys(engines),
        image2Configured: Boolean(config.image2Script),
        authReady: true,
        walletReady: true,
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/wallet") {
      const user = requireUser(request);
      sendJson(response, 200, {
        ok: true,
        wallet: getWalletSnapshot(user.id),
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/payments/recharge") {
      const user = requireUser(request);
      const body = await readJsonBody(request);
      sendJson(response, 200, createRechargePayment(user.id, body));
      return;
    }

    const mockPaymentMatch = url.pathname.match(/^\/api\/payments\/([^/]+)\/mock-confirm$/);
    if (request.method === "POST" && mockPaymentMatch) {
      const user = requireUser(request);
      sendJson(response, 200, confirmMockPayment(user.id, mockPaymentMatch[1]));
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/smartoff/tasks") {
      const user = requireUser(request);
      sendJson(response, 200, {
        ok: true,
        tasks: listUserTasks(user.id),
      });
      return;
    }

    const taskDownloadMatch = url.pathname.match(/^\/api\/smartoff\/tasks\/([^/]+)\/download$/);
    if (request.method === "GET" && taskDownloadMatch) {
      const user = requireUser(request);
      sendTaskDownload(response, user.id, taskDownloadMatch[1]);
      return;
    }

    const taskDetailMatch = url.pathname.match(/^\/api\/smartoff\/tasks\/([^/]+)$/);
    if (request.method === "GET" && taskDetailMatch) {
      const user = requireUser(request);
      const task = getUserTask(user.id, taskDetailMatch[1]);
      sendJson(response, 200, { ok: true, task });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/smartoff/task") {
      const body = await readJsonBody(request);
      const result = await handleTaskRoute(request, body);
      sendJson(response, 200, result);
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/smartoff/image") {
      const body = await readJsonBody(request);
      const result = await handleImageRoute(request, body);
      sendJson(response, 200, result);
      return;
    }

    if (request.method === "GET" || request.method === "HEAD") {
      serveStatic(request, response, url.pathname);
      return;
    }

    sendJson(response, 405, { ok: false, error: "Method not allowed" });
  } catch (error) {
    sendJson(response, error.statusCode || 500, {
      ok: false,
      error: error.message || "Server error",
      setup: error.setup,
    });
  }
});

server.listen(port, () => {
  console.log(`SmartOff server running at http://localhost:${port}/index.html`);
});

function loadLocalEnv() {
  const envPath = path.join(rootDir, ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }

    const index = trimmed.indexOf("=");
    if (index === -1) {
      return;
    }

    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!process.env[key]) {
      process.env[key] = value;
    }
  });
}

function serveStatic(request, response, pathname) {
  const safePath = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
  const filePath = path.normalize(path.join(rootDir, safePath));
  const rootPath = `${rootDir}${path.sep}`;

  if (filePath !== rootDir && !filePath.startsWith(rootPath)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  const contentType = mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  response.writeHead(200, { "Content-Type": contentType });
  if (request.method === "HEAD") {
    response.end();
    return;
  }

  fs.createReadStream(filePath).pipe(response);
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    request.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBodyBytes) {
        reject(withStatus(new Error("Request body too large"), 413));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });

    request.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8") || "{}";
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(withStatus(new Error("Invalid JSON body"), 400));
      }
    });

    request.on("error", reject);
  });
}

function handleRegister(input) {
  const name = sanitizeName(input.name);
  const email = normalizeEmail(input.email);
  const password = String(input.password || "");

  if (!name) {
    throw withStatus(new Error("请输入账号名称。"), 400);
  }
  if (!email || !email.includes("@")) {
    throw withStatus(new Error("请输入有效邮箱。"), 400);
  }
  if (password.length < 6) {
    throw withStatus(new Error("密码至少需要 6 位。"), 400);
  }

  const users = readUsers();
  if (users.some((user) => user.email === email)) {
    throw withStatus(new Error("这个邮箱已经注册。"), 409);
  }

  const passwordRecord = hashPassword(password);
  const user = {
    id: createId("usr"),
    name,
    email,
    role: "owner",
    passwordSalt: passwordRecord.salt,
    passwordHash: passwordRecord.hash,
    createdAt: new Date().toISOString(),
  };

  users.push(user);
  writeUsers(users);

  const token = createSession(user.id);
  return {
    payload: { ok: true, user: publicUser(user) },
    cookie: makeSessionCookie(token),
  };
}

function handleLogin(input) {
  const email = normalizeEmail(input.email);
  const password = String(input.password || "");
  const user = readUsers().find((item) => item.email === email);

  if (!user || !verifyPassword(password, user)) {
    throw withStatus(new Error("邮箱或密码不正确。"), 401);
  }

  const token = createSession(user.id);
  return {
    payload: { ok: true, user: publicUser(user) },
    cookie: makeSessionCookie(token),
  };
}

function handleLogout(request) {
  const token = parseCookies(request.headers.cookie || "")[sessionCookieName];
  if (token) {
    sessions.delete(token);
  }
}

function getWalletSnapshot(userId) {
  const wallet = ensureWallet(userId);
  const ledger = readLedger()
    .filter((item) => item.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30)
    .map(publicLedgerItem);
  const payments = readPayments()
    .filter((payment) => payment.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20)
    .map(publicPayment);

  return {
    balanceCents: wallet.balanceCents,
    balanceText: formatMoney(wallet.balanceCents),
    ledger,
    payments,
  };
}

function createRechargePayment(userId, input) {
  const amountCents = parseAmountCents(input.amountYuan);
  if (amountCents < 100) {
    throw withStatus(new Error("充值金额至少 1 元。"), 400);
  }
  if (amountCents > 500000) {
    throw withStatus(new Error("本地测试单笔充值不能超过 5000 元。"), 400);
  }

  ensureWallet(userId);

  const now = new Date().toISOString();
  const payments = readPayments();
  const payment = {
    id: createId("pay"),
    userId,
    provider: "alipay_mock",
    outTradeNo: createOutTradeNo(),
    alipayTradeNo: "",
    amountCents,
    status: "pending",
    subject: "SmartOff 账户充值",
    createdAt: now,
    paidAt: "",
  };

  payments.push(payment);
  writePayments(payments);

  return {
    ok: true,
    payment: publicPayment(payment),
    wallet: getWalletSnapshot(userId),
    checkout: {
      mode: "mock",
      providerLabel: "支付宝测试支付",
      message: "本地测试模式，不会真实扣款。点击确认后会模拟支付宝异步通知入账。",
    },
  };
}

function confirmMockPayment(userId, paymentId) {
  const payments = readPayments();
  const index = payments.findIndex((payment) => payment.id === paymentId && payment.userId === userId);
  if (index === -1) {
    throw withStatus(new Error("充值订单不存在或无权访问。"), 404);
  }

  const payment = payments[index];
  if (payment.status === "paid") {
    return {
      ok: true,
      payment: publicPayment(payment),
      wallet: getWalletSnapshot(userId),
      message: "该订单已经入账。",
    };
  }
  if (payment.status !== "pending") {
    throw withStatus(new Error("当前订单状态不能确认支付。"), 409);
  }

  const wallets = readWallets();
  const walletIndex = wallets.findIndex((wallet) => wallet.userId === userId);
  const wallet =
    walletIndex === -1
      ? { id: createId("wallet"), userId, balanceCents: 0, createdAt: new Date().toISOString(), updatedAt: "" }
      : wallets[walletIndex];

  const newBalance = wallet.balanceCents + payment.amountCents;
  const now = new Date().toISOString();

  wallet.balanceCents = newBalance;
  wallet.updatedAt = now;
  if (walletIndex === -1) {
    wallets.push(wallet);
  } else {
    wallets[walletIndex] = wallet;
  }

  payment.status = "paid";
  payment.paidAt = now;
  payment.alipayTradeNo = `MOCK_ALIPAY_${Date.now()}`;
  payments[index] = payment;

  const ledger = readLedger();
  ledger.push({
    id: createId("ledger"),
    userId,
    type: "recharge",
    amountCents: payment.amountCents,
    balanceAfterCents: newBalance,
    relatedPaymentId: payment.id,
    relatedTaskId: "",
    note: "支付宝测试充值入账",
    createdAt: now,
  });

  writeWallets(wallets);
  writePayments(payments);
  writeLedger(ledger);

  return {
    ok: true,
    payment: publicPayment(payment),
    wallet: getWalletSnapshot(userId),
    message: "测试支付已完成，余额已入账。",
  };
}

async function handleTaskRoute(request, input) {
  const user = getSessionUser(request);
  const record = user ? createTaskRecord(user.id, "task", input) : null;

  try {
    const result = await handleTask(input);
    if (!record) {
      return result;
    }

    const updated = updateTaskRecord(record.id, {
      status: "completed",
      engine: result.engine || input.engine || "",
      model: result.model || "",
      providerTaskId: result.taskId || "",
      summary: result.summary || "",
      raw: result.raw || "",
    });

    return Object.assign({}, result, {
      historyItem: toHistoryItem(updated),
      downloadUrl: `/api/smartoff/tasks/${updated.id}/download`,
    });
  } catch (error) {
    if (record) {
      updateTaskRecord(record.id, {
        status: "failed",
        error: error.setup || error.message || "任务处理失败。",
      });
    }
    throw error;
  }
}

async function handleImageRoute(request, input) {
  const user = getSessionUser(request);
  const record = user ? createTaskRecord(user.id, "image", input) : null;

  try {
    const result = await handleImage(input);
    if (!record) {
      return result;
    }

    const updated = updateTaskRecord(record.id, {
      status: "completed",
      model: result.model || config.image2Model,
      summary: result.message || "视觉素材已生成。",
      outputUrl: result.imageUrl || "",
    });

    return Object.assign({}, result, {
      historyItem: toHistoryItem(updated),
      downloadUrl: `/api/smartoff/tasks/${updated.id}/download`,
    });
  } catch (error) {
    if (record) {
      updateTaskRecord(record.id, {
        status: "failed",
        error: error.setup || error.message || "视觉素材生成失败。",
      });
    }
    throw error;
  }
}

async function handleTask(input) {
  const engineId = input.engine || "xiaoai:gpt-5.4";
  const engine = engines[engineId];
  if (!engine) {
    throw withStatus(new Error(`Unsupported engine: ${engineId}`), 400);
  }

  const apiKey = getApiKey(engine.service);
  if (!apiKey) {
    throw withStatus(
      withSetup(
        new Error(`Missing ${engine.keyEnv}. Add it to .env or export it before starting the server.`),
        `Set ${engine.keyEnv} for ${engine.label}.`
      ),
      503
    );
  }

  const payload = {
    model: engine.model,
    messages: buildMessages(input),
    temperature: 0.35,
    max_tokens: 1800,
    stream: false,
  };

  if (engine.service === "xiaoai") {
    payload.response_format = { type: "json_object" };
  }

  const response = await postJson(`${engine.baseUrl.replace(/\/$/, "")}/chat/completions`, apiKey, payload);
  const content =
    response &&
    response.choices &&
    response.choices[0] &&
    response.choices[0].message &&
    response.choices[0].message.content;

  return normalizeTaskResponse(content, input, engine);
}

function buildMessages(input) {
  const moduleNames = {
    ppt: "PPT 演示文稿",
    cad: "CAD 辅助绘图",
    poster_video: "海报/视频生成",
    showcase: "网页版交互展示",
  };
  const moduleName = moduleNames[input.module] || moduleNames.ppt;
  return [
    {
      role: "system",
      content: [
        "你是 SmartOff 的强力智能办公 Agent。",
        "你的目标不是泛泛建议，而是把用户 prompt 直接推进到可执行初稿。",
        "必须输出 JSON 对象，不要输出 markdown 代码块。",
        "JSON 字段包括 summary, outline, deliverables, nextSteps, interfaceNotes。",
        "outline 要足够具体，能让用户继续制作第一版成品。",
        "deliverables 要写清楚本轮能交付什么，以及后续可导出哪些文件。",
        "如果模块是 PPT，请输出页面结构、逐页标题、核心文案、图表建议和视觉风格。",
        "如果模块是 CAD，请输出图层、对象清单、关键尺寸、标注逻辑、绘图步骤和可脚本化结构。",
        "如果模块是海报/视频生成，请输出海报方向、视频脚本、镜头分镜、关键帧提示词，并说明哪些内容可交给 GPT-image-2 生成。",
        "如果模块是网页版交互展示，请输出信息架构、页面区块、关键文案、交互设计、响应式布局建议、HTML/CSS/JS 生成计划，并说明哪些部分适合交给 Codex 生成代码。",
      ].join("\n"),
    },
    {
      role: "user",
      content: JSON.stringify(
        {
          module: moduleName,
          title: input.title || "",
          prompt: input.prompt || "",
          depth: input.depth || "balanced",
          review: input.review || "on",
          options: input.options || {},
          attachments: normalizeAttachments(input.attachments),
          requiredLanguage: "zh-CN",
        },
        null,
        2
      ),
    },
  ];
}

function normalizeTaskResponse(content, input, engine) {
  const taskId = `SO-${Date.now().toString().slice(-6)}`;
  const parsed = parseModelJson(content);

  if (parsed) {
    return {
      ok: true,
      taskId,
      engine: engine.label,
      model: engine.model,
      summary: formatTaskResult(parsed, engine),
      raw: parsed,
    };
  }

  return {
    ok: true,
    taskId,
    engine: engine.label,
    model: engine.model,
    summary:
      content ||
      `${fallbackModuleLabel(input.module)} 任务已返回，但模型响应为空。`,
    raw: content || "",
  };
}

function parseModelJson(content) {
  if (!content || typeof content !== "string") {
    return null;
  }

  const cleaned = content
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (error) {
    return null;
  }
}

function formatTaskResult(result, engine) {
  const lines = [
    `SmartOff 已通过 ${engine.label} 返回任务结果`,
    "",
    `摘要：${stringifyValue(result.summary)}`,
  ];

  addList(lines, "结构建议", result.outline);
  addList(lines, "交付物", result.deliverables);
  addList(lines, "下一步", result.nextSteps);
  addList(lines, "接口备注", result.interfaceNotes);

  return lines.join("\n");
}

function addList(lines, title, value) {
  if (!value) {
    return;
  }
  lines.push("", `${title}：`);
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      lines.push(`${index + 1}. ${stringifyValue(item)}`);
    });
    return;
  }
  lines.push(stringifyValue(value));
}

function stringifyValue(value) {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  return JSON.stringify(value, null, 2);
}

async function handleImage(input) {
  const apiKey = getApiKey("rightcode");
  if (!apiKey) {
    throw withStatus(
      withSetup(
        new Error("Missing RIGHT_CODES_API_KEY. Add it to .env or export it before starting the server."),
        "Set RIGHT_CODES_API_KEY for GPT-image-2."
      ),
      503
    );
  }

  if (!config.image2Script || !fs.existsSync(config.image2Script)) {
    throw withStatus(
      withSetup(
        new Error("GPT-image-2 CLI is not configured on this machine."),
        "Set IMAGE2_SCRIPT to the image2.py path from docs/api_call_code_reference.md."
      ),
      501
    );
  }

  const outputDir = path.join(rootDir, "generated");
  fs.mkdirSync(outputDir, { recursive: true });

  const filename = `image2-${Date.now()}.png`;
  const outputPath = path.join(outputDir, filename);
  const referenceImage = path.join(rootDir, "assets", "hero-smartoff.png");
  const prompt =
    input.prompt ||
    "Generate a futuristic SmartOff intelligent office poster or video keyframe with PPT panels, CAD blueprints, and a central AI workflow core.";
  const finalPrompt = [
    input.assetType === "video" ? "Asset type: video keyframe / storyboard frame." : "Asset type: poster / cover visual.",
    "Brand: SmartOff intelligent office platform.",
    prompt,
    "Avoid random text, watermarks, logos, malformed letters, and clutter.",
  ].join("\n");

  const args = [];
  if (fs.existsSync(referenceImage)) {
    args.push("--image", referenceImage);
  }
  args.push(
    "--n",
    "1",
    "--size",
    input.size || config.image2Size,
    "--timeout",
    "420",
    "--max-retries-524",
    "6",
    "--base-url",
    config.image2BaseUrl,
    "--model",
    config.image2Model,
    "--prompt",
    finalPrompt,
    "--output",
    outputPath,
    "--output-dir",
    outputDir
  );

  await runProcess(config.image2Python, [config.image2Script].concat(args), {
    RIGHT_CODES_API_KEY: apiKey,
    OPENAI_API_KEY: apiKey,
  });

  return {
    ok: true,
    model: config.image2Model,
    imageUrl: `/generated/${filename}`,
    message: "GPT-image-2 image generated.",
  };
}

function createTaskRecord(userId, kind, input) {
  const now = new Date().toISOString();
  const tasks = readTasks();
  const record = {
    id: createId("task"),
    userId,
    kind,
    module: input.module || "poster_video",
    title: normalizeTitle(input.title) || buildFallbackTitle(kind, input),
    prompt: String(input.prompt || "").slice(0, 12000),
    depth: input.depth || "",
    review: input.review || "",
    engine: input.engine || "",
    assetType: input.assetType || "",
    attachments: normalizeAttachments(input.attachments),
    status: "running",
    createdAt: now,
    updatedAt: now,
    providerTaskId: "",
    model: "",
    summary: "",
    raw: "",
    outputUrl: "",
    error: "",
  };

  tasks.push(record);
  writeTasks(tasks);
  return record;
}

function updateTaskRecord(taskId, patch) {
  const tasks = readTasks();
  const index = tasks.findIndex((task) => task.id === taskId);
  if (index === -1) {
    return null;
  }

  tasks[index] = Object.assign({}, tasks[index], patch, {
    updatedAt: new Date().toISOString(),
  });
  writeTasks(tasks);
  return tasks[index];
}

function listUserTasks(userId) {
  return readTasks()
    .filter((task) => task.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50)
    .map(toHistoryItem);
}

function getUserTask(userId, taskId) {
  const task = readTasks().find((item) => item.userId === userId && item.id === taskId);
  if (!task) {
    throw withStatus(new Error("任务不存在或无权访问。"), 404);
  }
  return toTaskDetail(task);
}

function sendTaskDownload(response, userId, taskId) {
  const task = getUserTask(userId, taskId);
  const text = formatTaskDownload(task);
  response.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Disposition": `attachment; filename="smartoff-${task.id}.txt"`,
  });
  response.end(text);
}

function formatTaskDownload(task) {
  const lines = [
    "SmartOff 任务结果",
    "",
    `任务名称：${task.title}`,
    `模块：${moduleLabel(task.module, task.kind)}`,
    `状态：${statusLabel(task.status)}`,
    `创建时间：${formatTime(task.createdAt)}`,
    "",
    "需求描述：",
    task.prompt || "无",
    "",
    "结果摘要：",
    task.summary || task.error || "该任务暂无结果。",
  ];

  if (task.outputUrl) {
    lines.push("", `输出地址：${task.outputUrl}`);
  }
  if (task.attachments && task.attachments.length) {
    lines.push("", "附件：");
    task.attachments.forEach((file, index) => {
      lines.push(`${index + 1}. ${file.name}`);
    });
  }

  return lines.join("\n");
}

function toHistoryItem(task) {
  return {
    id: task.id,
    kind: task.kind,
    module: task.module,
    title: task.title,
    status: task.status,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    engine: task.engine,
    model: task.model,
    assetType: task.assetType,
    summary: task.summary,
    error: task.error,
    outputUrl: task.outputUrl,
    attachments: task.attachments || [],
    downloadUrl:
      task.status === "completed" || task.status === "failed"
        ? `/api/smartoff/tasks/${task.id}/download`
        : "",
  };
}

function toTaskDetail(task) {
  return Object.assign({}, toHistoryItem(task), {
    prompt: task.prompt,
    depth: task.depth,
    review: task.review,
    providerTaskId: task.providerTaskId,
    raw: task.raw,
  });
}

function readUsers() {
  return readJsonList(usersDbPath);
}

function writeUsers(users) {
  writeJsonList(usersDbPath, users);
}

function readTasks() {
  return readJsonList(tasksDbPath);
}

function writeTasks(tasks) {
  writeJsonList(tasksDbPath, tasks);
}

function readWallets() {
  return readJsonList(walletsDbPath);
}

function writeWallets(wallets) {
  writeJsonList(walletsDbPath, wallets);
}

function readPayments() {
  return readJsonList(paymentsDbPath);
}

function writePayments(payments) {
  writeJsonList(paymentsDbPath, payments);
}

function readLedger() {
  return readJsonList(ledgerDbPath);
}

function writeLedger(ledger) {
  writeJsonList(ledgerDbPath, ledger);
}

function readJsonList(filePath) {
  ensureDataStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function writeJsonList(filePath, value) {
  ensureDataStore();
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
}

function ensureDataStore() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(usersDbPath)) {
    fs.writeFileSync(usersDbPath, "[]");
  }
  if (!fs.existsSync(tasksDbPath)) {
    fs.writeFileSync(tasksDbPath, "[]");
  }
  if (!fs.existsSync(walletsDbPath)) {
    fs.writeFileSync(walletsDbPath, "[]");
  }
  if (!fs.existsSync(paymentsDbPath)) {
    fs.writeFileSync(paymentsDbPath, "[]");
  }
  if (!fs.existsSync(ledgerDbPath)) {
    fs.writeFileSync(ledgerDbPath, "[]");
  }
}

function createId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

function createOutTradeNo() {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:TZ.]/g, "")
    .slice(0, 14);
  return `SO${stamp}${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function ensureWallet(userId) {
  const wallets = readWallets();
  const existing = wallets.find((wallet) => wallet.userId === userId);
  if (existing) {
    return existing;
  }

  const wallet = {
    id: createId("wallet"),
    userId,
    balanceCents: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  wallets.push(wallet);
  writeWallets(wallets);
  return wallet;
}

function parseAmountCents(value) {
  const raw = String(value || "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw withStatus(new Error("请输入有效的充值金额。"), 400);
  }
  const parts = raw.split(".");
  const yuan = Number(parts[0]);
  const cents = Number((parts[1] || "").padEnd(2, "0").slice(0, 2));
  return yuan * 100 + cents;
}

function formatMoney(cents) {
  return `¥${(Number(cents || 0) / 100).toFixed(2)}`;
}

function publicPayment(payment) {
  return {
    id: payment.id,
    provider: payment.provider,
    providerLabel: payment.provider === "alipay_mock" ? "支付宝测试" : payment.provider,
    outTradeNo: payment.outTradeNo,
    alipayTradeNo: payment.alipayTradeNo,
    amountCents: payment.amountCents,
    amountText: formatMoney(payment.amountCents),
    status: payment.status,
    subject: payment.subject,
    createdAt: payment.createdAt,
    paidAt: payment.paidAt,
  };
}

function publicLedgerItem(item) {
  return {
    id: item.id,
    type: item.type,
    typeLabel: ledgerTypeLabel(item.type),
    amountCents: item.amountCents,
    amountText: formatSignedMoney(item.amountCents),
    balanceAfterCents: item.balanceAfterCents,
    balanceAfterText: formatMoney(item.balanceAfterCents),
    relatedPaymentId: item.relatedPaymentId,
    relatedTaskId: item.relatedTaskId,
    note: item.note,
    createdAt: item.createdAt,
  };
}

function ledgerTypeLabel(type) {
  const labels = {
    recharge: "充值",
    consume: "消费",
    refund: "退款",
    adjustment: "调整",
  };
  return labels[type] || type;
}

function formatSignedMoney(cents) {
  const value = Number(cents || 0);
  const prefix = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${prefix}${formatMoney(Math.abs(value))}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 32, "sha256").toString("hex");
  return { salt, hash };
}

function verifyPassword(password, user) {
  if (!user.passwordSalt || !user.passwordHash) {
    return false;
  }
  const hash = crypto.pbkdf2Sync(password, user.passwordSalt, 100000, 32, "sha256").toString("hex");
  const expected = Buffer.from(user.passwordHash, "hex");
  const actual = Buffer.from(hash, "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, {
    userId,
    createdAt: Date.now(),
  });
  return token;
}

function getSessionUser(request) {
  const token = parseCookies(request.headers.cookie || "")[sessionCookieName];
  if (!token) {
    return null;
  }

  const session = sessions.get(token);
  if (!session) {
    return null;
  }

  const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
  if (Date.now() - session.createdAt > maxAgeMs) {
    sessions.delete(token);
    return null;
  }

  return readUsers().find((user) => user.id === session.userId) || null;
}

function requireUser(request) {
  const user = getSessionUser(request);
  if (!user) {
    throw withStatus(new Error("请先登录 SmartOff 账号。"), 401);
  }
  return user;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || "member",
    createdAt: user.createdAt,
  };
}

function parseCookies(header) {
  return header.split(";").reduce((cookies, part) => {
    const index = part.indexOf("=");
    if (index === -1) {
      return cookies;
    }
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    cookies[key] = decodeURIComponent(value);
    return cookies;
  }, {});
}

function makeSessionCookie(token) {
  return `${sessionCookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`;
}

function expireSessionCookie() {
  return `${sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function sanitizeName(value) {
  return String(value || "").trim().slice(0, 40);
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase().slice(0, 120);
}

function normalizeTitle(value) {
  return String(value || "").trim().slice(0, 80);
}

function normalizeAttachments(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.slice(0, 8).map((file) => ({
    name: String(file.name || "未命名附件").slice(0, 120),
    type: String(file.type || "").slice(0, 80),
    size: Number(file.size || 0),
    lastModified: Number(file.lastModified || 0),
  }));
}

function buildFallbackTitle(kind, input) {
  if (kind === "image") {
    return input.assetType === "video" ? "视频关键帧生成" : "海报视觉生成";
  }
  const text = String(input.prompt || "").trim();
  return text ? text.slice(0, 28) : "未命名 SmartOff 任务";
}

function moduleLabel(moduleId, kind) {
  if (kind === "image") {
    return "海报/视频视觉生成";
  }
  if (moduleId === "cad") {
    return "CAD";
  }
  if (moduleId === "poster_video") {
    return "海报/视频";
  }
  if (moduleId === "showcase") {
    return "交互展示";
  }
  return "PPT";
}

function fallbackModuleLabel(moduleId) {
  if (moduleId === "cad") {
    return "CAD";
  }
  if (moduleId === "poster_video") {
    return "海报/视频";
  }
  if (moduleId === "showcase") {
    return "交互展示";
  }
  return "PPT";
}

function statusLabel(status) {
  const labels = {
    running: "处理中",
    completed: "已完成",
    failed: "失败",
  };
  return labels[status] || status;
}

function formatTime(value) {
  if (!value) {
    return "";
  }
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}

function postJson(urlString, apiKey, payload) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const body = JSON.stringify(payload);
    const client = url.protocol === "https:" ? https : http;

    const request = client.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          Authorization: `Bearer ${apiKey}`,
        },
        timeout: 90000,
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          if (response.statusCode >= 400) {
            reject(withStatus(new Error(`API error ${response.statusCode}: ${text.slice(0, 1200)}`), 502));
            return;
          }
          try {
            resolve(JSON.parse(text));
          } catch (error) {
            reject(withStatus(new Error(`API returned invalid JSON: ${text.slice(0, 1200)}`), 502));
          }
        });
      }
    );

    request.on("timeout", () => {
      request.destroy(withStatus(new Error("API request timed out"), 504));
    });
    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

function runProcess(command, args, extraEnv) {
  return new Promise((resolve, reject) => {
    const child = childProcess.spawn(command, args, {
      cwd: rootDir,
      env: Object.assign({}, process.env, extraEnv),
    });
    const stdout = [];
    const stderr = [];

    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve(Buffer.concat(stdout).toString("utf8"));
        return;
      }
      const message = Buffer.concat(stderr).toString("utf8") || `Process failed with code ${code}`;
      reject(withStatus(new Error(message.slice(0, 1600)), 502));
    });
  });
}

function getApiKey(service) {
  if (service === "xiaoai") {
    return process.env.XIAOAI_API_KEY || process.env.OPENAI_API_KEY || "";
  }
  return (
    process.env.RIGHT_CODES_API_KEY ||
    process.env.RIGHTCODE_API_KEY ||
    process.env.IMAGE2_API_KEY ||
    process.env.OPENAI_API_KEY ||
    ""
  );
}

function sendJson(response, statusCode, payload, headers) {
  response.writeHead(
    statusCode,
    Object.assign({ "Content-Type": "application/json; charset=utf-8" }, headers || {})
  );
  response.end(JSON.stringify(payload, null, 2));
}

function withStatus(error, statusCode) {
  error.statusCode = statusCode;
  return error;
}

function withSetup(error, setup) {
  error.setup = setup;
  return error;
}
