import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.1.13',
    name: 'TruyenQQ',
    icon: 'icon.png',
    description: 'Extension that pulls manga from TruyenQQ.',
    contentRating: ContentRating.EVERYONE,
    developers: [{ name: 'AlanNois' }, { name: 'Dutch25' }],
    language: 'vi',
    badges: [
        { label: 'Vietnamese', backgroundColor: '#1E40AF', textColor: '#ffffff' },
        { label: 'Recommended', backgroundColor: '#15803d', textColor: '#ffffff' },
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
