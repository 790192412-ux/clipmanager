import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface TooltipState {
  text: string,
  x: number,
  y: number,
  placement: 'top' | 'bottom',
}

const SKIP_SELECTOR = 'select, option, .lb-tooltip, [data-no-tooltip]';

// 第 57 轮：把浏览器原生 title 气泡换成 Obsidian .tooltip（app.css 真值）。
function TitleTooltip() {
  const [tip, setTip] = useState<TooltipState>();
  const timerRef = useRef<number>();
  const targetRef = useRef<HTMLElement>();
  const titleRef = useRef<string>();

  const restoreTitle = useCallback(() => {
    const target = targetRef.current;
    if (target != null && titleRef.current != null) {
      target.setAttribute('title', titleRef.current);
      delete target.dataset['lbTooltip'];
    }
    targetRef.current = undefined;
    titleRef.current = undefined;
  }, []);

  const hide = useCallback(() => {
    window.clearTimeout(timerRef.current);
    setTip(undefined);
    restoreTitle();
  }, [restoreTitle]);

  const show = useCallback((element: HTMLElement) => {
    if (element.closest(SKIP_SELECTOR) != null) return;
    if (element.dataset['lbTooltip'] === '1') return;
    const title = element.getAttribute('title');
    if (title == null || title.trim() === '') return;

    const target = element;
    targetRef.current = target;
    titleRef.current = title;
    target.dataset['lbTooltip'] = '1';
    target.removeAttribute('title');

    const rect = target.getBoundingClientRect();
    const placement: TooltipState['placement'] = rect.top > 52 ? 'top' : 'bottom';
    const x = Math.min(Math.max(rect.left + rect.width / 2, 12), window.innerWidth - 12);
    setTip({
      text: title,
      x,
      y: placement === 'top' ? rect.top - 8 : rect.bottom + 8,
      placement,
    });
  }, []);

  useEffect(() => {
    const onMouseOver = (event: MouseEvent) => {
      const { target } = event;
      if (!(target instanceof Element)) return;
      const element = target.closest<HTMLElement>('[title]');
      if (element == null) return;
      if (event.relatedTarget instanceof Node && element.contains(event.relatedTarget)) return;
      hide();
      timerRef.current = window.setTimeout(() => show(element), 300);
    };

    const onMouseOut = (event: MouseEvent) => {
      const { target } = event;
      if (!(target instanceof Element)) return;
      const element = target.closest<HTMLElement>('[title], [data-lb-tooltip]');
      if (element == null) return;
      if (event.relatedTarget instanceof Node && element.contains(event.relatedTarget)) return;
      hide();
    };

    const onFocusIn = (event: FocusEvent) => {
      const { target } = event;
      if (!(target instanceof Element)) return;
      const element = target.closest<HTMLElement>('[title]');
      if (element == null) return;
      hide();
      show(element);
    };

    const onGlobalHide = () => hide();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide();
    };

    window.addEventListener('mouseover', onMouseOver, true);
    window.addEventListener('mouseout', onMouseOut, true);
    window.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('focusout', onGlobalHide, true);
    window.addEventListener('mousedown', onGlobalHide, true);
    window.addEventListener('scroll', onGlobalHide, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mouseover', onMouseOver, true);
      window.removeEventListener('mouseout', onMouseOut, true);
      window.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('focusout', onGlobalHide, true);
      window.removeEventListener('mousedown', onGlobalHide, true);
      window.removeEventListener('scroll', onGlobalHide, true);
      window.removeEventListener('keydown', onKeyDown, true);
      hide();
    };
  }, [hide, show]);

  if (tip == null) return null;

  return createPortal(
    <div
      className={`lb-tooltip is-${tip.placement}`}
      style={{
        left: tip.x,
        top: tip.y,
        transform: tip.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
      }}
      role="tooltip"
    >
      {tip.text}
    </div>,
    document.body,
  );
}

export default memo(TitleTooltip);
