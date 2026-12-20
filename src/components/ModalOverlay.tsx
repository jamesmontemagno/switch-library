import { useLayoutEffect, useRef, type AriaAttributes, type ReactNode } from 'react';

interface ModalOverlayProps extends Pick<AriaAttributes, 'aria-label' | 'aria-labelledby' | 'aria-describedby'> {
  children: ReactNode;
  className?: string;
  onClose: () => void;
}

export function ModalOverlay({ children, className = 'modal-overlay', onClose, ...label }: ModalOverlayProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={className}
      {...label}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
