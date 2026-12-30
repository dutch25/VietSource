import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.0.9',
    name: 'VietManhwa',
    icon: 'icon.png',
    description: 'Extension đọc Manhwa 18+ Vietsub KHÔNG QUẢNG CÁO từ vietmanhwa.org',
    contentRating: ContentRating.ADULT,
    developers: [{ name: 'Dutch25' }],
    language: 'vi',
    badges: [
        { label: 'Vietnamese', backgroundColor: '#1E40AF', textColor: '#ffffff' },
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
