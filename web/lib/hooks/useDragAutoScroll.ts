/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useRef } from 'react';

export interface UseDragAutoScrollOptions {
  isDragging: boolean;
  edgeThreshold?: number; // Distance in pixels from viewport edge to trigger scrolling (default 130)
  maxSpeed?: number;      // Maximum scroll speed in pixels per animation frame (default 28)
  minSpeed?: number;      // Minimum scroll speed in pixels per animation frame (default 6)
}

/**
 * Hook to enable smooth auto-scrolling when dragging items near viewport edges.
 * Compatible with HTML5 drag-and-drop. Automatically finds the scrollable container
 * (e.g. dashboard <main> or window) and applies continuous 60fps scrolling while
 * the dragged item hovers in the top/bottom threshold zones.
 */
export function useDragAutoScroll({
  isDragging,
  edgeThreshold = 130,
  maxSpeed = 28,
  minSpeed = 6,
}: UseDragAutoScrollOptions) {
  const isDraggingRef = useRef(isDragging);
  const scrollVelocityRef = useRef(0);
  const animFrameIdRef = useRef<number | null>(null);

  useEffect(() => {
    isDraggingRef.current = isDragging;
    if (!isDragging) {
      stopScrollLoop();
    }
  }, [isDragging]);

  const stopScrollLoop = () => {
    scrollVelocityRef.current = 0;
    if (animFrameIdRef.current !== null) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }
  };

  const startScrollLoop = () => {
    if (animFrameIdRef.current !== null) return; // already looping

    const step = () => {
      const velocity = scrollVelocityRef.current;
      if (velocity !== 0 && isDraggingRef.current) {
        // 1. Scroll dashboard <main> container if scrollable
        const mainEl = document.querySelector('main');
        if (mainEl && mainEl.scrollHeight > mainEl.clientHeight) {
          mainEl.scrollTop += velocity;
        }

        // 2. Also scroll window / documentElement if window is scrollable
        window.scrollBy({ top: velocity, behavior: 'auto' });
      }

      if (isDraggingRef.current && scrollVelocityRef.current !== 0) {
        animFrameIdRef.current = requestAnimationFrame(step);
      } else {
        animFrameIdRef.current = null;
      }
    };

    animFrameIdRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleGlobalDragOver = (e: DragEvent) => {
      if (!isDraggingRef.current) return;

      const clientX = e.clientX;
      const clientY = e.clientY;

      // Safeguard: ignore Chrome/Edge synthetic (0, 0) drag events when mouse is stationary
      if (clientX === 0 && clientY === 0) return;

      // Allow dragging across all page zones without forbidden cursor flicker
      e.preventDefault();

      const windowHeight = window.innerHeight;

      // Bottom zone: scroll down
      if (clientY > windowHeight - edgeThreshold) {
        const distanceIntoEdge = clientY - (windowHeight - edgeThreshold);
        const ratio = Math.min(1.2, Math.max(0, distanceIntoEdge / edgeThreshold));
        const easedRatio = Math.min(1, Math.pow(ratio, 1.4));
        scrollVelocityRef.current = minSpeed + (maxSpeed - minSpeed) * easedRatio;
        startScrollLoop();
      }
      // Top zone: scroll up
      else if (clientY < edgeThreshold && clientY > 0) {
        const distanceIntoEdge = edgeThreshold - clientY;
        const ratio = Math.min(1.2, Math.max(0, distanceIntoEdge / edgeThreshold));
        const easedRatio = Math.min(1, Math.pow(ratio, 1.4));
        scrollVelocityRef.current = -(minSpeed + (maxSpeed - minSpeed) * easedRatio);
        startScrollLoop();
      }
      // Neutral zone in between
      else {
        scrollVelocityRef.current = 0;
      }
    };

    const handleGlobalDragEnd = () => {
      stopScrollLoop();
    };

    const handleGlobalDragLeave = (e: DragEvent) => {
      // If mouse leaves the browser window entirely
      if (!e.relatedTarget || (e.clientX <= 0 && e.clientY <= 0)) {
        stopScrollLoop();
      }
    };

    // Use capture: true so we intercept coordinates anywhere on screen during active drag
    window.addEventListener('dragover', handleGlobalDragOver, { capture: true, passive: false });
    window.addEventListener('dragend', handleGlobalDragEnd, { capture: true });
    window.addEventListener('drop', handleGlobalDragEnd, { capture: true });
    window.addEventListener('dragleave', handleGlobalDragLeave, { capture: true });

    return () => {
      stopScrollLoop();
      window.removeEventListener('dragover', handleGlobalDragOver, { capture: true });
      window.removeEventListener('dragend', handleGlobalDragEnd, { capture: true });
      window.removeEventListener('drop', handleGlobalDragEnd, { capture: true });
      window.removeEventListener('dragleave', handleGlobalDragLeave, { capture: true });
    };
  }, [isDragging, edgeThreshold, maxSpeed, minSpeed]);
}
