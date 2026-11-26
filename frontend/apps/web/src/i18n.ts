import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { languageOf, translations } from '@lifeflow/localization'

const initial = languageOf(localStorage.getItem('lifeflow-language') || navigator.language)
function applyLanguage(value: string) {
  const language = languageOf(value)
  document.documentElement.lang = language
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
  localStorage.setItem('lifeflow-language', language)
}
applyLanguage(initial)
void i18n.use(initReactI18next).init({
  resources: translations, lng: initial, fallbackLng: 'en', interpolation: { escapeValue: false }
})
i18n.on('languageChanged', applyLanguage)
