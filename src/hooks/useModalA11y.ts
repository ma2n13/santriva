import { useEffect } from 'react';

/**
 * Hook aksesibilitas standar untuk seluruh modal & drawer di Santriva:
 * - Menutup modal saat tombol Escape ditekan
 * - Mengembalikan atribut dialog ARIA yang konsisten
 */
export function useModalA11y(isOpen: boolean, onClose?: () => void) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  return {
    dialogProps: {
      role: 'dialog' as const,
      'aria-modal': true as const,
    },
  };
}
