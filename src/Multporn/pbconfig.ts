import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.0.10',
    name: 'Multporn',
    icon: 'icon.png',
    description: 'Extension for Multporn (multporn.net) - Porn Comics, Hentai Manga & 3D',
    contentRating: ContentRating.ADULT,
    developers: [{ name: 'Dutch25' }],
    language: 'en',
    badges: [
        { label: 'Adult', backgroundColor: '#dc2626', textColor: '#ffffff' },
        { label: '18+', backgroundColor: '#ca8a04', textColor: '#ffffff' },
    ],
    capabilities: [
        SourceIntents.CHAPTER_PROVIDING,
        SourceIntents.DISCOVER_SECTION_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING,
        SourceIntents.SETTINGS_FORM_PROVIDING,
    ],
};
export default info;
