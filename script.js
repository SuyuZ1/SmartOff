const modeButtons = document.querySelectorAll(".mode-button");
const taskForm = document.querySelector("#task-form");
const promptInput = document.querySelector("#task-prompt");
const titleInput = document.querySelector("#task-title");
const taskFilesInput = document.querySelector("#task-files");
const attachmentList = document.querySelector("#attachment-list");
const resultStatus = document.querySelector("#result-status");
const resultOutput = document.querySelector("#result-output");
const resultDownload = document.querySelector("#result-download");
const statusDot = document.querySelector(".status-dot");
const submitButton = taskForm ? taskForm.querySelector(".submit-button") : null;
const imageForm = document.querySelector("#image-form");
const imageStatus = document.querySelector("#image-status");
const imageOutput = document.querySelector("#image-output");
const imageDownload = document.querySelector("#image-download");
const generatedImage = document.querySelector("#generated-image");
const imageStatusDot = document.querySelector(".image-status-dot");
const authOpenButton = document.querySelector("#auth-open");
const authModal = document.querySelector("#auth-modal");
const authForm = document.querySelector("#auth-form");
const authTabs = document.querySelectorAll(".auth-tab");
const authNameField = document.querySelector(".auth-name-field");
const authTitle = document.querySelector("#auth-title");
const authMessage = document.querySelector("#auth-message");
const accountName = document.querySelector("#account-name");
const accountCopy = document.querySelector("#account-copy");
const accountCardAction = document.querySelector("#account-card-action");
const refreshHistoryButton = document.querySelector("#refresh-history");
const taskHistoryList = document.querySelector("#task-history-list");
const walletBalance = document.querySelector("#wallet-balance");
const walletForm = document.querySelector("#wallet-form");
const walletAmountInput = document.querySelector("#recharge-amount");
const walletMessage = document.querySelector("#wallet-message");
const walletLedgerList = document.querySelector("#wallet-ledger-list");
const paymentModal = document.querySelector("#payment-modal");
const paymentAmount = document.querySelector("#payment-amount");
const paymentOrder = document.querySelector("#payment-order");
const paymentConfirm = document.querySelector("#payment-confirm");
const heroCanvas = document.querySelector("#hero-canvas");

let activeMode = document.body.dataset.module || "ppt";
let authMode = "login";
let currentUser = null;
let historyItems = [];
let activePayment = null;

const localHostnames = new Set(["localhost", "127.0.0.1", "::1"]);
const isStaticDemo =
  window.location.protocol === "file:" || !localHostnames.has(window.location.hostname);

const demoKeys = {
  user: "smartoff_demo_user",
  tasks: "smartoff_demo_tasks",
  wallet: "smartoff_demo_wallet",
};

const demoDefaultUser = {
  id: "demo-user",
  name: "SmartOff 演示账号",
  email: "demo@smartoff.ai",
  demo: true,
};

const modeDefaults = {
  ppt: {
    title: "新能源公司年度经营汇报",
    prompt:
      "请帮我生成一份 12 页左右的 PPT，面向董事会汇报，内容包括市场增长、产品路线、财务摘要和下一阶段计划，风格要专业、有科技感。",
  },
  cad: {
    title: "智能会议室平面布局图",
    prompt:
      "请帮我整理一份 CAD 绘图需求，空间约 12m x 8m，需要会议桌、显示屏、摄像头、声学墙面、走线和尺寸标注，输出图层建议和绘图步骤。",
  },
  poster_video: {
    title: "SmartOff 产品发布海报与短视频",
    prompt:
      "请帮我生成一个海报/短视频创意方案，主题是 SmartOff 智能办公平台发布，目标受众是企业管理者和办公效率团队，需要包含海报主视觉方向、宣传文案、15 秒短视频脚本和关键帧提示词。",
  },
  showcase: {
    title: "SmartOff 产品发布网页版展示",
    prompt:
      "请帮我生成一个可分享的 HTML 网页版展示稿，用于介绍 SmartOff 智能办公平台。需要包含首屏、能力模块、工作流、典型场景、价值总结和行动入口，整体风格要高级、有科技感、适合给客户或投资人在线查看。",
  },
};

const moduleNames = {
  ppt: "PPT",
  cad: "CAD",
  poster_video: "海报/视频",
  showcase: "交互展示",
};

const idleMessages = {
  ppt: "把演示目标、受众和素材告诉 PPT Agent。这里会返回可直接进入 PPT 初稿制作的结构、页面文案和交付清单。",
  cad: "把空间、尺寸、对象和制图约束告诉 CAD Agent。这里会返回图层、对象清单、标注逻辑和自动化脚本方向。",
  poster_video: "把主题、画面风格和投放场景告诉 Media Agent。这里会返回海报方向、视频脚本、关键帧提示词和素材生成计划。",
  showcase: "把展示目标、受众和内容素材告诉 Showcase Agent。这里会返回网页版展示稿的信息架构、页面区块、交互建议和 HTML 生成计划。",
};

const statusNames = {
  running: "处理中",
  completed: "已完成",
  failed: "失败",
};

function setMode(nextMode) {
  activeMode = nextMode;

  modeButtons.forEach((button) => {
    const isActive = button.dataset.mode === nextMode;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });

  if (titleInput && promptInput && modeDefaults[nextMode]) {
    titleInput.value = modeDefaults[nextMode].title;
    promptInput.value = modeDefaults[nextMode].prompt;
  }

  setResultIdle();
}

function setResultIdle() {
  if (!resultStatus || !resultOutput) {
    return;
  }
  resultStatus.textContent = "等待输入";
  resultOutput.textContent = idleMessages[activeMode] || "输入需求后提交。这里会展示 Agent 返回的初稿结果。";
  if (resultDownload) {
    resultDownload.hidden = true;
    resultDownload.removeAttribute("href");
  }
  if (statusDot) {
    statusDot.classList.remove("active");
  }
}

function buildMockResponse(payload) {
  if (payload.module === "poster_video") {
    return [
      "SmartOff 已生成海报/视频任务草案",
      "",
      "建议输出：",
      "1. 海报：主标题、视觉主题、画面层级、配色与版式",
      "2. 视频：15 秒脚本、镜头节奏、字幕文案、转场提示",
      "3. 关键帧：可交给 GPT-image-2 的封面图或分镜提示词",
      "",
      "后续真实接口可返回：海报 PNG、视频关键帧、分镜脚本、成片任务地址。",
    ].join("\n");
  }

  if (payload.module === "ppt") {
    return [
      "SmartOff 已生成 PPT 任务草案",
      "",
      "建议结构：",
      "1. 封面：年度经营汇报与核心结论",
      "2. 市场增长：行业趋势、客户变化、竞争态势",
      "3. 产品路线：现有产品表现、下一阶段里程碑",
      "4. 财务摘要：收入、成本、现金流、关键风险",
      "5. 行动计划：季度目标、负责人、验收指标",
      "",
      "后续真实接口可返回：页面大纲、逐页文案、图表配置、PPTX 文件地址。",
    ].join("\n");
  }

  if (payload.module === "showcase") {
    return [
      "SmartOff 已生成 Showcase 网页展示任务草案",
      "",
      "建议输出：",
      "1. 首屏：核心标题、价值主张、行动按钮和动态视觉方向",
      "2. 内容区：能力模块、工作流、场景案例、数据亮点和 CTA",
      "3. 交互：滚动叙事、模块切换、轻量动效和响应式布局",
      "4. 交付：可由 Codex 生成 HTML/CSS/JS，并预览或下载静态页面",
      "",
      "后续真实接口可返回：HTML 文件、页面预览地址、可部署静态站点包。",
    ].join("\n");
  }

  return [
    "SmartOff 已生成 CAD 任务草案",
    "",
    "建议绘图输出：",
    "1. 图层：墙体、家具、设备、弱电走线、尺寸标注",
    "2. 尺寸：先建立 12m x 8m 外框，再定位门、屏幕与会议桌",
    "3. 标注：预留摄像头视角、显示屏安装高度、线槽走向",
    "4. 交付：输出绘图步骤、对象清单、可转 CAD 自动化脚本的结构描述",
    "",
    "后续真实接口可返回：DXF/DWG 生成任务、脚本片段、图纸校验提示。",
  ].join("\n");
}

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function readDemoValue(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function writeDemoValue(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    return false;
  }
  return true;
}

function getDemoUser() {
  return readDemoValue(demoKeys.user, demoDefaultUser) || demoDefaultUser;
}

function saveDemoUser(payload) {
  const email = payload.email || demoDefaultUser.email;
  const fallbackName = email.includes("@") ? email.split("@")[0] : demoDefaultUser.name;
  const user = {
    id: "demo-user",
    name: payload.name || fallbackName || demoDefaultUser.name,
    email,
    demo: true,
  };
  writeDemoValue(demoKeys.user, user);
  return user;
}

function createDemoDownloadUrl(title, summary) {
  const text = ["SmartOff 展示模式生成结果", "", title, "", summary].join("\n");
  return `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;
}

function getStoredDemoTasks() {
  const tasks = readDemoValue(demoKeys.tasks, []);
  return Array.isArray(tasks) ? tasks : [];
}

function getDemoSampleTasks() {
  const now = Date.now();
  return [
    {
      id: "DEMO-PPT",
      kind: "task",
      module: "ppt",
      title: "新能源公司年度经营汇报",
      status: "completed",
      createdAt: new Date(now - 18 * 60 * 1000).toISOString(),
      summary: buildMockResponse({ module: "ppt" }),
    },
    {
      id: "DEMO-SHOWCASE",
      kind: "task",
      module: "showcase",
      title: "SmartOff 产品发布网页版展示",
      status: "completed",
      createdAt: new Date(now - 42 * 60 * 1000).toISOString(),
      summary: buildMockResponse({ module: "showcase" }),
    },
    {
      id: "DEMO-CAD",
      kind: "task",
      module: "cad",
      title: "智能会议室平面布局图",
      status: "completed",
      createdAt: new Date(now - 78 * 60 * 1000).toISOString(),
      summary: buildMockResponse({ module: "cad" }),
    },
  ].map((task) => ({
    ...task,
    downloadUrl: createDemoDownloadUrl(task.title, task.summary),
  }));
}

function getDemoTasks() {
  const tasks = getStoredDemoTasks();
  return tasks.length ? tasks : getDemoSampleTasks();
}

function saveDemoTask(task) {
  const nextTasks = [task, ...getStoredDemoTasks()].slice(0, 24);
  writeDemoValue(demoKeys.tasks, nextTasks);
}

function createDemoTask(payload) {
  const moduleId = payload.module || "ppt";
  const title = payload.title || `${moduleNames[moduleId] || "SmartOff"} 演示任务`;
  const summary = buildMockResponse({ ...payload, module: moduleId });
  const taskId = `DEMO-${Date.now().toString().slice(-8)}`;
  const downloadUrl = createDemoDownloadUrl(title, summary);
  const task = {
    id: taskId,
    kind: "task",
    module: moduleId,
    title,
    status: "completed",
    createdAt: new Date().toISOString(),
    summary,
    downloadUrl,
  };
  saveDemoTask(task);
  return { ok: true, taskId, summary, downloadUrl, demo: true };
}

function createDemoImageTask(payload) {
  const isVideo = payload.assetType === "video";
  const title = isVideo ? "视频关键帧 / 分镜生成" : "海报 / 封面视觉生成";
  const summary = [
    "SmartOff 展示模式已生成视觉素材占位",
    "",
    `类型：${isVideo ? "视频关键帧 / 分镜" : "海报 / 封面"}`,
    `提示词：${payload.prompt || "未填写"}`,
    "",
    "GitHub Pages 版本不会真实调用 GPT-image-2；正式接入后，这里会返回生成图片、关键帧或视频任务地址。",
  ].join("\n");
  const taskId = `IMG-DEMO-${Date.now().toString().slice(-8)}`;
  const downloadUrl = createDemoDownloadUrl(title, summary);
  const task = {
    id: taskId,
    kind: "image",
    module: "poster_video",
    title,
    status: "completed",
    createdAt: new Date().toISOString(),
    summary,
    outputUrl: "assets/hero-smartoff.png",
    downloadUrl,
  };
  saveDemoTask(task);
  return {
    ok: true,
    taskId,
    imageUrl: task.outputUrl,
    downloadUrl,
    message: summary,
    demo: true,
  };
}

function formatDemoMoney(cents) {
  return `¥${(Number(cents || 0) / 100).toFixed(2)}`;
}

function parseDemoAmountCents(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("请输入有效的展示充值金额。");
  }
  return Math.round(amount * 100);
}

function decorateDemoWallet(wallet) {
  const balanceCents = Number(wallet.balanceCents || 0);
  const ledger = Array.isArray(wallet.ledger) ? wallet.ledger : [];
  return {
    balanceCents,
    balanceText: formatDemoMoney(balanceCents),
    ledger: ledger.map((item) => ({
      ...item,
      typeLabel: item.typeLabel || "充值",
      amountText: item.amountText || `+${formatDemoMoney(item.amountCents)}`,
      balanceAfterText: item.balanceAfterText || formatDemoMoney(item.balanceAfterCents),
    })),
    payments: Array.isArray(wallet.payments) ? wallet.payments : [],
  };
}

function getDemoWallet() {
  return decorateDemoWallet(
    readDemoValue(demoKeys.wallet, {
      balanceCents: 0,
      ledger: [],
      payments: [],
    }),
  );
}

function saveDemoWallet(wallet) {
  writeDemoValue(demoKeys.wallet, decorateDemoWallet(wallet));
}

function createDemoRecharge(payload) {
  const amountCents = parseDemoAmountCents(payload.amountYuan);
  const wallet = getDemoWallet();
  const payment = {
    id: `PAY-DEMO-${Date.now().toString().slice(-8)}`,
    outTradeNo: `SO-DEMO-${Date.now().toString().slice(-10)}`,
    amountCents,
    amountText: formatDemoMoney(amountCents),
    provider: "alipay_demo",
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  wallet.payments = [payment, ...(wallet.payments || [])].slice(0, 12);
  saveDemoWallet(wallet);
  return { ok: true, payment, wallet: getDemoWallet(), demo: true };
}

function confirmDemoPayment(paymentId) {
  const wallet = getDemoWallet();
  const payment = (wallet.payments || []).find((item) => item.id === paymentId);
  if (!payment) {
    throw new Error("没有找到这笔展示订单。");
  }

  if (payment.status !== "paid") {
    wallet.balanceCents += payment.amountCents;
    payment.status = "paid";
    wallet.ledger = [
      {
        id: `LEDGER-DEMO-${Date.now().toString().slice(-8)}`,
        type: "recharge",
        typeLabel: "展示充值",
        amountCents: payment.amountCents,
        amountText: `+${formatDemoMoney(payment.amountCents)}`,
        balanceAfterCents: wallet.balanceCents,
        balanceAfterText: formatDemoMoney(wallet.balanceCents),
        note: "GitHub Pages 展示支付占位",
        createdAt: new Date().toISOString(),
      },
      ...(wallet.ledger || []),
    ].slice(0, 12);
    saveDemoWallet(wallet);
  }

  return {
    ok: true,
    message: "展示模式：已模拟完成支付宝充值，没有真实扣款。",
    wallet: getDemoWallet(),
    demo: true,
  };
}

async function requestJson(url, options) {
  const response = await fetch(url, Object.assign({ headers: {} }, options || {}));
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch (error) {
    data = { error: text || "服务器返回了非 JSON 响应。" };
  }
  if (!response.ok || data.ok === false) {
    throw new Error(data.setup || data.error || "SmartOff 请求失败。");
  }
  return data;
}

function postJson(url, payload) {
  return requestJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {}),
  });
}

window.SmartOffAPI = {
  async submitTask(payload) {
    if (isStaticDemo) {
      await delay(850);
      return createDemoTask(payload);
    }
    return postJson("/api/smartoff/task", payload);
  },

  async generateImage(payload) {
    if (isStaticDemo) {
      await delay(900);
      return createDemoImageTask(payload);
    }
    return postJson("/api/smartoff/image", payload);
  },

  async me() {
    if (isStaticDemo) {
      return { ok: true, user: getDemoUser(), demo: true };
    }
    return requestJson("/api/auth/me");
  },

  async login(payload) {
    if (isStaticDemo) {
      await delay(360);
      return { ok: true, user: saveDemoUser(payload), demo: true };
    }
    return postJson("/api/auth/login", payload);
  },

  async register(payload) {
    if (isStaticDemo) {
      await delay(420);
      return { ok: true, user: saveDemoUser(payload), demo: true };
    }
    return postJson("/api/auth/register", payload);
  },

  async logout() {
    if (isStaticDemo) {
      writeDemoValue(demoKeys.user, null);
      return { ok: true, demo: true };
    }
    return postJson("/api/auth/logout", {});
  },

  async listTasks() {
    if (isStaticDemo) {
      return { ok: true, tasks: getDemoTasks(), demo: true };
    }
    return requestJson("/api/smartoff/tasks");
  },

  async getWallet() {
    if (isStaticDemo) {
      return { ok: true, wallet: getDemoWallet(), demo: true };
    }
    return requestJson("/api/wallet");
  },

  async createRecharge(payload) {
    if (isStaticDemo) {
      await delay(420);
      return createDemoRecharge(payload);
    }
    return postJson("/api/payments/recharge", payload);
  },

  async confirmMockPayment(paymentId) {
    if (isStaticDemo) {
      await delay(520);
      return confirmDemoPayment(paymentId);
    }
    return postJson(`/api/payments/${encodeURIComponent(paymentId)}/mock-confirm`, {});
  },
};

modeButtons.forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

if (taskFilesInput) {
  taskFilesInput.addEventListener("change", renderAttachmentList);
}

if (taskForm) {
  taskForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(taskForm);
    const moduleId = formData.get("module") || taskForm.dataset.module || activeMode;
    const payload = {
      module: moduleId,
      title: formData.get("title"),
      prompt: formData.get("prompt"),
      depth: formData.get("depth"),
      review: formData.get("review"),
      engine: formData.get("engine"),
      options: collectTaskOptions(formData),
      attachments: getAttachmentMetadata(),
    };

    if (submitButton) {
      submitButton.classList.add("is-loading");
      submitButton.disabled = true;
    }
    if (statusDot) {
      statusDot.classList.add("active");
    }
    if (resultDownload) {
      resultDownload.hidden = true;
    }
    resultStatus.textContent = "正在发送到 SmartOff 处理层";
    resultOutput.textContent = JSON.stringify(payload, null, 2);

    try {
      const response = await window.SmartOffAPI.submitTask(payload);
      resultStatus.textContent = `处理完成 · ${response.taskId || "SmartOff"}`;
      resultOutput.textContent = response.summary;
      setDownloadLink(resultDownload, response.downloadUrl);
    } catch (error) {
      resultStatus.textContent = "处理失败";
      resultOutput.textContent = error.message || "SmartOff API 请求失败。";
    } finally {
      if (submitButton) {
        submitButton.classList.remove("is-loading");
        submitButton.disabled = false;
      }
      refreshTaskHistory();
    }
  });
}

if (imageForm) {
  imageForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(imageForm);
    const imageButton = imageForm.querySelector(".submit-button");

    imageButton.classList.add("is-loading");
    imageButton.disabled = true;
    imageStatusDot.classList.add("active");
    imageStatus.textContent = "正在调用 GPT-image-2";
    imageOutput.textContent = "请求已经发送到本地 SmartOff 代理服务。";
    generatedImage.hidden = true;
    setDownloadLink(imageDownload, "");

    try {
      const response = await window.SmartOffAPI.generateImage({
        assetType: formData.get("assetType"),
        prompt: formData.get("prompt"),
      });
      imageStatus.textContent = "生成完成";
      imageOutput.textContent = response.message || "图片已生成。";
      generatedImage.src = response.imageUrl;
      generatedImage.hidden = false;
      setDownloadLink(imageDownload, response.downloadUrl);
    } catch (error) {
      imageStatus.textContent = "生成未完成";
      imageOutput.textContent = error.message;
    } finally {
      imageButton.classList.remove("is-loading");
      imageButton.disabled = false;
      refreshTaskHistory();
    }
  });
}

if (authOpenButton) {
  authOpenButton.addEventListener("click", () => {
    if (currentUser) {
      const accountSection = document.querySelector("#account");
      if (accountSection) {
        accountSection.scrollIntoView({ behavior: "smooth" });
      } else {
        window.location.href = "workspace.html#account";
      }
      return;
    }
    openAuthModal("login");
  });
}

if (accountCardAction) {
  accountCardAction.addEventListener("click", async () => {
    if (!currentUser) {
      openAuthModal("login");
      return;
    }

    accountCardAction.disabled = true;
    try {
      await window.SmartOffAPI.logout();
      currentUser = null;
      historyItems = [];
      renderAuthState();
      renderHistoryList();
      renderWallet(null);
    } catch (error) {
      accountCopy.textContent = error.message || "退出失败。";
    } finally {
      accountCardAction.disabled = false;
    }
  });
}

if (refreshHistoryButton) {
  refreshHistoryButton.addEventListener("click", refreshTaskHistory);
}

if (walletForm) {
  walletForm.querySelectorAll("[data-amount]").forEach((button) => {
    button.addEventListener("click", () => {
      walletAmountInput.value = button.dataset.amount;
    });
  });

  walletForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentUser) {
      openAuthModal("login");
      return;
    }

    const submit = walletForm.querySelector("button[type='submit']");
    submit.disabled = true;
    walletMessage.textContent = "正在创建支付宝测试订单...";

    try {
      const response = await window.SmartOffAPI.createRecharge({
        amountYuan: walletAmountInput.value,
      });
      activePayment = response.payment;
      renderWallet(response.wallet);
      openPaymentModal(response.payment);
    } catch (error) {
      walletMessage.textContent = error.message || "创建充值订单失败。";
    } finally {
      submit.disabled = false;
    }
  });
}

if (paymentModal) {
  paymentModal.querySelectorAll("[data-payment-close]").forEach((item) => {
    item.addEventListener("click", closePaymentModal);
  });
}

if (paymentConfirm) {
  paymentConfirm.addEventListener("click", async () => {
    if (!activePayment) {
      return;
    }

    paymentConfirm.classList.add("is-loading");
    paymentConfirm.disabled = true;
    walletMessage.textContent = "正在模拟支付宝异步通知...";

    try {
      const response = await window.SmartOffAPI.confirmMockPayment(activePayment.id);
      renderWallet(response.wallet);
      walletMessage.textContent = response.message || "测试支付已完成。";
      closePaymentModal();
    } catch (error) {
      walletMessage.textContent = error.message || "测试支付确认失败。";
    } finally {
      paymentConfirm.classList.remove("is-loading");
      paymentConfirm.disabled = false;
    }
  });
}

if (authModal) {
  authModal.querySelectorAll("[data-auth-close]").forEach((item) => {
    item.addEventListener("click", closeAuthModal);
  });
}

authTabs.forEach((tab) => {
  tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode));
});

if (authForm) {
  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(authForm);
    const payload = {
      name: formData.get("name"),
      email: formData.get("email"),
      password: formData.get("password"),
    };
    const authButton = authForm.querySelector(".submit-button");

    authButton.classList.add("is-loading");
    authButton.disabled = true;
    authMessage.textContent = authMode === "register" ? "正在创建账号..." : "正在登录...";

    try {
      const response =
        authMode === "register"
          ? await window.SmartOffAPI.register(payload)
          : await window.SmartOffAPI.login(payload);
      currentUser = response.user;
      authMessage.textContent = "已进入 SmartOff。";
      renderAuthState();
      closeAuthModal();
      refreshTaskHistory();
      refreshWallet();
    } catch (error) {
      authMessage.textContent = error.message || "账号请求失败。";
    } finally {
      authButton.classList.remove("is-loading");
      authButton.disabled = false;
    }
  });
}

initAuth();
initHeroCanvas();
setResultIdle();

async function initAuth() {
  try {
    const response = await window.SmartOffAPI.me();
    currentUser = response.user || null;
  } catch (error) {
    currentUser = null;
  }
  renderAuthState();
  refreshTaskHistory();
  refreshWallet();
}

function openAuthModal(mode) {
  setAuthMode(mode || "login");
  authModal.hidden = false;
  document.body.classList.add("modal-open");
  const emailInput = authForm ? authForm.querySelector("#auth-email") : null;
  if (emailInput) {
    emailInput.focus();
  }
}

function closeAuthModal() {
  authModal.hidden = true;
  document.body.classList.remove("modal-open");
}

function setAuthMode(nextMode) {
  authMode = nextMode === "register" ? "register" : "login";
  authTabs.forEach((tab) => {
    const active = tab.dataset.authMode === authMode;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  if (authNameField) {
    authNameField.hidden = authMode !== "register";
  }
  if (authTitle) {
    authTitle.textContent = authMode === "register" ? "创建 SmartOff 账号" : "登录 SmartOff";
  }
  if (authMessage) {
    authMessage.textContent =
      authMode === "register" ? "创建账号后会直接进入当前工作台。" : "登录后可保存任务历史和下载结果摘要。";
  }
}

function renderAuthState() {
  if (authOpenButton) {
    authOpenButton.textContent = currentUser ? (currentUser.demo ? "演示模式" : currentUser.name) : "登录";
  }
  if (accountName) {
    accountName.textContent = currentUser ? currentUser.name : "访客模式";
  }
  if (accountCopy) {
    accountCopy.textContent = currentUser
      ? `${currentUser.email} · ${
          currentUser.demo ? "展示数据只保存在当前浏览器。" : "任务会保存到本地项目空间。"
        }`
      : isStaticDemo
        ? "展示模式可以直接试用各个 Agent。"
        : "登录后会自动保存任务历史和结果摘要。";
  }
  if (accountCardAction) {
    accountCardAction.textContent = currentUser ? (currentUser.demo ? "重置演示" : "退出登录") : "登录 / 注册";
  }
}

async function refreshWallet() {
  if (!walletBalance || !walletLedgerList) {
    return;
  }
  if (!currentUser) {
    renderWallet(null);
    return;
  }

  try {
    const response = await window.SmartOffAPI.getWallet();
    renderWallet(response.wallet);
  } catch (error) {
    walletMessage.textContent = error.message || "钱包同步失败。";
  }
}

function renderWallet(wallet) {
  if (!walletBalance || !walletLedgerList) {
    return;
  }

  if (!currentUser || !wallet) {
    walletBalance.textContent = "¥0.00";
    walletLedgerList.innerHTML = "<p>登录后显示充值和消费记录。</p>";
    if (walletMessage) {
      walletMessage.textContent = isStaticDemo
        ? "支付功能暂为展示占位，不会真实扣款。"
        : "本地 mock 支付，不会真实扣款。";
    }
    return;
  }

  walletBalance.textContent = wallet.balanceText || "¥0.00";
  walletLedgerList.innerHTML = "";
  if (walletMessage) {
    walletMessage.textContent = isStaticDemo
      ? "支付功能暂为展示占位，不会真实扣款。"
      : "本地 mock 支付，不会真实扣款。";
  }

  if (!wallet.ledger || !wallet.ledger.length) {
    walletLedgerList.innerHTML = "<p>还没有充值或消费记录。</p>";
    return;
  }

  wallet.ledger.slice(0, 6).forEach((item) => {
    const row = document.createElement("div");
    row.className = "ledger-item";
    row.innerHTML = [
      `<span>${escapeHtml(item.typeLabel)} · ${escapeHtml(formatShortDate(item.createdAt))}</span>`,
      `<strong>${escapeHtml(item.amountText)}</strong>`,
      `<small>余额 ${escapeHtml(item.balanceAfterText)} · ${escapeHtml(item.note || "")}</small>`,
    ].join("");
    walletLedgerList.appendChild(row);
  });
}

function openPaymentModal(payment) {
  if (!paymentModal) {
    return;
  }
  paymentAmount.textContent = payment.amountText || "¥0.00";
  paymentOrder.textContent = `订单号 ${payment.outTradeNo}`;
  paymentModal.hidden = false;
  document.body.classList.add("modal-open");
}

function closePaymentModal() {
  if (!paymentModal) {
    return;
  }
  paymentModal.hidden = true;
  document.body.classList.remove("modal-open");
}

async function refreshTaskHistory() {
  if (!taskHistoryList) {
    return;
  }
  if (!currentUser) {
    historyItems = [];
    renderHistoryList();
    return;
  }

  taskHistoryList.innerHTML = "<p>正在同步最近任务...</p>";
  try {
    const response = await window.SmartOffAPI.listTasks();
    historyItems = response.tasks || [];
  } catch (error) {
    taskHistoryList.innerHTML = `<p>${escapeHtml(error.message || "任务历史同步失败。")}</p>`;
    return;
  }
  renderHistoryList();
}

function renderHistoryList() {
  if (!taskHistoryList) {
    return;
  }
  taskHistoryList.innerHTML = "";

  if (!currentUser) {
    const empty = document.createElement("p");
    empty.textContent = "登录后显示最近任务。";
    taskHistoryList.appendChild(empty);
    return;
  }

  if (!historyItems.length) {
    const empty = document.createElement("p");
    empty.textContent = "还没有任务记录。";
    taskHistoryList.appendChild(empty);
    return;
  }

  historyItems.forEach((item) => {
    const button = document.createElement("button");
    button.className = "history-item";
    button.type = "button";
    button.innerHTML = [
      `<span>${escapeHtml(moduleNames[item.module] || (item.kind === "image" ? "视觉" : "任务"))}</span>`,
      `<strong>${escapeHtml(item.title)}</strong>`,
      `<small>${escapeHtml(statusNames[item.status] || item.status)} · ${escapeHtml(formatShortDate(item.createdAt))}</small>`,
    ].join("");
    button.addEventListener("click", () => loadHistoryItem(item));
    taskHistoryList.appendChild(button);
  });
}

function loadHistoryItem(item) {
  if (resultStatus && resultOutput) {
    resultStatus.textContent = `${statusNames[item.status] || item.status} · ${item.title}`;
    resultOutput.textContent = item.summary || item.error || "该任务暂无结果。";
    setDownloadLink(resultDownload, item.downloadUrl);
    if (statusDot) {
      statusDot.classList.toggle("active", item.status === "completed");
    }
  }

  if (item.kind === "image" && imageStatus && imageOutput) {
    imageStatus.textContent = `${statusNames[item.status] || item.status} · ${item.title}`;
    imageOutput.textContent = item.summary || item.error || "该视觉任务暂无结果。";
    setDownloadLink(imageDownload, item.downloadUrl);
    if (item.outputUrl && generatedImage) {
      generatedImage.src = item.outputUrl;
      generatedImage.hidden = false;
    }
  }
}

function renderAttachmentList() {
  if (!attachmentList) {
    return;
  }
  attachmentList.innerHTML = "";
  const files = Array.from(taskFilesInput.files || []);
  files.forEach((file) => {
    const chip = document.createElement("span");
    chip.className = "attachment-chip";
    chip.textContent = `${file.name} · ${formatBytes(file.size)}`;
    attachmentList.appendChild(chip);
  });
}

function getAttachmentMetadata() {
  if (!taskFilesInput) {
    return [];
  }
  return Array.from(taskFilesInput.files || []).map((file) => ({
    name: file.name,
    size: file.size,
    type: file.type,
    lastModified: file.lastModified,
  }));
}

function collectTaskOptions(formData) {
  const knownFields = new Set(["module", "title", "prompt", "depth", "review", "engine", "files"]);
  const options = {};
  formData.forEach((value, key) => {
    if (knownFields.has(key) || value === "") {
      return;
    }
    options[key] = value;
  });
  return options;
}

function setDownloadLink(link, href) {
  if (!link) {
    return;
  }
  if (!href) {
    link.hidden = true;
    link.removeAttribute("href");
    return;
  }
  link.href = href;
  link.hidden = false;
}

function formatBytes(bytes) {
  if (!bytes) {
    return "0 KB";
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatShortDate(value) {
  if (!value) {
    return "";
  }
  return new Date(value).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function initHeroCanvas() {
  if (!heroCanvas) {
    return;
  }

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const ctx = heroCanvas.getContext("2d");
  if (!ctx) {
    return;
  }

  let width = 0;
  let height = 0;
  let dpr = 1;
  let animationFrame = 0;
  let startTime = performance.now();

  const flows = [
    { from: [0.1, 0.26], mid: [0.35, 0.22], to: [0.52, 0.46], color: "110,231,249", speed: 0.18 },
    { from: [0.09, 0.58], mid: [0.34, 0.64], to: [0.52, 0.5], color: "102,240,166", speed: 0.14 },
    { from: [0.25, 0.78], mid: [0.43, 0.72], to: [0.53, 0.56], color: "255,209,102", speed: 0.16 },
    { from: [0.91, 0.27], mid: [0.69, 0.22], to: [0.54, 0.46], color: "110,231,249", speed: 0.17 },
    { from: [0.88, 0.62], mid: [0.7, 0.69], to: [0.54, 0.53], color: "102,240,166", speed: 0.15 },
    { from: [0.76, 0.78], mid: [0.64, 0.74], to: [0.54, 0.58], color: "255,122,112", speed: 0.13 },
  ];

  function resize() {
    const rect = heroCanvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    heroCanvas.width = Math.floor(width * dpr);
    heroCanvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function point(coords) {
    return { x: coords[0] * width, y: coords[1] * height };
  }

  function bezier(flow, t) {
    const a = point(flow.from);
    const b = point(flow.mid);
    const c = point(flow.to);
    const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * b.x + t * t * c.x;
    const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * b.y + t * t * c.y;
    return { x, y };
  }

  function drawFlow(flow, time, index) {
    const start = point(flow.from);
    const mid = point(flow.mid);
    const end = point(flow.to);

    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo(mid.x, mid.y, end.x, end.y);
    ctx.strokeStyle = `rgba(${flow.color}, 0.2)`;
    ctx.lineWidth = 1;
    ctx.stroke();

    for (let i = 0; i < 4; i += 1) {
      const phase = (time * flow.speed + i * 0.24 + index * 0.07) % 1;
      const p = bezier(flow, phase);
      const glow = 1 - Math.abs(phase - 0.62);
      const radius = 2 + glow * 2.2;

      ctx.beginPath();
      ctx.fillStyle = `rgba(${flow.color}, ${0.22 + glow * 0.52})`;
      ctx.shadowColor = `rgba(${flow.color}, 0.85)`;
      ctx.shadowBlur = 16;
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawCore(time) {
    const cx = width * 0.535;
    const cy = height * 0.51;
    const pulse = 0.5 + Math.sin(time * 2.4) * 0.5;

    for (let i = 0; i < 4; i += 1) {
      const radius = 28 + i * 18 + pulse * 10;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(${i % 2 ? "102,240,166" : "110,231,249"}, ${0.26 - i * 0.04})`;
      ctx.lineWidth = 1;
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.fillStyle = `rgba(238,248,251, ${0.55 + pulse * 0.32})`;
    ctx.shadowColor = "rgba(110,231,249,0.9)";
    ctx.shadowBlur = 28;
    ctx.arc(cx, cy, 4.5 + pulse * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawConstellation(time) {
    const nodeCount = width < 700 ? 18 : 34;
    for (let i = 0; i < nodeCount; i += 1) {
      const x = ((i * 97 + time * 12) % (width * 0.82)) + width * 0.09;
      const y = ((i * 53 + Math.sin(time * 0.8 + i) * 18) % (height * 0.62)) + height * 0.18;
      const alpha = 0.12 + ((i % 5) * 0.035);
      ctx.beginPath();
      ctx.fillStyle = `rgba(238,248,251, ${alpha})`;
      ctx.arc(x, y, i % 3 === 0 ? 1.7 : 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render(now) {
    const time = (now - startTime) / 1000;
    ctx.clearRect(0, 0, width, height);
    drawConstellation(time);
    flows.forEach((flow, index) => drawFlow(flow, time, index));
    drawCore(time);
    animationFrame = requestAnimationFrame(render);
  }

  resize();
  window.addEventListener("resize", resize);
  animationFrame = requestAnimationFrame(render);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(animationFrame);
      return;
    }
    startTime = performance.now();
    animationFrame = requestAnimationFrame(render);
  });
}
