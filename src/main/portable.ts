// 第 78 轮：绿色便携模式
// exe 同目录放 portable.txt → 应用数据（配置 / 缓存 / localStorage / 会话 / app.log）全部落到 <exe>\data。
// 本模块靠 import 副作用在 main/index.ts 里先于 logger.js 求值：logger 在模块加载时就定死了 app.log 目录，
// 所以便携路径必须在它之前设好，否则日志会写回 %APPDATA%。
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

// eslint-disable-next-line import/no-extraneous-dependencies
import { app } from 'electron';

import { appName } from '../common/brand.js';

export interface PortableStatus {
  enabled: boolean;
  dataDir?: string;
  error?: unknown;
}

function setupPortableMode(): PortableStatus {
  try {
    if (process.platform !== 'win32') return { enabled: false };
    const exeDir = dirname(app.getPath('exe'));
    if (!existsSync(join(exeDir, 'portable.txt'))) return { enabled: false };

    const dataDir = join(exeDir, 'data');
    if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
    app.setPath('userData', dataDir);
    app.setPath('sessionData', dataDir); // Electron 42：缓存 / localStorage 跟着 sessionData 走

    // 首次启动：从 %APPDATA%\ClipManager 复制一次配置，不覆盖 data\ 里已存在的
    let error: unknown;
    try {
      const target = join(dataDir, 'config.json');
      const legacy = join(app.getPath('appData'), appName, 'config.json');
      if (!existsSync(target) && existsSync(legacy)) copyFileSync(legacy, target);
    } catch (err) {
      error = err;
    }

    return { enabled: true, dataDir, error };
  } catch (error) {
    // 便携模式失败就回落默认路径，不能因此起不来
    return { enabled: false, error };
  }
}

// 模块加载即生效（index.ts 必须在 logger 之前 import 本模块）
export const portableStatus: PortableStatus = setupPortableMode();
