import { waitUntil } from '@vercel/functions';

export function deferTask(task) {
  if (process.env.VERCEL) {
    try {
      waitUntil(task);
      return;
    } catch {
      // Si waitUntil no está disponible, se ejecuta igual en segundo plano.
    }
  }

  void task;
}
