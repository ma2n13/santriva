import { useState, useRef, useEffect, useCallback } from 'react';

interface Position {
  x: number;
  y: number;
}

function clampDragPosition(x: number, y: number): Position {
  if (typeof window === 'undefined') return { x, y };
  const maxX = Math.max(120, Math.floor(window.innerWidth * 0.42));
  const maxY = Math.max(80, Math.floor(window.innerHeight * 0.38));
  return {
    x: Math.max(-maxX, Math.min(maxX, x)),
    y: Math.max(-maxY, Math.min(maxY, y))
  };
}

function isTouchOrSmallViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768 || window.matchMedia?.('(pointer: coarse)').matches === true;
}

/**
 * Hook untuk membuat jendela popup/modal dapat digeser (draggable) pada desktop
 * dengan pembatasan viewport agar tidak keluar layar, nonaktif di perangkat mobile/sentuh,
 * serta mendukung penutupan via tombol Escape bila onClose diberikan.
 */
export function useDraggableModal(isOpen: boolean = true, onClose?: () => void) {
  const [position, setPosition] = useState<Position>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; startX: number; startY: number }>({
    mouseX: 0,
    mouseY: 0,
    startX: 0,
    startY: 0
  });

  // Reset posisi saat modal dibuka kembali & pasang listener Escape bila onClose tersedia
  useEffect(() => {
    if (!isOpen) return;
    setPosition({ x: 0, y: 0 });
    setIsDragging(false);

    if (!onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (isTouchOrSmallViewport()) return;
    // Hindari drag jika yang diklik adalah tombol atau input di dalam header
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('select') || target.closest('a')) {
      return;
    }

    setIsDragging(true);
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: position.x,
      startY: position.y
    };
  }, [position]);

  const onTouchStart = useCallback((_e: React.TouchEvent) => {
    // Nonaktifkan drag pada layar sentuh agar vertical scrolling di mobile tetap mulus
    return;
  }, []);

  useEffect(() => {
    if (!isDragging) return;

    const onMouseMove = (e: MouseEvent) => {
      const deltaX = e.clientX - dragStartRef.current.mouseX;
      const deltaY = e.clientY - dragStartRef.current.mouseY;
      setPosition(clampDragPosition(
        dragStartRef.current.startX + deltaX,
        dragStartRef.current.startY + deltaY
      ));
    };

    const onMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [isDragging]);

  const resetPosition = () => setPosition({ x: 0, y: 0 });

  return {
    handleProps: {
      onMouseDown,
      onTouchStart,
      style: { cursor: isDragging ? 'grabbing' : 'grab' } as React.CSSProperties
    },
    modalStyle: {
      transform: `translate(${position.x}px, ${position.y}px)`,
      transition: isDragging ? 'none' : 'transform 0.05s ease-out'
    } as React.CSSProperties,
    position,
    isDragging,
    resetPosition
  };
}
