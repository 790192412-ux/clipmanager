import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { MaximizeIcon, MinusIcon, PlusIcon, RefreshCwIcon, RotateCcwIcon } from './lucide-icons';

/* eslint-disable react-hooks/set-state-in-effect */

export interface ImageInfo {
  width: number;
  height: number;
}

function ImageViewer({ imageUrl, onInfo }: {
  imageUrl: string,
  onInfo?: (info: ImageInfo) => void,
}) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ x: number, y: number, panX: number, panY: number }>();
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [error, setError] = useState(false);
  const [dragging, setDragging] = useState(false);

  const reset = useCallback(() => {
    setScale(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    setError(false);
    setScale(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  }, [imageUrl]);

  const actualSize = useCallback(() => {
    const img = imgRef.current;
    if (img == null || img.clientWidth === 0) return;
    setScale(Math.max(0.1, img.naturalWidth / img.clientWidth));
    setPan({ x: 0, y: 0 });
  }, []);

  const zoomBy = useCallback((factor: number) => {
    setScale((value) => Math.min(12, Math.max(0.1, value * factor)));
  }, []);

  const onWheel = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * 0.0015);
    zoomBy(factor);
  }, [zoomBy]);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (scale <= 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    setDragging(true);
  }, [pan, scale]);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag == null) return;
    setPan({ x: drag.panX + event.clientX - drag.x, y: drag.panY + event.clientY - drag.y });
  }, []);

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    dragRef.current = undefined;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }, []);

  const imageStyle = useMemo(() => ({
    maxWidth: '100%',
    maxHeight: '100%',
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale}) rotate(${rotation}deg)`,
    transition: dragging ? undefined : 'transform 120ms ease-out',
    cursor: scale > 1 ? 'grab' : 'default',
    userSelect: 'none' as const,
  }), [dragging, pan, rotation, scale]);

  return (
    <div
      className="lc-image-viewer no-user-select"
      ref={containerRef}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => { if (scale === 1) actualSize(); else reset(); }}
    >
      {error ? (
        <div className="lc-image-error">
          <div>{t('Failed to load image')}</div>
          <div className="lc-image-error-path">{imageUrl}</div>
        </div>
      ) : (
        <img
          ref={imgRef}
          src={imageUrl}
          alt=""
          draggable={false}
          style={imageStyle}
          onLoad={(event) => onInfo?.({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
          onError={() => setError(true)}
        />
      )}

      <div className="lc-image-controls">
        <button type="button" className="clickable-icon" title={t('Fit to window')} onClick={reset}><MaximizeIcon size={16} /></button>
        <button type="button" className="clickable-icon lc-image-zoom-label" title={t('Actual size')} onClick={actualSize}>1:1</button>
        <button type="button" className="clickable-icon" title={t('Zoom out')} onClick={() => zoomBy(1 / 1.25)}><MinusIcon size={16} /></button>
        <button type="button" className="clickable-icon" title={t('Zoom in')} onClick={() => zoomBy(1.25)}><PlusIcon size={16} /></button>
        <button type="button" className="clickable-icon" title={t('Rotate left')} onClick={() => setRotation((value) => value - 90)}><RotateCcwIcon size={16} /></button>
        <button type="button" className="clickable-icon" title={t('Rotate right')} onClick={() => setRotation((value) => value + 90)}><RotateCcwIcon size={16} style={{ transform: 'scaleX(-1)' }} /></button>
        <button type="button" className="clickable-icon" title={t('Reset')} onClick={reset}><RefreshCwIcon size={16} /></button>
      </div>

      <div className="lc-image-meta">
        <span>{Math.round(scale * 100)}%</span>
        {rotation !== 0 && <span>{rotation}°</span>}
      </div>
    </div>
  );
}

export default memo(ImageViewer);
