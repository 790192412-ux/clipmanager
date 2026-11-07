const { ipcRenderer } = window.require('electron');

export default function sendRendererMark(name: string) {
  ipcRenderer.send('renderer-mark', { name, ms: Math.round(performance.now()) });
}
