import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.0.10',
    name: 'BaoTangTruyen',
    icon: 'icon.png',
    description: 'Extension đọc truyện tranh Manga, Manhwa, Manhua, Comic từ baotangtruyen.vip',
    contentRating: ContentRating.MATURE,
    developers: [{ name: 'Dutch25' }],
    language: 'vi',
    badges: [
        { label: 'Vietnamese', backgroundColor: '#1E40AF', textColor: '#ffffff' },
        { label: 'Comics', backgroundColor: '#15803d', textColor: '#ffffff' },
    ],
    capabilities: [
        SourceIntents.CHAPTER_PROVIDING,
        SourceIntents.DISCOVER_SECTION_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING,
        SourceIntents.SETTINGS_FORM_PROVIDING,
    ],
};
export default info;
