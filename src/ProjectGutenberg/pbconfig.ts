import { ContentRating, SourceIntents, type ExtensionInfo } from '@paperback/types';
const info: ExtensionInfo = {
    version: '1.0.0', name: 'Project Gutenberg', icon: 'icon.png',
    description: 'Sách điện tử và tiểu thuyết kinh điển thế giới · chủ yếu tiếng Anh',
    contentRating: ContentRating.MATURE, developers: [{ name: 'Dutch25' }], language: 'en',
    badges: [{ label: 'Novel', backgroundColor: '#15803d', textColor: '#ffffff' },
        { label: 'English', backgroundColor: '#1E40AF', textColor: '#ffffff' }],
    capabilities: [SourceIntents.CHAPTER_PROVIDING, SourceIntents.DISCOVER_SECTION_PROVIDING,
        SourceIntents.SEARCH_RESULT_PROVIDING],
};
export default info;
