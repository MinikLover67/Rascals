// Incoming-message alerts shared by the DM and group pipelines:
// always a sound blip, plus a native notification when the chat is not open.

import { useApp } from '../store/app'
import { flashTaskbar, isHidden, notifyUser } from './notify'
import { playSound } from './sound'
import { shapeDisplayName } from './format'
import { resolveLocale, translate } from './i18n'

function locale() {
  return resolveLocale(useApp.getState().settings.language)
}

// OS notifications can't CSS-truncate: slice names short with an ellipsis.
function noteName(raw: string): string {
  const clean = shapeDisplayName(raw)
  const short = [...clean].slice(0, 40).join('')
  return short.length < [...clean].length ? `${short}…` : short || 'Someone'
}

function openChatKey(): string | null {
  const s = useApp.getState()
  if (s.selectedFriend) return s.selectedFriend
  if (s.selectedGroup) return `g:${s.selectedGroup}`
  return null
}

function backgrounded(): boolean {
  return typeof document !== 'undefined' && document.hidden
}

export function alertIncomingDM(friendId: string, preview: string): void {
  playSound('message')
  if (openChatKey() !== friendId || backgrounded()) {
    const raw =
      useApp.getState().friends.find((f) => f.userId === friendId)?.displayName ?? 'Someone'
    const name = noteName(raw)
    // One channel only: focused gets the in-app toast, hidden gets the OS
    // notification (+flash). Both at once reads as a duplicate.
    if (isHidden()) {
      void notifyUser(name, preview.slice(0, 140))
      void flashTaskbar()
    }
    useApp.getState().pushToast({ title: name, body: preview.slice(0, 140), chatKey: friendId, kind: 'message' })
  }
}

export function alertIncomingGroup(chatKey: string, senderId: string, preview: string): void {
  playSound('message')
  if (openChatKey() !== chatKey || backgrounded()) {
    const s = useApp.getState()
    const gid = chatKey.startsWith('g:') ? chatKey.slice(2) : chatKey
    const groupName = s.groups[gid]?.name ?? 'Group'
    const sender =
      s.friends.find((f) => f.userId === senderId)?.displayName ?? 'Someone'
    const title = `${noteName(sender)} in ${groupName}`
    if (isHidden()) {
      void notifyUser(title, preview.slice(0, 140))
      void flashTaskbar()
    }
    s.pushToast({ title, body: preview.slice(0, 140), chatKey, kind: 'message' })
  }
}

export function alertFriendRequest(displayName: string): void {
  playSound('request')
  const name = noteName(displayName)
  const l = locale()
  const title = translate(l, 'friends.requestTitle')
  const body = translate(l, 'friends.requestBody', { name })
  if (isHidden()) {
    void notifyUser(title, body)
    void flashTaskbar()
  }
  useApp.getState().pushToast({ title, body, chatKey: null, kind: 'info' })
}

export function alertCallMissed(peerName: string): void {
  playSound('request')
  const l = locale()
  const title = translate(l, 'call.missedTitle')
  const body = translate(l, 'call.missedBody', { name: noteName(peerName) })
  // In-app toast ALWAYS (it used to be OS-only, which in a browser without
  // granted permission meant a missed call produced no visible feedback).
  useApp.getState().pushToast({ title, body, chatKey: null, kind: 'call' })
  if (isHidden()) {
    void notifyUser(title, body)
    void flashTaskbar()
  }
}
