// anything more than this will probably cause the UI to become unusably slow
export const maxSegmentsAllowed = 2000;

/** Size of the window to extract keyframes/waveforms */
export const ffmpegExtractWindow = 60;

/** 第 53 轮：当前方向窗口内没有关键帧时，←/→ 的固定回退步长（秒） */
export const keyframeSeekFallback = 1;

export const zoomMax = 2 ** 14;

export const rightBarWidth = 230;
export const leftBarWidth = 260;
