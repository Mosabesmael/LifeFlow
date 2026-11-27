export const en = {
  brand: 'LifeFlow', tagline: 'Organize your day. Balance your life.',
  navCalendar: 'Calendar', navIslamic: 'Islamic Life', navLibrary: 'Library', navProductivity: 'Productivity',
  navNotifications: 'Notifications', navMore: 'More', globalSearch: 'Search workspace',
  today: 'Today', all: 'All tasks', tasks: 'Tasks', inbox: 'Inbox', upcoming: 'Upcoming', overdue: 'Overdue',
  unscheduled: 'Unscheduled', completed: 'Completed', trash: 'Trash', archived: 'Archived',
  spaces: 'Life Spaces', settings: 'Settings', workspace: 'My workspace', menu: 'Workspace menu',
  quickAdd: 'Quick add', addTask: 'Add task', editTask: 'Edit task', title: 'Task title', titleHint: 'What do you need to do?',
  optional: 'Optional details', description: 'Description', dueDate: 'Due date', scheduledDate: 'Scheduled date',
  startAt: 'Starts at', endAt: 'Ends at', duration: 'Estimated minutes', status: 'Status', priority: 'Priority',
  todo: 'To do', inProgress: 'In progress', cancelled: 'Cancelled', none: 'None', low: 'Low', medium: 'Medium',
  high: 'High', urgent: 'Urgent', space: 'Space', parentTask: 'Parent task', notSet: 'Not set',
  completeTask: 'Mark complete', reopenTask: 'Reopen task', deleteTask: 'Move to trash', restoreTask: 'Restore task',
  archive: 'Archive', unarchive: 'Unarchive', duplicateTask: 'Duplicate task',
  addSpace: 'New space', editSpace: 'Edit space', spaceName: 'Space name', parentSpace: 'Parent space',
  color: 'Color', icon: 'Icon', sortOrder: 'Sort order', viewSpace: 'View tasks', islamicLife: 'Islamic Life',
  folder: 'Folder', 'book-open': 'Reading', 'graduation-cap': 'Study', briefcase: 'Work', moon: 'Moon', heart: 'Heart', leaf: 'Leaf',
  signIn: 'Sign in', signOut: 'Sign out', register: 'Create account', email: 'Email address', password: 'Password',
  passwordHint: 'Use at least 12 characters.', displayName: 'Display name', currentPassword: 'Current password',
  newPassword: 'New password', forgotPassword: 'Forgot password?', resetPassword: 'Reset password',
  verifyEmail: 'Verify email', resendVerification: 'Resend verification email', verificationCode: 'Verification code',
  emailSent: 'Check your inbox for an email from LifeFlow.', emailVerified: 'Your email is verified. You can sign in.',
  passwordReset: 'Your password is updated. Sign in again with your new password.',
  welcome: 'Welcome, {{name}}', anonymous: 'Your account', signInHeading: 'Welcome back',
  registerHeading: 'Make space for what matters', backToSignIn: 'Back to sign in',
  profile: 'Profile', preferences: 'Preferences', devices: 'Devices and sessions',
  revoke: 'Revoke', revokeAll: 'Sign out all devices', thisDevice: 'This device', lastUsed: 'Last used {{date}}',
  timeZone: 'Time zone', language: 'Language', english: 'English', arabic: 'العربية', theme: 'Theme',
  system: 'System', light: 'Light', dark: 'Dark', firstDay: 'First day of week', dateFormat: 'Date format',
  timeFormat: 'Time format', locale: 'Language default', iso: 'ISO (YYYY-MM-DD)', '12h': '12-hour', '24h': '24-hour',
  sunday: 'Sunday', monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday',
  friday: 'Friday', saturday: 'Saturday', reminderMinutes: 'Default reminder minutes', quietStart: 'Quiet hours start',
  quietEnd: 'Quiet hours end', notifications: 'Enable notifications', religiousReminders: 'Enable Islamic reminders',
  showIslamic: 'Show Islamic Life on Today', changePassword: 'Change password',
  save: 'Save', saved: 'Saved', added: 'Task added', cancel: 'Cancel', close: 'Close', search: 'Search tasks',
  sort: 'Sort tasks', manual: 'Manual', due: 'Due date', recent: 'Recently updated', filter: 'Filter tasks', any: 'Any',
  previous: 'Previous', next: 'Next', page: 'Page {{page}}', showArchived: 'Show archived', showActive: 'Show active',
  loading: 'Loading…', retry: 'Try again', emptyTasks: 'No tasks in this view.', emptyInbox: 'Your inbox is clear.',
  emptySpaces: 'No spaces to show.', emptyToday: 'Nothing is scheduled today.', noDevices: 'No active sessions.',
  invalidInput: 'Check the details and try again.', invalidCredentials: 'The email, password or session is invalid.',
  invalidAccount: 'Check your account details and password.', conflict: 'This item changed. Reload it and try again.',
  notFound: 'This item is unavailable.', genericError: 'Something went wrong. Try again.',
  networkError: 'LifeFlow could not reach the server. Check your connection and try again.',
  offlineWorkspace: 'Offline. Task and section changes will sync when you reconnect.',
  pendingChanges: 'Changes waiting to sync: {{count}}',
  syncDraft: 'Your change: {{name}}',
  syncServer: 'On the server: {{name}}',
  syncKeep: 'Retry my change',
  syncDiscard: 'Discard my change',
  accountData: 'Your data',
  accountPassword: 'Check your current password and try again.',
  exportAccount: 'Download my data',
  exportAccountDetails: 'The download includes data already synced to LifeFlow.',
  deleteAccount: 'Delete my account',
  deleteAccountDetails: 'This permanently deletes your account and personal data, including unsynced changes on this device, and signs out all devices.',
  shareToInbox: 'Save shared text to Inbox',
  skipContent: 'Skip to content',
  verifyEmailError: 'Verify your email address before signing in.', tooManyRequests: 'Please wait a minute and try again.',
  todayDescription: 'Tasks planned or due today.', inboxDescription: 'Tasks you’ve captured without a space.',
  spacesDescription: 'Organize tasks around the areas of your life.', allDescription: 'Find and organize your tasks.',
  confirmDelete: 'Move this task to the trash?', confirmRevokeAll: 'Sign out on every device?',
  noApi: 'Set EXPO_PUBLIC_API_URL to your LifeFlow server to sign in.'
}

export const ar: Record<keyof typeof en, string> = {
  brand: 'LifeFlow', tagline: 'نظّم يومك، ووازن حياتك.',
  navCalendar: 'التقويم', navIslamic: 'الحياة الإسلامية', navLibrary: 'المكتبة', navProductivity: 'الإنتاجية',
  navNotifications: 'الإشعارات', navMore: 'المزيد', globalSearch: 'البحث في المساحة',
  today: 'اليوم', all: 'كل المهام', tasks: 'المهام', inbox: 'الوارد', upcoming: 'القادمة', overdue: 'المتأخرة',
  unscheduled: 'غير المجدولة', completed: 'المكتملة', trash: 'المحذوفات', archived: 'المؤرشفة',
  spaces: 'مساحات الحياة', settings: 'الإعدادات', workspace: 'مساحتي', menu: 'قائمة المساحة',
  quickAdd: 'إضافة سريعة', addTask: 'إضافة مهمة', editTask: 'تعديل المهمة', title: 'عنوان المهمة', titleHint: 'ما الذي تريد إنجازه؟',
  optional: 'تفاصيل اختيارية', description: 'الوصف', dueDate: 'الموعد النهائي', scheduledDate: 'التاريخ المجدول',
  startAt: 'وقت البداية', endAt: 'وقت النهاية', duration: 'المدة بالدقائق', status: 'الحالة', priority: 'الأولوية',
  todo: 'قيد الانتظار', inProgress: 'قيد التنفيذ', cancelled: 'ملغاة', none: 'بلا أولوية', low: 'منخفضة', medium: 'متوسطة',
  high: 'عالية', urgent: 'عاجلة', space: 'المساحة', parentTask: 'المهمة الرئيسية', notSet: 'غير محدد',
  completeTask: 'إكمال المهمة', reopenTask: 'إعادة فتح المهمة', deleteTask: 'نقل إلى المحذوفات', restoreTask: 'استعادة المهمة',
  archive: 'أرشفة', unarchive: 'إلغاء الأرشفة', duplicateTask: 'نسخ المهمة',
  addSpace: 'مساحة جديدة', editSpace: 'تعديل المساحة', spaceName: 'اسم المساحة', parentSpace: 'المساحة الرئيسية',
  color: 'اللون', icon: 'الأيقونة', sortOrder: 'الترتيب', viewSpace: 'عرض المهام', islamicLife: 'الحياة الإسلامية',
  folder: 'مجلد', 'book-open': 'قراءة', 'graduation-cap': 'دراسة', briefcase: 'عمل', moon: 'هلال', heart: 'قلب', leaf: 'ورقة',
  signIn: 'تسجيل الدخول', signOut: 'تسجيل الخروج', register: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور',
  passwordHint: 'استخدم ١٢ حرفًا على الأقل.', displayName: 'الاسم المعروض', currentPassword: 'كلمة المرور الحالية',
  newPassword: 'كلمة المرور الجديدة', forgotPassword: 'نسيت كلمة المرور؟', resetPassword: 'إعادة تعيين كلمة المرور',
  verifyEmail: 'تأكيد البريد الإلكتروني', resendVerification: 'إعادة إرسال رابط التأكيد', verificationCode: 'رمز التحقق',
  emailSent: 'راجع بريدك الإلكتروني للعثور على رسالة LifeFlow.', emailVerified: 'تم تأكيد بريدك. يمكنك تسجيل الدخول.',
  passwordReset: 'تم تحديث كلمة المرور. سجّل الدخول مجددًا بكلمة المرور الجديدة.',
  welcome: 'أهلًا، {{name}}', anonymous: 'حسابك', signInHeading: 'أهلًا بعودتك',
  registerHeading: 'خصص وقتًا لما يهمك', backToSignIn: 'العودة إلى تسجيل الدخول',
  profile: 'الملف الشخصي', preferences: 'التفضيلات', devices: 'الأجهزة والجلسات',
  revoke: 'إنهاء الجلسة', revokeAll: 'تسجيل الخروج من كل الأجهزة', thisDevice: 'هذا الجهاز', lastUsed: 'آخر استخدام {{date}}',
  timeZone: 'المنطقة الزمنية', language: 'اللغة', english: 'English', arabic: 'العربية', theme: 'المظهر',
  system: 'حسب الجهاز', light: 'فاتح', dark: 'داكن', firstDay: 'أول يوم في الأسبوع', dateFormat: 'تنسيق التاريخ',
  timeFormat: 'تنسيق الوقت', locale: 'حسب اللغة', iso: 'ISO (YYYY-MM-DD)', '12h': '١٢ ساعة', '24h': '٢٤ ساعة',
  sunday: 'الأحد', monday: 'الإثنين', tuesday: 'الثلاثاء', wednesday: 'الأربعاء', thursday: 'الخميس',
  friday: 'الجمعة', saturday: 'السبت', reminderMinutes: 'مدة التذكير الافتراضية بالدقائق', quietStart: 'بداية ساعات الهدوء',
  quietEnd: 'نهاية ساعات الهدوء', notifications: 'تفعيل الإشعارات', religiousReminders: 'تفعيل التذكيرات الإسلامية',
  showIslamic: 'إظهار الحياة الإسلامية في اليوم', changePassword: 'تغيير كلمة المرور',
  save: 'حفظ', saved: 'تم الحفظ', added: 'تمت إضافة المهمة', cancel: 'إلغاء', close: 'إغلاق', search: 'البحث عن المهام',
  sort: 'ترتيب المهام', manual: 'يدوي', due: 'الموعد النهائي', recent: 'آخر تعديل', filter: 'تصفية المهام', any: 'الكل',
  previous: 'السابق', next: 'التالي', page: 'صفحة {{page}}', showArchived: 'عرض المؤرشفة', showActive: 'عرض النشطة',
  loading: 'جارٍ التحميل…', retry: 'حاول مجددًا', emptyTasks: 'لا توجد مهام هنا.', emptyInbox: 'الوارد خالٍ.',
  emptySpaces: 'لا توجد مساحات لعرضها.', emptyToday: 'لا توجد مهام مجدولة اليوم.', noDevices: 'لا توجد جلسات نشطة.',
  invalidInput: 'راجع التفاصيل وحاول مجددًا.', invalidCredentials: 'البريد أو كلمة المرور أو الجلسة غير صالحة.',
  invalidAccount: 'راجع بيانات حسابك وكلمة المرور.', conflict: 'تم تعديل هذا العنصر. أعد تحميله وحاول مجددًا.',
  notFound: 'هذا العنصر غير متاح.', genericError: 'حدث خطأ. حاول مجددًا.',
  networkError: 'تعذر الاتصال بخادم LifeFlow. تحقق من اتصالك وحاول مجددًا.',
  offlineWorkspace: 'أنت غير متصل. ستتزامن تغييرات المهام والأقسام عند عودة الاتصال.',
  pendingChanges: 'تغييرات بانتظار المزامنة: {{count}}',
  syncDraft: 'تغييرك: {{name}}',
  syncServer: 'على الخادم: {{name}}',
  syncKeep: 'إعادة محاولة تطبيق تغييري',
  syncDiscard: 'تجاهل تغييري',
  accountData: 'بياناتك',
  accountPassword: 'تحقق من كلمة المرور الحالية وحاول مجددًا.',
  exportAccount: 'تنزيل بياناتي',
  exportAccountDetails: 'يتضمن التنزيل البيانات التي تمت مزامنتها مع LifeFlow.',
  deleteAccount: 'حذف حسابي',
  deleteAccountDetails: 'يؤدي هذا إلى حذف حسابك وبياناتك نهائيًا، بما فيها التغييرات غير المتزامنة على هذا الجهاز، وتسجيل خروجك من كل الأجهزة.',
  shareToInbox: 'حفظ النص المشترك في الوارد',
  skipContent: 'انتقل إلى المحتوى',
  verifyEmailError: 'يرجى تأكيد بريدك الإلكتروني قبل تسجيل الدخول.', tooManyRequests: 'انتظر دقيقة ثم حاول مجددًا.',
  todayDescription: 'المهام المجدولة أو المطلوبة اليوم.', inboxDescription: 'المهام التي حفظتها من غير تحديد مساحة.',
  spacesDescription: 'نظّم مهامك حسب مجالات حياتك.', allDescription: 'ابحث عن مهامك ونظّمها.',
  confirmDelete: 'هل تريد نقل المهمة إلى المحذوفات؟', confirmRevokeAll: 'هل تريد تسجيل الخروج من كل الأجهزة؟',
  noApi: 'اضبط EXPO_PUBLIC_API_URL على عنوان خادم LifeFlow لتسجيل الدخول.'
}

export const translations = { en: { translation: en }, ar: { translation: ar } }
export const weekDays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

export function languageOf(value: string) { return value.startsWith('ar') ? 'ar' : 'en' }
export function calendarDate(value: string, language: string) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(`${value}T00:00:00Z`))
}

export function errorKey(error: unknown) {
  if (error instanceof TypeError) return 'networkError'
  if (typeof error !== 'object' || !error || !('status' in error)) return 'genericError'
  if ('code' in error && error.code === 'verifyEmail') return 'verifyEmailError'
  if ('code' in error && error.code === 'invalidAccount') return 'invalidAccount'
  if ('code' in error && error.code === 'accountPassword') return 'accountPassword'
  switch (error.status) {
    case 400: return 'invalidInput'
    case 401: return 'invalidCredentials'
    case 404: return 'notFound'
    case 409: return 'conflict'
    case 429: return 'tooManyRequests'
    default: return 'genericError'
  }
}
