import type { GameEntry } from '../types';
import { GameEntryDialog } from './EditGameModal';

interface ManualAddGameModalProps {
  onClose: () => void;
  onAdd: (game: Omit<GameEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => void | Promise<void>;
}

export function ManualAddGameModal({ onClose, onAdd }: ManualAddGameModalProps) {
  return <GameEntryDialog onClose={onClose} onSubmit={onAdd} />;
}
