/**
 * FitScaler — 自动缩放包裹的组件，使其完全适配父容器。
 *
 * 性能优化要点：
 * 1. MutationObserver 监听子树变化，但 update() 中写入 transform 会触发 MO，
 *    形成"测量→写入→再测量"循环。解决：测量前 disconnect MO，测量后 reconnect。
 * 2. 用 requestAnimationFrame + 节流避免同一帧内多次测量。
 * 3. 测量前临时移除 transform，但通过 disconnect 避免 MO 捕获这次写入。
 * 4. 只监听 childList（结构变化），不监听 attributes（避免自身 style 变化触发）。
 */

import { useEffect, useRef, type ReactNode } from "react";

interface FitScalerProps {
  children: ReactNode;
  className?: string;
}

/** 测量元素及其所有后代元素的并集边界框（真实视觉范围） */
function measureNaturalSize(root: HTMLElement): { width: number; height: number } {
  const rootRect = root.getBoundingClientRect();
  let minLeft = rootRect.left;
  let minTop = rootRect.top;
  let maxRight = rootRect.right;
  let maxBottom = rootRect.bottom;

  const walk = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      if (rect.left < minLeft) minLeft = rect.left;
      if (rect.top < minTop) minTop = rect.top;
      if (rect.right > maxRight) maxRight = rect.right;
      if (rect.bottom > maxBottom) maxBottom = rect.bottom;
    }
    const children = el.children;
    for (let i = 0; i < children.length; i++) {
      walk(children[i] as HTMLElement);
    }
  };
  walk(root);

  return {
    width: maxRight - minLeft,
    height: maxBottom - minTop,
  };
}

export function FitScaler({ children, className = "" }: FitScalerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const moRef = useRef<MutationObserver | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const update = () => {
      const style = getComputedStyle(container);
      const horizontalPadding =
        (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
      const verticalPadding =
        (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
      const cw = Math.max(0, container.clientWidth - horizontalPadding);
      const ch = Math.max(0, container.clientHeight - verticalPadding);
      if (cw === 0 || ch === 0) return;

      // 断开 MO，避免测量过程中写入 transform 触发循环
      if (moRef.current) moRef.current.disconnect();

      // 临时重置 transform 以测量自然尺寸
      content.style.transform = "scale(1)";
      const { width: naturalW, height: naturalH } = measureNaturalSize(content);
      if (naturalW <= 0 || naturalH <= 0) {
        content.style.transform = `scale(1)`;
        if (moRef.current) moRef.current.observe(content, { childList: true, subtree: true });
        return;
      }
      const s = Math.min(1, cw / naturalW, ch / naturalH);
      content.style.transform = `scale(${s})`;

      // 重新连接 MO
      if (moRef.current) moRef.current.observe(content, { childList: true, subtree: true });
    };

    const scheduleUpdate = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(update);
    };

    // 首次延迟一帧让子组件完成布局
    rafRef.current = requestAnimationFrame(update);

    const ro = new ResizeObserver(scheduleUpdate);
    ro.observe(container);
    ro.observe(content);

    // MO 只监听 childList（结构变化），不监听 attributes（避免自身 style 变化触发）
    const mo = new MutationObserver(scheduleUpdate);
    mo.observe(content, { childList: true, subtree: true });
    moRef.current = mo;

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      mo.disconnect();
      moRef.current = null;
    };
  }, []);

  return (
    <div ref={containerRef} className={`fit-scaler ${className}`}>
      <div ref={contentRef} className="fit-scaler-content">
        {children}
      </div>
    </div>
  );
}
