import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

// Static, never `import()`: the renderer loads from `file://`, where a dynamic import fails.
import en from '../locales/en/translation.json';

// The app's own instance; `initReactI18next` hands it to every `useTranslation`.
const i18n = createInstance();

// A later language only changes the attribute here, so screen readers pick the right voice.
i18n.on('languageChanged', language => {
    document.documentElement.lang = language;
});

// Bundled resources make `init()` synchronous, so `useTranslation` never suspends.
void i18n.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: 'en',
    supportedLngs: ['en'],
    resources: { en: { translation: en } },
    // React escapes what it renders.
    interpolation: { escapeValue: false }
});

export { i18n };
