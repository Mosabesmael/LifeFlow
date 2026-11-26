import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { languageOf, translations } from '@lifeflow/localization'

void i18n.use(initReactI18next).init({
  resources: translations, lng: languageOf(Intl.DateTimeFormat().resolvedOptions().locale),
  fallbackLng: 'en', interpolation: { escapeValue: false }
})
