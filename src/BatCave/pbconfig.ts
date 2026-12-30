import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.0.10',
    name: 'BatCave',
    icon: 'icon.png',
    description: 'Extension for BatCave.biz - Read Western Comics (Marvel, DC, Indie) Online',
    contentRating: ContentRating.EVERYONE,
    developers: [{ name: 'Dutch25' }],
    language: 'en',
    badges: [
        { label: 'English', backgroundColor: '#1E40AF', textColor: '#ffffff' },
        { label: 'Western Comics', backgroundColor: '#15803d', textColor: '#ffffff' },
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
