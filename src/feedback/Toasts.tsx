import { create } from "zustand";

type Toast = { id: number; message: string };
const useToasts = create<Toast[]>(() => []);
let sequence = 0;

export function showToast(message: string) {
  const id = ++sequence;
  useToasts.setState(items => [...items, { id, message }], true);
  setTimeout(() => {
    useToasts.setState(items => items.filter(item => item.id !== id), true);
  }, 3200);
}

export function Toasts() {
  const items = useToasts();
  return (
    <div className="toast-container" id="toast-container" aria-live="polite">
      {items.map(({ id, message }) => <div className="toast" key={id}>{message}</div>)}
    </div>
  );
}
