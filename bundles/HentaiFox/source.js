(function(f){if(typeof exports==="object"&&typeof module!=="undefined"){module.exports=f()}else if(typeof define==="function"&&define.amd){define([],f)}else{var g;if(typeof window!=="undefined"){g=window}else if(typeof global!=="undefined"){g=global}else if(typeof self!=="undefined"){g=self}else{g=this}g.Sources = f()}})(function(){var define,module,exports;return (function(){function r(e,n,t){function o(i,f){if(!n[i]){if(!e[i]){var c="function"==typeof require&&require;if(!f&&c)return c(i,!0);if(u)return u(i,!0);var a=new Error("Cannot find module '"+i+"'");throw a.code="MODULE_NOT_FOUND",a}var p=n[i]={exports:{}};e[i][0].call(p.exports,function(r){var n=e[i][1][r];return o(n||r)},p,p.exports,r,e,n,t)}return n[i].exports}for(var u="function"==typeof require&&require,i=0;i<t.length;i++)o(t[i]);return o}return r})()({1:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BadgeColor = void 0;
var BadgeColor;
(function (BadgeColor) {
    BadgeColor["BLUE"] = "default";
    BadgeColor["GREEN"] = "success";
    BadgeColor["GREY"] = "info";
    BadgeColor["YELLOW"] = "warning";
    BadgeColor["RED"] = "danger";
})(BadgeColor = exports.BadgeColor || (exports.BadgeColor = {}));

},{}],2:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],3:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HomeSectionType = void 0;
var HomeSectionType;
(function (HomeSectionType) {
    HomeSectionType["singleRowNormal"] = "singleRowNormal";
    HomeSectionType["singleRowLarge"] = "singleRowLarge";
    HomeSectionType["doubleRow"] = "doubleRow";
    HomeSectionType["featured"] = "featured";
})(HomeSectionType = exports.HomeSectionType || (exports.HomeSectionType = {}));

},{}],4:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],5:[function(require,module,exports){
"use strict";
/**
 * Request objects hold information for a particular source (see sources for example)
 * This allows us to to use a generic api to make the calls against any source
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.urlEncodeObject = exports.convertTime = exports.Source = void 0;
/**
* @deprecated Use {@link PaperbackExtensionBase}
*/
class Source {
    constructor(cheerio) {
        this.cheerio = cheerio;
    }
    /**
     * @deprecated use {@link Source.getSearchResults getSearchResults} instead
     */
    searchRequest(query, metadata) {
        return this.getSearchResults(query, metadata);
    }
    /**
     * @deprecated use {@link Source.getSearchTags} instead
     */
    async getTags() {
        // @ts-ignore
        return this.getSearchTags?.();
    }
}
exports.Source = Source;
// Many sites use '[x] time ago' - Figured it would be good to handle these cases in general
function convertTime(timeAgo) {
    let time;
    let trimmed = Number((/\d*/.exec(timeAgo) ?? [])[0]);
    trimmed = (trimmed == 0 && timeAgo.includes('a')) ? 1 : trimmed;
    if (timeAgo.includes('minutes')) {
        time = new Date(Date.now() - trimmed * 60000);
    }
    else if (timeAgo.includes('hours')) {
        time = new Date(Date.now() - trimmed * 3600000);
    }
    else if (timeAgo.includes('days')) {
        time = new Date(Date.now() - trimmed * 86400000);
    }
    else if (timeAgo.includes('year') || timeAgo.includes('years')) {
        time = new Date(Date.now() - trimmed * 31556952000);
    }
    else {
        time = new Date(Date.now());
    }
    return time;
}
exports.convertTime = convertTime;
/**
 * When a function requires a POST body, it always should be defined as a JsonObject
 * and then passed through this function to ensure that it's encoded properly.
 * @param obj
 */
function urlEncodeObject(obj) {
    let ret = {};
    for (const entry of Object.entries(obj)) {
        ret[encodeURIComponent(entry[0])] = encodeURIComponent(entry[1]);
    }
    return ret;
}
exports.urlEncodeObject = urlEncodeObject;

},{}],6:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContentRating = exports.SourceIntents = void 0;
var SourceIntents;
(function (SourceIntents) {
    SourceIntents[SourceIntents["MANGA_CHAPTERS"] = 1] = "MANGA_CHAPTERS";
    SourceIntents[SourceIntents["MANGA_TRACKING"] = 2] = "MANGA_TRACKING";
    SourceIntents[SourceIntents["HOMEPAGE_SECTIONS"] = 4] = "HOMEPAGE_SECTIONS";
    SourceIntents[SourceIntents["COLLECTION_MANAGEMENT"] = 8] = "COLLECTION_MANAGEMENT";
    SourceIntents[SourceIntents["CLOUDFLARE_BYPASS_REQUIRED"] = 16] = "CLOUDFLARE_BYPASS_REQUIRED";
    SourceIntents[SourceIntents["SETTINGS_UI"] = 32] = "SETTINGS_UI";
})(SourceIntents = exports.SourceIntents || (exports.SourceIntents = {}));
/**
 * A content rating to be attributed to each source.
 */
var ContentRating;
(function (ContentRating) {
    ContentRating["EVERYONE"] = "EVERYONE";
    ContentRating["MATURE"] = "MATURE";
    ContentRating["ADULT"] = "ADULT";
})(ContentRating = exports.ContentRating || (exports.ContentRating = {}));

},{}],7:[function(require,module,exports){
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
__exportStar(require("./Source"), exports);
__exportStar(require("./ByteArray"), exports);
__exportStar(require("./Badge"), exports);
__exportStar(require("./interfaces"), exports);
__exportStar(require("./SourceInfo"), exports);
__exportStar(require("./HomeSectionType"), exports);
__exportStar(require("./PaperbackExtensionBase"), exports);

},{"./Badge":1,"./ByteArray":2,"./HomeSectionType":3,"./PaperbackExtensionBase":4,"./Source":5,"./SourceInfo":6,"./interfaces":15}],8:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],9:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],10:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],11:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],12:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],13:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],14:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],15:[function(require,module,exports){
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
__exportStar(require("./ChapterProviding"), exports);
__exportStar(require("./CloudflareBypassRequestProviding"), exports);
__exportStar(require("./HomePageSectionsProviding"), exports);
__exportStar(require("./MangaProgressProviding"), exports);
__exportStar(require("./MangaProviding"), exports);
__exportStar(require("./RequestManagerProviding"), exports);
__exportStar(require("./SearchResultsProviding"), exports);

},{"./ChapterProviding":8,"./CloudflareBypassRequestProviding":9,"./HomePageSectionsProviding":10,"./MangaProgressProviding":11,"./MangaProviding":12,"./RequestManagerProviding":13,"./SearchResultsProviding":14}],16:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],17:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],18:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],19:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],20:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],21:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],22:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],23:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],24:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],25:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],26:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],27:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],28:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],29:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],30:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],31:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],32:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],33:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],34:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],35:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],36:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],37:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],38:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],39:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],40:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],41:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],42:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],43:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],44:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],45:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],46:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],47:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],48:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],49:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],50:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],51:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],52:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],53:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],54:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],55:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],56:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],57:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],58:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],59:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

},{}],60:[function(require,module,exports){
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
__exportStar(require("./DynamicUI/Exports/DUIBinding"), exports);
__exportStar(require("./DynamicUI/Exports/DUIForm"), exports);
__exportStar(require("./DynamicUI/Exports/DUIFormRow"), exports);
__exportStar(require("./DynamicUI/Exports/DUISection"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUIButton"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUIHeader"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUIInputField"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUILabel"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUILink"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUIMultilineLabel"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUINavigationButton"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUIOAuthButton"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUISecureInputField"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUISelect"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUIStepper"), exports);
__exportStar(require("./DynamicUI/Rows/Exports/DUISwitch"), exports);
__exportStar(require("./Exports/ChapterDetails"), exports);
__exportStar(require("./Exports/Chapter"), exports);
__exportStar(require("./Exports/Cookie"), exports);
__exportStar(require("./Exports/HomeSection"), exports);
__exportStar(require("./Exports/IconText"), exports);
__exportStar(require("./Exports/MangaInfo"), exports);
__exportStar(require("./Exports/MangaProgress"), exports);
__exportStar(require("./Exports/PartialSourceManga"), exports);
__exportStar(require("./Exports/MangaUpdates"), exports);
__exportStar(require("./Exports/PBCanvas"), exports);
__exportStar(require("./Exports/PBImage"), exports);
__exportStar(require("./Exports/PagedResults"), exports);
__exportStar(require("./Exports/RawData"), exports);
__exportStar(require("./Exports/Request"), exports);
__exportStar(require("./Exports/SourceInterceptor"), exports);
__exportStar(require("./Exports/RequestManager"), exports);
__exportStar(require("./Exports/Response"), exports);
__exportStar(require("./Exports/SearchField"), exports);
__exportStar(require("./Exports/SearchRequest"), exports);
__exportStar(require("./Exports/SourceCookieStore"), exports);
__exportStar(require("./Exports/SourceManga"), exports);
__exportStar(require("./Exports/SecureStateManager"), exports);
__exportStar(require("./Exports/SourceStateManager"), exports);
__exportStar(require("./Exports/Tag"), exports);
__exportStar(require("./Exports/TagSection"), exports);
__exportStar(require("./Exports/TrackedMangaChapterReadAction"), exports);
__exportStar(require("./Exports/TrackerActionQueue"), exports);

},{"./DynamicUI/Exports/DUIBinding":17,"./DynamicUI/Exports/DUIForm":18,"./DynamicUI/Exports/DUIFormRow":19,"./DynamicUI/Exports/DUISection":20,"./DynamicUI/Rows/Exports/DUIButton":21,"./DynamicUI/Rows/Exports/DUIHeader":22,"./DynamicUI/Rows/Exports/DUIInputField":23,"./DynamicUI/Rows/Exports/DUILabel":24,"./DynamicUI/Rows/Exports/DUILink":25,"./DynamicUI/Rows/Exports/DUIMultilineLabel":26,"./DynamicUI/Rows/Exports/DUINavigationButton":27,"./DynamicUI/Rows/Exports/DUIOAuthButton":28,"./DynamicUI/Rows/Exports/DUISecureInputField":29,"./DynamicUI/Rows/Exports/DUISelect":30,"./DynamicUI/Rows/Exports/DUIStepper":31,"./DynamicUI/Rows/Exports/DUISwitch":32,"./Exports/Chapter":33,"./Exports/ChapterDetails":34,"./Exports/Cookie":35,"./Exports/HomeSection":36,"./Exports/IconText":37,"./Exports/MangaInfo":38,"./Exports/MangaProgress":39,"./Exports/MangaUpdates":40,"./Exports/PBCanvas":41,"./Exports/PBImage":42,"./Exports/PagedResults":43,"./Exports/PartialSourceManga":44,"./Exports/RawData":45,"./Exports/Request":46,"./Exports/RequestManager":47,"./Exports/Response":48,"./Exports/SearchField":49,"./Exports/SearchRequest":50,"./Exports/SecureStateManager":51,"./Exports/SourceCookieStore":52,"./Exports/SourceInterceptor":53,"./Exports/SourceManga":54,"./Exports/SourceStateManager":55,"./Exports/Tag":56,"./Exports/TagSection":57,"./Exports/TrackedMangaChapterReadAction":58,"./Exports/TrackerActionQueue":59}],61:[function(require,module,exports){
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
__exportStar(require("./generated/_exports"), exports);
__exportStar(require("./base/index"), exports);
__exportStar(require("./compat/DyamicUI"), exports);

},{"./base/index":7,"./compat/DyamicUI":16,"./generated/_exports":60}],62:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HentaiFox = exports.HentaiFoxInfo = void 0;
const types_1 = require("@paperback/types");
const HentaiFoxParser_1 = require("./HentaiFoxParser");
const HentaiFoxSetting_1 = require("./HentaiFoxSetting");
exports.HentaiFoxInfo = {
    version: '1.0.4',
    name: 'HentaiFox',
    icon: 'icon.png',
    author: 'Dutch25',
    authorWebsite: 'https://github.com/Dutch25',
    description: 'Extension for hentaifox.com - Hentai Galleries, Manga & Doujinshi',
    contentRating: types_1.ContentRating.ADULT,
    websiteBaseURL: HentaiFoxSetting_1.DEFAULT_BASE_URL,
    sourceTags: [
        { text: 'Adult', type: types_1.BadgeColor.RED },
        { text: '18+', type: types_1.BadgeColor.YELLOW },
    ],
    intents: types_1.SourceIntents.MANGA_CHAPTERS |
        types_1.SourceIntents.HOMEPAGE_SECTIONS |
        types_1.SourceIntents.SETTINGS_UI,
};
class HentaiFox extends types_1.Source {
    constructor() {
        super(...arguments);
        this.stateManager = App.createSourceStateManager();
        this.parser = new HentaiFoxParser_1.HentaiFoxParser();
        this.requestManager = App.createRequestManager({
            requestsPerSecond: 4,
            requestTimeout: 20000,
            interceptor: {
                interceptRequest: async (request) => {
                    const baseUrl = await this.getBaseUrl();
                    request.headers = {
                        ...(request.headers ?? {}),
                        'referer': `${baseUrl}/`,
                        'user-agent': await this.requestManager.getDefaultUserAgent(),
                    };
                    return request;
                },
                interceptResponse: async (response) => {
                    return response;
                },
            },
        });
        this.popularParodies = [
            { slug: 'fate-grand-order', title: 'Popular Parody: Fate/Grand Order' },
            { slug: 'blue-archive', title: 'Popular Parody: Blue Archive' },
            { slug: 'genshin-impact', title: 'Popular Parody: Genshin Impact' },
            { slug: 'naruto', title: 'Popular Parody: Naruto' },
            { slug: 'one-piece', title: 'Popular Parody: One Piece' },
            { slug: 'pokemon', title: 'Popular Parody: Pokemon' },
            { slug: 'dragon-ball-z', title: 'Popular Parody: Dragon Ball Z' },
            { slug: 'my-hero-academia', title: 'Popular Parody: My Hero Academia' },
            { slug: 'azur-lane', title: 'Popular Parody: Azur Lane' },
            { slug: 'hololive', title: 'Popular Parody: Hololive' },
            { slug: 'touhou-project', title: 'Popular Parody: Touhou Project' },
            { slug: 'kantai-collection', title: 'Popular Parody: Kantai Collection' },
            { slug: 'neon-genesis-evangelion', title: 'Popular Parody: Evangelion' },
            { slug: 'sword-art-online', title: 'Popular Parody: Sword Art Online' },
            { slug: 'to-love-ru', title: 'Popular Parody: To LOVE-Ru' },
        ];
    }
    async getBaseUrl() {
        return await (0, HentaiFoxSetting_1.getDomain)(this.stateManager);
    }
    async getSourceMenu() {
        return App.createDUISection({
            id: 'main',
            header: 'Cài đặt nguồn HentaiFox',
            isHidden: false,
            rows: async () => [
                (0, HentaiFoxSetting_1.domainSettings)(this.stateManager),
                (0, HentaiFoxSetting_1.resetSettings)(this.stateManager),
            ],
        });
    }
    getMangaShareUrl(mangaId) {
        return `${HentaiFoxSetting_1.DEFAULT_BASE_URL}/gallery/${mangaId}/`;
    }
    async fetchHtml(url) {
        const request = App.createRequest({ url, method: 'GET' });
        const response = await this.requestManager.schedule(request, 1);
        return this.cheerio.load(response.data);
    }
    async fetchSidebar(baseUrl, type, csrfToken) {
        const request = App.createRequest({
            url: `${baseUrl}/includes/sidebar.php`,
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'X-Requested-With': 'XMLHttpRequest',
                'Origin': baseUrl,
                ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}),
            },
            data: `type=${encodeURIComponent(type)}`,
        });
        const response = await this.requestManager.schedule(request, 1);
        return this.cheerio.load(response.data);
    }
    async getHomePageSections(sectionCallback) {
        const baseUrl = await this.getBaseUrl();
        const sections = [
            { id: 'latest', title: 'Latest', url: `${baseUrl}/`, more: true },
            { id: 'popular', title: 'Popular Doujinshi', url: `${baseUrl}/category/doujinshi/popular/`, more: true },
            { id: 'weekly_top_rated', title: 'Weekly Featured: Top Rated', url: `${baseUrl}/`, more: false },
            { id: 'weekly_most_fapped', title: 'Weekly Featured: Most Fapped', url: 'sidebar:top_fapped', more: false },
            { id: 'weekly_top_faved', title: 'Weekly Featured: Top Faved', url: 'sidebar:top_faved', more: false },
            { id: 'private1', title: 'Private Section 1', url: `${baseUrl}/tag/anal/popular/`, more: true },
            { id: 'private2', title: 'Private Section 2', url: `${baseUrl}/tag/anal/`, more: true },
            ...this.popularParodies.map((p) => ({
                id: `parody_${p.slug}`,
                title: p.title,
                url: `${baseUrl}/parody/${p.slug}/popular/`,
                more: true,
            })),
        ];
        const sectionObjs = sections.map((sec) => {
            const obj = App.createHomeSection({
                id: sec.id,
                title: sec.title,
                containsMoreItems: sec.more,
                type: types_1.HomeSectionType.singleRowNormal,
            });
            sectionCallback(obj);
            return obj;
        });
        let $home = null;
        let csrfToken = '';
        for (let i = 0; i < sections.length; i++) {
            const sec = sections[i];
            try {
                if (sec.id === 'latest' || sec.id === 'weekly_top_rated') {
                    if (!$home) {
                        $home = await this.fetchHtml(`${baseUrl}/`);
                        csrfToken = $home('meta[name="csrf-token"]').attr('content') ?? '';
                    }
                    sectionObjs[i].items = sec.id === 'latest'
                        ? this.parser.parseGalleryList($home, baseUrl).items
                        : this.parser.parseSidebarList($home, baseUrl, '#middle_sidebar a[href*="/gallery/"]');
                }
                else if (sec.url.startsWith('sidebar:')) {
                    if (!$home) {
                        $home = await this.fetchHtml(`${baseUrl}/`);
                        csrfToken = $home('meta[name="csrf-token"]').attr('content') ?? '';
                    }
                    const sidebarType = sec.url.slice('sidebar:'.length);
                    const $side = await this.fetchSidebar(baseUrl, sidebarType, csrfToken);
                    sectionObjs[i].items = this.parser.parseSidebarList($side, baseUrl);
                }
                else {
                    const $ = await this.fetchHtml(sec.url);
                    sectionObjs[i].items = this.parser.parseGalleryList($, baseUrl).items;
                }
                sectionCallback(sectionObjs[i]);
            }
            catch {
                // Keep empty on failure
            }
        }
    }
    async getViewMoreItems(homepageSectionId, metadata) {
        const baseUrl = await this.getBaseUrl();
        const page = metadata?.page ?? 1;
        const pagePath = page > 1 ? `pag/${page}/` : '';
        let url = `${baseUrl}/${pagePath}`;
        if (homepageSectionId === 'private1') {
            url = `${baseUrl}/tag/anal/popular/${pagePath}`;
        }
        else if (homepageSectionId === 'private2') {
            url = `${baseUrl}/tag/anal/${pagePath}`;
        }
        else if (homepageSectionId === 'popular') {
            url = `${baseUrl}/category/doujinshi/popular/${pagePath}`;
        }
        else if (homepageSectionId.startsWith('parody_')) {
            const slug = homepageSectionId.slice('parody_'.length);
            url = `${baseUrl}/parody/${slug}/popular/${pagePath}`;
        }
        const $ = await this.fetchHtml(url);
        const { items, hasNextPage } = this.parser.parseGalleryList($, baseUrl);
        return App.createPagedResults({
            results: items,
            metadata: hasNextPage && items.length > 0 ? { page: page + 1 } : undefined,
        });
    }
    async getMangaDetails(mangaId) {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/gallery/${mangaId}/`);
        return this.parser.parseMangaDetails($, mangaId, baseUrl);
    }
    async getChapters(mangaId) {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/gallery/${mangaId}/`);
        return this.parser.parseChapters($, mangaId);
    }
    async getChapterDetails(mangaId, chapterId) {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/gallery/${mangaId}/`);
        const pages = this.parser.parseChapterPages($, baseUrl);
        if (pages.length === 0) {
            throw new Error(`No pages found for gallery ${mangaId}`);
        }
        return App.createChapterDetails({
            id: chapterId,
            mangaId,
            pages,
        });
    }
    async getSearchResults(query, metadata) {
        const baseUrl = await this.getBaseUrl();
        const page = metadata?.page ?? 1;
        const keyword = (query.title ?? '').trim();
        const selectedTag = query.includedTags?.[0];
        let url;
        if (keyword) {
            url = `${baseUrl}/search/?q=${encodeURIComponent(keyword)}&page=${page}`;
        }
        else if (selectedTag) {
            const parts = selectedTag.id.split(':');
            const type = parts.length > 1 ? parts[0] : 'tag';
            const slug = parts.length > 1 ? parts[1] : selectedTag.id;
            const pagePath = page > 1 ? `pag/${page}/` : '';
            url = `${baseUrl}/${type}/${encodeURIComponent(slug)}/${pagePath}`;
        }
        else {
            const pagePath = page > 1 ? `pag/${page}/` : '';
            url = `${baseUrl}/${pagePath}`;
        }
        const $ = await this.fetchHtml(url);
        const { items, hasNextPage } = this.parser.parseGalleryList($, baseUrl);
        return App.createPagedResults({
            results: items,
            metadata: hasNextPage && items.length > 0 ? { page: page + 1 } : undefined,
        });
    }
    async getSearchTags() {
        try {
            const baseUrl = await this.getBaseUrl();
            const $ = await this.fetchHtml(`${baseUrl}/tags/`);
            return this.parser.parseSearchTags($);
        }
        catch {
            return [];
        }
    }
}
exports.HentaiFox = HentaiFox;

},{"./HentaiFoxParser":63,"./HentaiFoxSetting":64,"@paperback/types":61}],63:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HentaiFoxParser = void 0;
class HentaiFoxParser {
    toAbsoluteUrl(url, baseUrl) {
        const trimmed = url.trim();
        if (!trimmed)
            return '';
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
            return trimmed;
        }
        if (trimmed.startsWith('//')) {
            return `https:${trimmed}`;
        }
        return `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
    }
    parseGalleryList($, baseUrl) {
        const items = [];
        const seen = new Set();
        $('.thumb').each((_, el) => {
            const link = $(el).find('h2.g_title a, .inner_thumb a').first();
            const href = link.attr('href') ?? '';
            const idMatch = href.match(/\/gallery\/(\d+)/);
            if (!idMatch)
                return;
            const mangaId = idMatch[1];
            if (seen.has(mangaId))
                return;
            seen.add(mangaId);
            const title = $(el).find('h2.g_title a').first().text().trim()
                || $(el).find('img').first().attr('alt')?.trim()
                || `Gallery ${mangaId}`;
            let rawImg = $(el).find('img').first().attr('data-src')
                || $(el).find('img').first().attr('src')
                || '';
            if (rawImg.startsWith('data:image')) {
                rawImg = $(el).find('img').first().attr('data-src') || '';
            }
            const image = this.toAbsoluteUrl(rawImg, baseUrl);
            const category = $(el).find('.g_cat a').first().text().trim();
            items.push(App.createPartialSourceManga({
                mangaId,
                title,
                image,
                subtitle: category || undefined,
            }));
        });
        const nextItem = $('.pagination li.page-item:last-child');
        const hasNextPage = nextItem.length > 0
            && !nextItem.hasClass('disabled')
            && (nextItem.find('a').attr('href') ?? '#') !== '#';
        return { items, hasNextPage };
    }
    parseSidebarList($, baseUrl, selector = 'a[href*="/gallery/"]') {
        const items = [];
        const seen = new Set();
        $(selector).each((_, el) => {
            const href = $(el).attr('href') ?? '';
            const idMatch = href.match(/\/gallery\/(\d+)/);
            if (!idMatch)
                return;
            const mangaId = idMatch[1];
            if (seen.has(mangaId))
                return;
            seen.add(mangaId);
            const imgEl = $(el).find('img').first();
            const title = imgEl.attr('alt')?.trim() || $(el).text().trim() || `Gallery ${mangaId}`;
            let rawImg = imgEl.attr('data-src') || imgEl.attr('src') || '';
            if (rawImg.startsWith('data:image')) {
                rawImg = imgEl.attr('data-src') || '';
            }
            const image = this.toAbsoluteUrl(rawImg, baseUrl);
            items.push(App.createPartialSourceManga({
                mangaId,
                title,
                image,
            }));
        });
        return items;
    }
    parseMangaDetails($, mangaId, baseUrl) {
        const title = $('h1').first().text().replace(/\s+/g, ' ').trim() || `Gallery ${mangaId}`;
        const rawCover = $('.cover img').first().attr('data-src')
            || $('.cover img').first().attr('src')
            || '';
        const image = this.toAbsoluteUrl(rawCover, baseUrl);
        const artistTags = [];
        const otherTags = [];
        const seenTags = new Set();
        const artists = [];
        $('a[href*="/tag/"], a[href*="/parody/"], a[href*="/artist/"], a[href*="/character/"], a[href*="/group/"], a[href*="/category/"]').each((_, el) => {
            const href = $(el).attr('href') ?? '';
            const match = href.match(/\/(tag|parody|artist|character|group|category)\/([^/?#]+)/i);
            if (!match)
                return;
            const type = match[1].toLowerCase();
            const slug = match[2];
            if (slug === 'popular')
                return;
            const id = `${type}:${slug}`;
            if (seenTags.has(id))
                return;
            seenTags.add(id);
            const clone = $(el).clone();
            clone.find('.badge, .t_badge, span').remove();
            const label = clone.text().replace(/\s+\d+$/, '').replace(/\s+/g, ' ').trim();
            if (!label)
                return;
            const tag = App.createTag({ id, label });
            if (type === 'artist') {
                artists.push(label);
                artistTags.push(tag);
            }
            else {
                otherTags.push(tag);
            }
        });
        const tags = [...artistTags, ...otherTags];
        const tagSections = tags.length > 0
            ? [App.createTagSection({ id: 'tags', label: 'Tags', tags })]
            : [];
        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [title],
                image,
                desc: title,
                author: artists.join(', '),
                artist: artists.join(', '),
                status: 'Completed',
                tags: tagSections,
            }),
        });
    }
    parseChapters($, mangaId) {
        const isVietnamese = $('a[href*="/language/vietnamese"]').length > 0;
        return [
            App.createChapter({
                id: mangaId,
                chapNum: 1,
                name: 'Chapter 1',
                langCode: isVietnamese ? '🇻🇳' : '🇬🇧',
            }),
        ];
    }
    extFromCode(code) {
        switch (code.trim().toLowerCase()) {
            case 'p': return 'png';
            case 'g': return 'gif';
            case 'w': return 'webp';
            case 'j':
            default:
                return 'jpg';
        }
    }
    parseChapterPages($, baseUrl) {
        const rawCover = $('.cover img').first().attr('data-src')
            || $('.cover img').first().attr('src')
            || '';
        const coverUrl = this.toAbsoluteUrl(rawCover, baseUrl);
        const lastSlash = coverUrl.lastIndexOf('/');
        if (lastSlash === -1)
            return [];
        const baseDir = coverUrl.slice(0, lastSlash);
        let gThRaw = '';
        $('script').each((_, el) => {
            if (gThRaw)
                return;
            const content = $(el).html() || $(el).text() || '';
            if (content.includes('g_th')) {
                const match = content.match(/g_th\s*=\s*\$\.parseJSON\(\s*'([^']+)'\s*\)/);
                if (match)
                    gThRaw = match[1];
            }
        });
        if (!gThRaw)
            return [];
        const gThObj = JSON.parse(gThRaw);
        const entries = Object.entries(gThObj).sort((a, b) => Number(a[0]) - Number(b[0]));
        return entries.map(([pageNum, info]) => {
            const extCode = (info || 'j').split(',')[0];
            return `${baseDir}/${pageNum}.${this.extFromCode(extCode)}`;
        });
    }
    parseSearchTags($) {
        const tags = [];
        const seen = new Set();
        $('a[href*="/tag/"]').each((_, el) => {
            const href = $(el).attr('href') ?? '';
            const match = href.match(/\/tag\/([^/?#]+)/i);
            if (!match)
                return;
            const slug = match[1];
            if (slug === 'popular')
                return;
            const id = `tag:${slug}`;
            if (seen.has(id))
                return;
            const clone = $(el).clone();
            clone.find('.badge, .t_badge, span').remove();
            const label = clone.text().replace(/\s+\d+$/, '').replace(/\s+/g, ' ').trim();
            if (!label)
                return;
            seen.add(id);
            tags.push(App.createTag({ id, label }));
        });
        return tags.length > 0
            ? [App.createTagSection({ id: 'tags', label: 'Popular Tags', tags })]
            : [];
    }
}
exports.HentaiFoxParser = HentaiFoxParser;

},{}],64:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetSettings = exports.domainSettings = exports.getDomain = exports.DEFAULT_BASE_URL = void 0;
exports.DEFAULT_BASE_URL = 'https://hentaifox.com';
const getDomain = async (stateManager) => {
    return await stateManager.retrieve('baseUrl') ?? exports.DEFAULT_BASE_URL;
};
exports.getDomain = getDomain;
const domainSettings = (stateManager) => {
    return App.createDUINavigationButton({
        id: 'domain_settings',
        label: 'Cài đặt nguồn',
        form: App.createDUIForm({
            sections: async () => [
                App.createDUISection({
                    isHidden: false,
                    id: 'content',
                    rows: async () => [
                        App.createDUIInputField({
                            id: 'baseUrl',
                            label: 'URL cơ sở (Domain)',
                            value: App.createDUIBinding({
                                get: async () => await (0, exports.getDomain)(stateManager),
                                set: async (value) => {
                                    const trimmed = value.trim().replace(/\/+$/, '');
                                    await stateManager.store('baseUrl', trimmed || exports.DEFAULT_BASE_URL);
                                },
                            }),
                        }),
                    ],
                }),
            ],
        }),
    });
};
exports.domainSettings = domainSettings;
function resetSettings(stateManager) {
    return App.createDUIButton({
        id: 'reset',
        label: 'Đặt lại mặc định',
        onTap: async () => {
            await stateManager.store('baseUrl', exports.DEFAULT_BASE_URL);
        },
    });
}
exports.resetSettings = resetSettings;

},{}]},{},[62])(62)
});
