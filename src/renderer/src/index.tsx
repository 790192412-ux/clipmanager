import { Suspense, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { enableMapSet } from 'immer';
import type * as ElectronRenderer from 'electron/renderer';
import type Remote from '@electron/remote';
import type path from 'node:path';
import type fsPromises from 'node:fs/promises';
import type mimeTypes from 'mime-types';
import type i18nextFsBackend from 'i18next-fs-backend';
import type cueParser from 'cue-parser';

// 第 45 轮：不再使用 @radix-ui/themes 的视觉系统

import type { KeyboardLayoutMap } from './types';
import App from './App';
import ErrorBoundary from './ErrorBoundary';
import TitleTooltip from './custom/TitleTooltip';
import './i18n';

import type { RemoteApiLegacy, RemoteRpcApi } from '../../main';

import './main.css';
// P1.10：照搬 LocalBase 的界面令牌与规则（tokens.css 原文件 + lb.css 自动抽取）
import './custom/tokens.css';
import './custom/lb.css';
import './custom/obsidian-extra-tokens.css';
import './custom/obsidian-ui.css';
import './custom/lb-overrides.css';
import './swal2.scss';
import './custom/swal-overrides.css';


type TypedRemote = Omit<typeof Remote, 'require'> & {
  require: <T extends string>(module: T) => (
    T extends './index.js' ? RemoteApiLegacy :
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    any
  );
}

declare global {
  interface Window {
    require: <T extends string>(module: T) => (
      T extends '@electron/remote' ? TypedRemote :
      T extends 'electron' ? typeof ElectronRenderer :
      T extends 'node:path' ? typeof path :
      T extends 'node:fs/promises' ? typeof fsPromises :
      T extends 'mime-types' ? typeof mimeTypes :
      T extends 'i18next-fs-backend' ? typeof i18nextFsBackend :
      T extends 'cue-parser' ? typeof cueParser :
      never
    );
    electron: RemoteRpcApi;
  }
  interface Navigator {
    keyboard: {
      getLayoutMap: () => Promise<KeyboardLayoutMap>;
    }
  }
}


enableMapSet();

const { app } = window.require('@electron/remote');
const { ipcRenderer } = window.require('electron');

console.log('Version', app.getVersion());
ipcRenderer.send('renderer-mark', { name: 'renderer-module-eval', ms: Math.round(performance.now()) });


const container = document.getElementById('root')!;
const root = createRoot(container);
root.render(
  <StrictMode>
    <ErrorBoundary>
      <TitleTooltip />
      <Suspense fallback={<div />}>
        <App />
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
);
