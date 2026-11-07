import type { AppEvent } from '../../../main/index.js';

const { ipcRenderer } = window.require('electron');

export default function emitEvent(appEvent: AppEvent) {
  ipcRenderer.send('appEvent', appEvent satisfies AppEvent);
}
