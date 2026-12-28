import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.0.0',
    name: 'WikiTruyện Việt',
    icon: 'icon.png',
    description: 'Tiểu thuyết và bản dịch tiếng Việt trên Wikisource',
    contentRating: ContentRating.MATURE,
    developers: [{ name: 'Dutch25' }],
    language: 'vi',
    badges: [{ label: 'Novel', backgroundColor: '#15803d', textColor: '#ffffff' },
        { label: 'Vietnamese', backgroundColor: '#1E40AF', textColor: '#ffffff' }],
    capabilities: [SourceIntents.CHAPTER_PROVIDING, SourceIntents.DISCOVER_SECTION_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING],
};
export default info;
