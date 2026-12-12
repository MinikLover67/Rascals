import { useApp } from '../store/app'

/** User-visible action feedback, app-wide. Success = completed, Error =
 *  failed (with what to do next), Info = state changed. All go through the
 *  same toast stack as message alerts, deduped by the store. */
export function toastSuccess(title: string, body = ''): void {
  useApp.getState().pushToast({ title, body, chatKey: null, kind: 'success' })
}

export function toastError(title: string, body = ''): void {
  useApp.getState().pushToast({ title, body, chatKey: null, kind: 'error' })
}

export function toastInfo(title: string, body = ''): void {
  useApp.getState().pushToast({ title, body, chatKey: null, kind: 'info' })
}
