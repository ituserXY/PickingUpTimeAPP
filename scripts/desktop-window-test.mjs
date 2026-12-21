// 桌面端默认窗口实测：通过 CDP 读取 renderer 的 outerWidth/Height、screenX/Y 与工作区
// 用法：先启动 拾光.exe --remote-debugging-port=9333，再 node scripts/desktop-window-test.mjs
const PORT = process.env.CDP_PORT || 9333;

async function getPageTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.url && !t.url.startsWith('devtools'));
      if (page) return page;
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('CDP target not found');
}

function evaluate(ws, id, expression) {
  return new Promise((resolve, reject) => {
    const onMsg = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== id) return;
      ws.removeEventListener('message', onMsg);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else if (msg.result?.exceptionDetails) reject(new Error(JSON.stringify(msg.result.exceptionDetails)));
      else resolve(msg.result?.result?.value);
    };
    ws.addEventListener('message', onMsg);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
}

const target = await getPageTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});

const metrics = await evaluate(
  ws,
  1,
  `(() => {
    const b = window.shiguang ? true : false;
    return {
      bridge: b,
      outerW: window.outerWidth, outerH: window.outerHeight,
      screenX: window.screenX, screenY: window.screenY,
      innerW: window.innerWidth, innerH: window.innerHeight,
      availW: screen.availWidth, availH: screen.availHeight,
      availLeft: screen.availLeft, availTop: screen.availTop,
      screenW: screen.width, screenH: screen.height,
      dpr: window.devicePixelRatio,
      platform: window.shiguang && window.shiguang.platform,
      title: document.title,
      hasSidebar: !!document.querySelector('.sidebar'),
      isMobileClass: !!document.querySelector('.app-root.is-mobile'),
    };
  })()`,
);
console.log('metrics:', JSON.stringify(metrics, null, 2));

// 预期默认尺寸：宽 min(1280, 86% 工作区)，高 min(820, 86% 工作区)，在工作区内居中
const expW = Math.min(1280, Math.floor(metrics.availW * 0.86));
const expH = Math.min(820, Math.floor(metrics.availH * 0.86));
const expX = Math.round(metrics.availLeft + (metrics.availW - expW) / 2);
const expY = Math.round(metrics.availTop + (metrics.availH - expH) / 2);
// Windows 无边框窗口：outerWidth/outerHeight 含 DWM 不可见缩放边框（约 6~7px），inner 才是内容区；
// 居中以窗口可见矩形中心与工作区中心比较（容差 4px）。
const centerDx = Math.abs(metrics.screenX + metrics.outerW / 2 - (metrics.availLeft + metrics.availW / 2));
const centerDy = Math.abs(metrics.screenY + metrics.outerH / 2 - (metrics.availTop + metrics.availH / 2));
const sizeOk = metrics.innerW === expW && Math.abs(metrics.innerH - expH) <= 1;
const centered = centerDx <= 4 && centerDy <= 4;
const notFull = metrics.innerW < metrics.availW * 0.92 && metrics.innerH < metrics.availH * 0.92;
console.log(`expected content ${expW}x${expH} at (${expX},${expY}); actual content ${metrics.innerW}x${metrics.innerH}, center offset (${centerDx.toFixed(1)}, ${centerDy.toFixed(1)})px`);
console.log('sizeOk:', sizeOk, '| centered:', centered, '| not-fullscreen:', notFull);

// 测试「恢复默认窗口」IPC：先把窗口缩小并移到左上角，再恢复
const moved = await evaluate(
  ws,
  2,
  `(async () => {
    window.resizeTo(900, 560);
    window.moveTo(0, 0);
    await new Promise((r) => setTimeout(r, 700));
    return { innerW: innerWidth, innerH: innerHeight, x: screenX, y: screenY };
  })()`,
);
console.log('after manual resize/move:', JSON.stringify(moved), '| min-width honored:', moved.innerW >= 1040);
const reset = await evaluate(ws, 3, `window.shiguang.resetBounds()`);
console.log('resetBounds() =>', reset);
await new Promise((r) => setTimeout(r, 700));
const after = await evaluate(
  ws,
  4,
  `({ innerW: innerWidth, innerH: innerHeight, outerW: outerWidth, outerH: outerHeight, x: screenX, y: screenY, availW: screen.availWidth, availH: screen.availHeight, availLeft: screen.availLeft, availTop: screen.availTop })`,
);
console.log('after reset:', JSON.stringify(after));
const restored =
  after.innerW === metrics.innerW &&
  after.innerH === metrics.innerH &&
  Math.abs(after.x - metrics.screenX) <= 1 &&
  Math.abs(after.y - metrics.screenY) <= 1;
console.log('restored to default & centered:', restored);

// 设置页是否有「恢复默认窗口」入口
const settingsHasReset = await evaluate(
  ws,
  5,
  `(async () => {
    const btns = Array.from(document.querySelectorAll('.sidebar button, .sidebar a, aside button'));
    const target = btns.find((b) => /设置/.test(b.textContent || ''));
    if (target) target.click();
    await new Promise((r) => setTimeout(r, 700));
    return Array.from(document.querySelectorAll('button')).some((b) => /恢复默认窗口/.test(b.textContent || ''));
  })()`,
);
console.log('settings has 恢复默认窗口 button:', settingsHasReset);

ws.close();
process.exit(0);
