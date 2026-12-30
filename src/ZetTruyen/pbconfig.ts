import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.0.14',
    name: 'ZetTruyen',
    icon: 'icon.png',
    description: 'Extension đọc truyện tranh Manhwa online từ ZetTruyen.',
    contentRating: ContentRating.EVERYONE,
    developers: [{ name: 'Dutch25' }],
    language: 'vi',
    badges: [
        { label: 'Vietnamese', backgroundColor: '#1E40AF', textColor: '#ffffff' },
        { label: 'Manhwa', backgroundColor: '#15803d', textColor: '#ffffff' },
    ],
    capabilities: [
        SourceIntents.CHAPTER_PROVIDING,
        SourceIntents.DISCOVER_SECTION_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING,
        SourceIntents.SETTINGS_FORM_PROVIDING,
        SourceIntents.CLOUDFLARE_BYPASS_PROVIDING,
    ],
};
export default info;
