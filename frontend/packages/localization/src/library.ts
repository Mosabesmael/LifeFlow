const en = {
  library: 'Library', notes: 'Notes', brainDump: 'Brain Dump', resources: 'Resources', search: 'Search workspace',
  all: 'All', active: 'Active', archived: 'Archived', trash: 'Trash', searchPlaceholder: 'Search titles and content',
  addNote: 'New note', addLink: 'Save a link', addFile: 'Upload a file', addDraft: 'New draft', empty: 'Nothing here yet.',
  title: 'Title', noteBody: 'Note', body: 'Description', draftBody: 'What’s on your mind?', format: 'Format', text: 'Plain text',
  markdown: 'Markdown', url: 'Web address', tags: 'Tags', space: 'Life Space', project: 'Project', task: 'Task',
  resourceType: 'Resource type', progress: 'Progress', favorites: 'Favorites only', edit: 'Edit', save: 'Save', cancel: 'Cancel',
  pin: 'Pin', unpin: 'Unpin', archive: 'Archive', unarchive: 'Unarchive', remove: 'Move to trash', removeFile: 'Delete file',
  restore: 'Restore', favorite: 'Favorite', unfavorite: 'Remove favorite', download: 'Download', preview: 'Preview',
  file: 'File', chooseFile: 'Choose file', acceptedFiles: 'PDF, PNG, JPEG, UTF-8 text, or Markdown',
  storage: 'Storage used', uploading: 'Uploading…', saving: 'Saving…', saved: 'Saved', unsaved: 'Unsaved changes',
  drafts: 'Previous entries', draftsDescription: 'Drafts are saved automatically as you write.',
  toNote: 'Convert to note', toInbox: 'Send to Inbox', convertSelection: 'Select a passage to convert. With no selection, the full draft is used.',
  sentToInbox: 'Saved to Inbox.', convertedToNote: 'Created a note.', type: 'Result type', note: 'Note', resource: 'Resource',
  goal: 'Goal', openLink: 'Open link', noMatches: 'No matches.', startSearch: 'Enter a word or phrase to search your workspace.',
  pdf: 'PDF', image: 'Image', document: 'Document', website: 'Website', youTube: 'YouTube', gitHub: 'GitHub', article: 'Article',
  book: 'Book', course: 'Course', customLink: 'Custom link', notStarted: 'Not started', inProgress: 'In progress',
  completed: 'Completed', toReview: 'To review', previous: 'Previous', next: 'Next', close: 'Close',
  confirmDelete: 'Delete this file permanently?', confirm: 'Delete', savedDraftSelection: 'Selected text', retry: 'Retry save'
}

const ar: typeof en = {
  library: 'المكتبة', notes: 'الملاحظات', brainDump: 'تفريغ الأفكار', resources: 'المصادر', search: 'بحث في مساحة العمل',
  all: 'الكل', active: 'النشطة', archived: 'المؤرشفة', trash: 'سلة المحذوفات', searchPlaceholder: 'ابحث في العناوين والمحتوى',
  addNote: 'ملاحظة جديدة', addLink: 'احفظ رابط', addFile: 'ارفع ملف', addDraft: 'مسودة جديدة', empty: 'مفيش عناصر هنا لسه.',
  title: 'العنوان', noteBody: 'الملاحظة', body: 'الوصف', draftBody: 'إيه اللي في بالك؟', format: 'التنسيق', text: 'نص عادي',
  markdown: 'ماركداون', url: 'عنوان الموقع', tags: 'الوسوم', space: 'مساحة الحياة', project: 'المشروع', task: 'المهمة',
  resourceType: 'نوع المصدر', progress: 'التقدم', favorites: 'المفضلة بس', edit: 'تعديل', save: 'حفظ', cancel: 'إلغاء',
  pin: 'تثبيت', unpin: 'إلغاء التثبيت', archive: 'أرشفة', unarchive: 'إلغاء الأرشفة', remove: 'نقل لسلة المحذوفات', removeFile: 'حذف الملف',
  restore: 'استرجاع', favorite: 'إضافة للمفضلة', unfavorite: 'إزالة من المفضلة', download: 'تنزيل', preview: 'معاينة',
  file: 'الملف', chooseFile: 'اختار ملف', acceptedFiles: 'PDF أو PNG أو JPEG أو نص UTF-8 أو ماركداون',
  storage: 'المساحة المستخدمة', uploading: 'جاري الرفع…', saving: 'جاري الحفظ…', saved: 'اتحفظ', unsaved: 'تغييرات لسه متحفظتش',
  drafts: 'الأفكار السابقة', draftsDescription: 'المسودات بتتحفظ تلقائي وإنت بتكتب.',
  toNote: 'تحويل لملاحظة', toInbox: 'إرسال للوارد', convertSelection: 'حدد جزء من النص للتحويل. لو محددتش حاجة، هنستخدم المسودة كلها.',
  sentToInbox: 'اتحفظ في الوارد.', convertedToNote: 'تم إنشاء ملاحظة.', type: 'نوع النتيجة', note: 'ملاحظة', resource: 'مصدر',
  goal: 'هدف', openLink: 'فتح الرابط', noMatches: 'مفيش نتائج مطابقة.', startSearch: 'اكتب كلمة أو عبارة عشان تبحث في مساحة العمل.',
  pdf: 'PDF', image: 'صورة', document: 'مستند', website: 'موقع', youTube: 'يوتيوب', gitHub: 'جيت هب', article: 'مقال',
  book: 'كتاب', course: 'دورة', customLink: 'رابط مخصص', notStarted: 'لسه متبدأش', inProgress: 'جاري',
  completed: 'مكتمل', toReview: 'للمراجعة', previous: 'السابق', next: 'التالي', close: 'إغلاق',
  confirmDelete: 'حذف الملف نهائيًا؟', confirm: 'حذف', savedDraftSelection: 'النص المحدد', retry: 'إعادة الحفظ'
}

export function libraryCopy(language: string) { return language.startsWith('ar') ? ar : en }

export function formatStorage(bytes: number, language: string) {
  return new Intl.NumberFormat(language, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }).format(bytes / 1_000_000)
}

type Inline = { type: 'normal' | 'strong' | 'emphasis' | 'code' | 'link'; text: string; url?: string }
type Block = { type: 'heading' | 'paragraph' | 'code' | 'list'; lines: Inline[][] }

function inlineMarkdown(text: string): Inline[] {
  const tokens = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g
  const result: Inline[] = []
  let position = 0
  for (const match of text.matchAll(tokens)) {
    if (position < match.index) result.push({ type: 'normal', text: text.slice(position, match.index) })
    const value = match[0]
    if (value.startsWith('`')) result.push({ type: 'code', text: value.slice(1, -1) })
    else if (value.startsWith('**')) result.push({ type: 'strong', text: value.slice(2, -2) })
    else if (value.startsWith('*')) result.push({ type: 'emphasis', text: value.slice(1, -1) })
    else {
      const middle = value.indexOf('](')
      const address = value.slice(middle + 2, -1)
      let url: URL | undefined
      try { url = new URL(address) } catch { /* Keep invalid links as literal text. */ }
      if (url && (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password)
        result.push({ type: 'link', text: value.slice(1, middle), url: url.href })
      else result.push({ type: 'normal', text: value })
    }
    position = match.index + value.length
  }
  if (position < text.length) result.push({ type: 'normal', text: text.slice(position) })
  return result
}

export function parseLibraryMarkdown(body: string): Block[] {
  const blocks: Block[] = []
  const source = body.replace(/\r\n?/g, '\n').split('\n')
  for (let index = 0; index < source.length; index++) {
    const line = source[index]
    if (line.startsWith('```')) {
      const code = []
      while (++index < source.length && !source[index].startsWith('```')) code.push(source[index])
      blocks.push({ type: 'code', lines: [[{ type: 'code', text: code.join('\n') }]] })
    } else if (/^#{1,6} /.test(line)) {
      blocks.push({ type: 'heading', lines: [inlineMarkdown(line.replace(/^#{1,6} /, ''))] })
    } else if (/^[-*] /.test(line)) {
      const items = [inlineMarkdown(line.slice(2))]
      while (index + 1 < source.length && /^[-*] /.test(source[index + 1])) items.push(inlineMarkdown(source[++index].slice(2)))
      blocks.push({ type: 'list', lines: items })
    } else if (line.trim()) {
      blocks.push({ type: 'paragraph', lines: [inlineMarkdown(line)] })
    }
  }
  return blocks
}
