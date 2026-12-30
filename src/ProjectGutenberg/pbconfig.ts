import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';

const info: ExtensionInfo = {
    version: '1.1.5',
    name: 'ProjectGutenberg',
    icon: 'icon.png',
    description: 'Sách điện tử và tiểu thuyết kinh điển (giải nén EPUB sang HTML đọc trực tiếp)',
    contentRating: ContentRating.MATURE,
    developers: [{ name: 'Dutch25' }],
    language: 'vi',
    badges: [
        { label: 'Novel', backgroundColor: '#15803d', textColor: '#ffffff' },
        { label: 'EPUB->HTML', backgroundColor: '#1E40AF', textColor: '#ffffff' },
    ],
    capabilities: [
        SourceIntents.CHAPTER_PROVIDING,
        SourceIntents.DISCOVER_SECTION_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING,
    ],
};
export default info;
