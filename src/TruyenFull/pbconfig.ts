import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.0.0',
    name: 'TruyenFull',
    icon: 'icon.png',
    description: 'Truyện chữ tiếng Việt từ etruyen.io',
    contentRating: ContentRating.MATURE,
    developers: [{ name: 'Dutch25' }],
    language: 'vi',
    badges: [],
    capabilities: [
        SourceIntents.CHAPTER_PROVIDING,
        SourceIntents.DISCOVER_SECIONS_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING,
    ],
};
export default info;

