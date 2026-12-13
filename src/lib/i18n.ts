// App language: 'system' follows the OS/browser, EN baseline + AR (RTL).
// Deliberately dependency-free: typed dictionaries, {var} interpolation,
// English fallback for any missing key. Store holds only the setting; this
// module owns resolution so lib code (alerts, calls) can translate too.

export type AppLocale = 'en' | 'ar'
export type LangSetting = 'system' | AppLocale

export function resolveLocale(setting: LangSetting | undefined, languages?: readonly string[]): AppLocale {
  if (setting === 'en' || setting === 'ar') return setting
  const langs = languages ?? (typeof navigator !== 'undefined' ? navigator.languages : undefined)
  for (const l of langs ?? []) {
    const base = String(l).toLowerCase().split('-')[0]
    if (base === 'ar') return 'ar'
    if (base === 'en') return 'en'
  }
  return 'en'
}

export function isRTL(locale: AppLocale): boolean {
  return locale === 'ar'
}

const EN = {
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.save': 'Save',
  'common.retry': 'Retry',
  'common.reply': 'Reply',
  'common.react': 'React',
  'common.copyMessage': 'Copy message',
  'common.pin': 'Pin',
  'common.unpin': 'Unpin',
  'common.edit': 'Edit',
  'common.delete': 'Delete',
  'msgs.deleted': 'message deleted',
  'msgs.edited': '(edited)',
  'common.send': 'Send',
  'nav.chats': 'Chats',
  'nav.friends': 'Friends',
  'nav.servers': 'Servers',
  'nav.profile': 'Profile',
  'status.onlineCount': '{n} online',
  'common.open': 'Open',
  'common.undo': 'Undo',
  'common.remove': 'Remove',
  'composer.messageTo': 'Message {name}',
  'composer.messageToOffline': 'Message {name} (offline — will queue)',
  'composer.addAMessage': 'Add a message (optional) — Enter sends everything',
  'composer.attachFiles': 'Attach files',
  'composer.attachTitle': 'Attach files or images (staged until you press Send — E2EE, up to 100 MB)',
  'composer.recordVoice': 'Record a voice message',
  'composer.sendVoiceNote': 'Send voice message',
  'composer.discardRecording': 'Discard recording',
  'call.incoming': 'Incoming voice call…',
  'call.accept': 'Accept',
  'call.decline': 'Decline',
  'call.joining': 'Joining…',
  'call.ringing': 'Ringing…',
  'call.connecting': 'Connecting…',
  'call.leave': 'Leave',
  'call.start': 'Start a voice call',
  'call.inCall': 'In call',
  'call.couldNotReach': "Couldn't reach {name} — they may be offline.",
  'call.failed': 'Call failed',
  'call.micDenied': 'Microphone access was denied. Allow mic permission for Rascals, then try again.',
  'call.micUnavailable': 'No microphone found. Connect one, then try again.',
  'call.noCapture':
    'Audio capture needs a secure connection (https or localhost). Open Rascals over https, then try again.',
  'call.connectFailed': "The call couldn't connect. Check your connection and try again.",
  'call.notReady': 'Calls are not ready yet. Wait a moment for the app to connect, then try again.',
  'call.missedTitle': 'Missed voice call',
  'call.missedBody': '{name} called while you were away.',
  'friends.addFriend': 'Add friend',
  'friends.pasteInvite': "Paste a friend's invite code",
  'friends.badInvite': 'That does not look like a Rascals invite code.',
  'friends.remove': 'Remove friend',
  'friends.removeConfirm': 'Remove {name} as a friend? Chat history is kept.',
  'friends.removed': 'Friend removed',
  'friends.removedBody': 'Chat history is kept. Re-add anytime from Recently removed.',
  'friends.viewProfile': 'View profile',
  'friends.requestTitle': 'New friend request',
  'friends.requestBody': '{name} wants to connect on Rascals.',
  'files.sending': 'sending…',
  'files.receiving': 'receiving…',
  'files.waitingForPeer': 'sent — waiting for them to receive…',
  'files.percentUploaded': '{pct}% uploaded',
  'files.percentDownloaded': '{pct}% downloaded',
  'files.sendFailed': "Couldn't send {name}. It will retry when they reconnect.",
  'files.queued': 'queued — will send when they are online',
  'files.saveFailed': "Couldn't save {name} on this device (storage full?). It was not sent.",
  'files.stopped': 'Stopped sending {name}.',
  'files.stop': 'Stop sending',
  'friends.removeFailed': 'Could not remove friend',
  'friends.yourCode': 'Your invite code',
  'settings.language': 'Language',
  'settings.languageSystem': 'Follow system',
  'settings.languageEn': 'English',
  'settings.languageAr': 'العربية',
  'settings.languageHint': 'App language and text direction. Arabic switches the layout to right-to-left.',
} as const

export type I18nKey = keyof typeof EN

const AR: Record<I18nKey, string> = {
  'common.cancel': 'إلغاء',
  'common.close': 'إغلاق',
  'common.save': 'حفظ',
  'common.retry': 'إعادة المحاولة',
  'common.reply': 'رد',
  'common.react': 'تفاعل',
  'common.copyMessage': 'نسخ الرسالة',
  'common.pin': 'تثبيت',
  'common.unpin': 'إلغاء التثبيت',
  'common.edit': 'تعديل',
  'common.delete': 'حذف',
  'msgs.deleted': 'تم حذف الرسالة',
  'msgs.edited': '(معدّلة)',
  'common.send': 'إرسال',
  'nav.chats': 'المحادثات',
  'nav.friends': 'الأصدقاء',
  'nav.servers': 'الخوادم',
  'nav.profile': 'الملف الشخصي',
  'status.onlineCount': '{n} متصل',
  'common.open': 'فتح',
  'common.undo': 'تراجع',
  'common.remove': 'إزالة',
  'composer.messageTo': 'راسل {name}',
  'composer.messageToOffline': 'راسل {name} (غير متصل — سيُرسل لاحقًا)',
  'composer.addAMessage': 'أضف رسالة (اختياري) — Enter للإرسال',
  'composer.attachFiles': 'إرفاق ملفات',
  'composer.attachTitle': 'إرفاق ملفات أو صور (تُحفظ حتى تضغط إرسال — مشفرة، حتى 100 ميغابايت)',
  'composer.recordVoice': 'تسجيل رسالة صوتية',
  'composer.sendVoiceNote': 'إرسال الرسالة الصوتية',
  'composer.discardRecording': 'تجاهل التسجيل',
  'call.incoming': 'مكالمة صوتية واردة…',
  'call.accept': 'قبول',
  'call.decline': 'رفض',
  'call.joining': 'جارٍ الاتصال…',
  'call.ringing': 'جارٍ الاتصال بالطرف الآخر…',
  'call.connecting': 'جارٍ التوصيل…',
  'call.leave': 'إنهاء المكالمة',
  'call.start': 'بدء مكالمة صوتية',
  'call.inCall': 'في مكالمة',
  'call.couldNotReach': 'تعذّر الوصول إلى {name} — قد يكون غير متصل.',
  'call.failed': 'فشلت المكالمة',
  'call.micDenied': 'تم رفض إذن الميكروفون. اسمح بالميكروفون لتطبيق Rascals ثم حاول مجددًا.',
  'call.micUnavailable': 'لا يوجد ميكروفون. وصّل ميكروفونًا ثم حاول مجددًا.',
  'call.noCapture': 'يتطلب التقاط الصوت اتصالًا آمنًا (https أو localhost). افتح Rascals عبر https ثم حاول مجددًا.',
  'call.connectFailed': 'تعذّر توصيل المكالمة. تحقق من اتصالك وحاول مجددًا.',
  'call.notReady': 'المكالمات ليست جاهزة بعد. انتظر قليلًا حتى يتصل التطبيق ثم حاول مجددًا.',
  'call.missedTitle': 'مكالمة صوتية فائتة',
  'call.missedBody': 'اتصل بك {name} أثناء غيابك.',
  'friends.addFriend': 'إضافة صديق',
  'friends.pasteInvite': 'الصق رمز دعوة صديق',
  'friends.badInvite': 'هذا لا يبدو كرمز دعوة Rascals.',
  'friends.remove': 'إزالة صديق',
  'friends.removeConfirm': 'إزالة {name} من الأصدقاء؟ ستبقى سجلات المحادثة.',
  'friends.removed': 'تمت إزالة الصديق',
  'friends.removedBody': 'بقيت سجلات المحادثة. يمكنك الإضافة مجددًا من «أُزيلوا مؤخرًا».',
  'friends.viewProfile': 'عرض الملف الشخصي',
  'friends.requestTitle': 'طلب صداقة جديد',
  'friends.requestBody': 'يريد {name} التواصل معك في Rascals.',
  'files.sending': 'جارٍ الإرسال…',
  'files.receiving': 'جارٍ الاستلام…',
  'files.waitingForPeer': 'تم الإرسال — بانتظار استلام الطرف الآخر…',
  'files.percentUploaded': 'تم رفع {pct}٪',
  'files.percentDownloaded': 'تم تنزيل {pct}٪',
  'files.sendFailed': 'تعذّر إرسال {name}. سنعيد المحاولة عند عودة الاتصال.',
  'files.queued': 'في الانتظار — سيُرسل عند اتصال الطرف الآخر',
  'files.saveFailed': 'تعذّر حفظ {name} على هذا الجهاز (مساحة التخزين ممتلئة؟). لم يُرسَل.',
  'files.stopped': 'تم إيقاف إرسال {name}.',
  'files.stop': 'إيقاف الإرسال',
  'friends.removeFailed': 'تعذّرت إزالة الصديق',
  'friends.yourCode': 'رمز الدعوة الخاص بك',
  'settings.language': 'اللغة',
  'settings.languageSystem': 'حسب النظام',
  'settings.languageEn': 'English',
  'settings.languageAr': 'العربية',
  'settings.languageHint': 'لغة التطبيق واتجاه النص. العربية تحوّل التخطيط إلى اليمين-لليسار.',
}

export function translate(locale: AppLocale, key: I18nKey, vars?: Record<string, string | number>): string {
  let s: string = (locale === 'ar' ? AR[key] : undefined) ?? EN[key]
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  }
  return s
}
