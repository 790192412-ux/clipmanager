import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';


export default defineConfig({
  main: {
    build: {
      // https://electron-vite.org/guide/dev#dependencies-vs-devdependencies
      // For the main process and preload, the best practice is to externalize dependencies and only bundle our own code.
      target: 'node24.15',
      // 第 58 轮：main/preload 的 sourcemap 不参与日常调试，关掉可省构建时间。
      sourcemap: false,
    },
  },
  preload: {
    build: {
      target: 'node24.15',
      sourcemap: false,
      rollupOptions: {
        output: {
          format: 'cjs',
        },
      },
    },
  },
  renderer: {
    plugins: [react()],
    build: {
      target: 'chrome148',
      // 第 58 轮：打包不再生成 map（原本也不进 asar），构建更快、out 更小。
      sourcemap: false,
      chunkSizeWarningLimit: 3e6,
    },
    optimizeDeps: {
      entries: ['index.html'],
    },
    server: {
      port: 3001,
      host: '127.0.0.1',
      warmup: {
        clientFiles: [
          './src/index.tsx',
          './src/App.tsx',
          './src/custom/TitleBar.tsx',
          './src/custom/MainPanelHeader.tsx',
          './src/components/BatchFilesList.tsx',
          './src/SegmentList.tsx',
          './src/Timeline.tsx',
        ],
      },
    },
  },
});
