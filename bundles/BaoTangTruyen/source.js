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
exports.BaoTangTruyen = exports.BaoTangTruyenInfo = void 0;
const types_1 = require("@paperback/types");
const BaoTangTruyenParser_1 = require("./BaoTangTruyenParser");
const BaoTangTruyenSetting_1 = require("./BaoTangTruyenSetting");
exports.BaoTangTruyenInfo = {
    version: '1.0.0',
    name: 'BaoTangTruyen',
    icon: 'icon.png',
    author: 'Dutch25',
    authorWebsite: 'https://github.com/Dutch25',
    description: 'Extension đọc truyện tranh Manga, Manhwa, Manhua, Comic từ baotangtruyen.vip',
    contentRating: types_1.ContentRating.MATURE,
    websiteBaseURL: BaoTangTruyenSetting_1.DEFAULT_BASE_URL,
    sourceTags: [],
    intents: types_1.SourceIntents.MANGA_CHAPTERS |
        types_1.SourceIntents.HOMEPAGE_SECTIONS |
        types_1.SourceIntents.SETTINGS_UI,
};
class BaoTangTruyen extends types_1.Source {
    constructor() {
        super(...arguments);
        this.stateManager = App.createSourceStateManager();
        this.parser = new BaoTangTruyenParser_1.BaoTangTruyenParser();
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
    }
    async getBaseUrl() {
        return await (0, BaoTangTruyenSetting_1.getDomain)(this.stateManager);
    }
    async getSourceMenu() {
        return App.createDUISection({
            id: 'main',
            header: 'Cài đặt nguồn BaoTangTruyen',
            isHidden: false,
            rows: async () => [
                (0, BaoTangTruyenSetting_1.domainSettings)(this.stateManager),
                (0, BaoTangTruyenSetting_1.resetSettings)(this.stateManager),
            ],
        });
    }
    getMangaShareUrl(mangaId) {
        return `${BaoTangTruyenSetting_1.DEFAULT_BASE_URL}/truyen-tranh/${mangaId}`;
    }
    async fetchHtml(url) {
        const request = App.createRequest({ url, method: 'GET' });
        const response = await this.requestManager.schedule(request, 1);
        return this.cheerio.load(response.data);
    }
    async getHomePageSections(sectionCallback) {
        const baseUrl = await this.getBaseUrl();
        const sections = [
            { id: 'featured', title: 'Truyện Đề Cử', url: `${baseUrl}/`, more: false, type: types_1.HomeSectionType.featured },
            { id: 'latest', title: 'Mới Cập Nhật', url: `${baseUrl}/`, more: true, type: types_1.HomeSectionType.singleRowNormal },
            { id: 'hot', title: 'Truyện Hot', url: `${baseUrl}/truyen-hot`, more: true, type: types_1.HomeSectionType.singleRowNormal },
            { id: 'manhwa', title: 'Manhwa', url: `${baseUrl}/tim-truyen/manhwa`, more: true, type: types_1.HomeSectionType.singleRowNormal },
            { id: 'manhua', title: 'Manhua', url: `${baseUrl}/tim-truyen/manhua`, more: true, type: types_1.HomeSectionType.singleRowNormal },
            { id: 'manga', title: 'Manga', url: `${baseUrl}/tim-truyen/manga`, more: true, type: types_1.HomeSectionType.singleRowNormal },
            { id: 'comic', title: 'Comic', url: `${baseUrl}/tim-truyen/comic`, more: true, type: types_1.HomeSectionType.singleRowNormal },
        ];
        const sectionObjs = sections.map((sec) => {
            const obj = App.createHomeSection({
                id: sec.id,
                title: sec.title,
                containsMoreItems: sec.more,
                type: sec.type,
            });
            sectionCallback(obj);
            return obj;
        });
        let $home = null;
        for (let i = 0; i < sections.length; i++) {
            const sec = sections[i];
            try {
                let $;
                if (sec.url === `${baseUrl}/`) {
                    if (!$home)
                        $home = await this.fetchHtml(sec.url);
                    $ = $home;
                }
                else {
                    $ = await this.fetchHtml(sec.url);
                }
                sectionObjs[i].items = sec.id === 'featured'
                    ? this.parser.parseFeatured($, baseUrl)
                    : this.parser.parseMangaList($, baseUrl);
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
        let url = `${baseUrl}/?page=${page}`;
        if (homepageSectionId === 'hot') {
            url = `${baseUrl}/truyen-hot?page=${page}`;
        }
        else if (['manhwa', 'manhua', 'manga', 'comic'].includes(homepageSectionId)) {
            url = `${baseUrl}/tim-truyen/${homepageSectionId}?page=${page}`;
        }
        const $ = await this.fetchHtml(url);
        const results = this.parser.parseMangaList($, baseUrl);
        const isLast = results.length === 0 || this.parser.isLastPage($);
        return App.createPagedResults({
            results,
            metadata: isLast ? undefined : { page: page + 1 },
        });
    }
    async getMangaDetails(mangaId) {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/truyen-tranh/${mangaId}`);
        return this.parser.parseMangaDetails($, mangaId, baseUrl);
    }
    async getChapters(mangaId) {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/truyen-tranh/${mangaId}`);
        return this.parser.parseChapters($, mangaId);
    }
    async getChapterDetails(mangaId, chapterId) {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/truyen-tranh/${mangaId}/${chapterId}`);
        const pages = this.parser.parseChapterDetails($, baseUrl);
        if (pages.length === 0) {
            throw new Error(`No pages found for ${mangaId}/${chapterId}`);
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
            url = `${baseUrl}/tim-truyen?keyword=${encodeURIComponent(keyword)}&page=${page}`;
        }
        else if (selectedTag) {
            url = `${baseUrl}/tim-truyen/${selectedTag.id}?page=${page}`;
        }
        else {
            url = `${baseUrl}/tim-truyen?page=${page}`;
        }
        const $ = await this.fetchHtml(url);
        const results = this.parser.parseMangaList($, baseUrl);
        const isLast = results.length === 0 || this.parser.isLastPage($);
        return App.createPagedResults({
            results,
            metadata: isLast ? undefined : { page: page + 1 },
        });
    }
    async getSearchTags() {
        try {
            const baseUrl = await this.getBaseUrl();
            const $ = await this.fetchHtml(`${baseUrl}/tim-truyen`);
            return this.parser.parseSearchTags($);
        }
        catch {
            return [];
        }
    }
}
exports.BaoTangTruyen = BaoTangTruyen;

},{"./BaoTangTruyenParser":63,"./BaoTangTruyenSetting":64,"@paperback/types":61}],63:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BaoTangTruyenParser = void 0;
class BaoTangTruyenParser {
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
    extractMangaId(href) {
        const match = href.match(/\/truyen-tranh\/([^/?#]+)/i);
        return match ? match[1] : '';
    }
    parseFeatured($, baseUrl) {
        const items = [];
        const seen = new Set();
        $('.items-slide .item').each((_, el) => {
            const link = $(el).find('h3 a, a').first();
            const href = link.attr('href') ?? '';
            const mangaId = this.extractMangaId(href);
            if (!mangaId || seen.has(mangaId))
                return;
            const title = $(el).find('h3 a').first().text().trim()
                || $(el).find('img').first().attr('alt')?.trim()
                || mangaId;
            const rawImg = $(el).find('img').first().attr('data-original')
                || $(el).find('img').first().attr('data-src')
                || $(el).find('img').first().attr('src')
                || '';
            const image = this.toAbsoluteUrl(rawImg, baseUrl);
            const subtitle = $(el).find('.slide-caption > a').first().text().trim() || undefined;
            seen.add(mangaId);
            items.push(App.createPartialSourceManga({
                mangaId,
                title,
                image,
                subtitle,
            }));
        });
        return items;
    }
    parseMangaList($, baseUrl) {
        const items = [];
        const seen = new Set();
        $('.items .item').each((_, el) => {
            const link = $(el).find('h3 a, .image a').first();
            const href = link.attr('href') ?? '';
            const mangaId = this.extractMangaId(href);
            if (!mangaId || seen.has(mangaId))
                return;
            const title = $(el).find('h3 a').first().text().trim()
                || $(el).find('img').first().attr('alt')?.trim()
                || mangaId;
            const rawImg = $(el).find('img').first().attr('data-original')
                || $(el).find('img').first().attr('data-src')
                || $(el).find('img').first().attr('src')
                || '';
            const image = this.toAbsoluteUrl(rawImg, baseUrl);
            const subtitle = $(el).find('ul.comic-item li.chapter a').first().text().trim() || undefined;
            seen.add(mangaId);
            items.push(App.createPartialSourceManga({
                mangaId,
                title,
                image,
                subtitle,
            }));
        });
        return items;
    }
    isLastPage($) {
        const pagination = $('ul.pagination');
        if (pagination.length === 0)
            return true;
        const lastLi = pagination.find('li.page-item').last();
        if (lastLi.hasClass('disabled') || lastLi.hasClass('active')) {
            return true;
        }
        return lastLi.find('a').length === 0;
    }
    parseMangaDetails($, mangaId, baseUrl) {
        const title = $('h1.title-detail, h1').first().text().replace(/\s+/g, ' ').trim() || mangaId;
        const rawImg = $('.detail-info .col-image img, .col-image img').first().attr('data-original')
            || $('.detail-info .col-image img, .col-image img').first().attr('src')
            || '';
        const image = this.toAbsoluteUrl(rawImg, baseUrl);
        const author = $('.author .col-xs-8').first().text().replace(/\s+/g, ' ').trim();
        const statusText = $('.status .col-xs-8').first().text().replace(/\s+/g, ' ').trim();
        const desc = ($('.detail-content .summary').first().text() || $('.detail-content p').first().text() || '')
            .replace(/\s+/g, ' ')
            .trim();
        const tags = [];
        $('.kind .col-xs-8 a').each((_, el) => {
            const label = $(el).text().trim();
            const href = $(el).attr('href') ?? '';
            const match = href.match(/\/tim-truyen\/([^/?#]+)/i);
            const id = match ? match[1] : label.toLowerCase();
            if (label) {
                tags.push(App.createTag({ id, label }));
            }
        });
        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [title],
                image,
                desc: desc || title,
                author: author && author !== 'Đang cập nhật' ? author : '',
                artist: '',
                status: statusText || 'Đang tiến hành',
                tags: tags.length > 0 ? [
                    App.createTagSection({
                        id: 'genres',
                        label: 'Thể loại',
                        tags,
                    }),
                ] : [],
            }),
        });
    }
    parseRelativeTime(timeStr) {
        const str = timeStr.trim().toLowerCase();
        if (!str)
            return undefined;
        const now = Date.now();
        const numMatch = str.match(/(\d+)/);
        if (numMatch) {
            const val = parseInt(numMatch[1], 10);
            if (str.includes('giây'))
                return new Date(now - val * 1000);
            if (str.includes('phút'))
                return new Date(now - val * 60 * 1000);
            if (str.includes('giờ'))
                return new Date(now - val * 3600 * 1000);
            if (str.includes('ngày'))
                return new Date(now - val * 86400 * 1000);
            if (str.includes('tuần'))
                return new Date(now - val * 7 * 86400 * 1000);
            if (str.includes('tháng'))
                return new Date(now - val * 30 * 86400 * 1000);
            if (str.includes('năm'))
                return new Date(now - val * 365 * 86400 * 1000);
        }
        const dateMatch = str.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
        if (dateMatch) {
            const day = parseInt(dateMatch[1], 10);
            const month = parseInt(dateMatch[2], 10) - 1;
            let year = parseInt(dateMatch[3], 10);
            if (year < 100)
                year += 2000;
            const parsed = new Date(year, month, day);
            if (!isNaN(parsed.getTime()))
                return parsed;
        }
        return undefined;
    }
    parseChapters($, mangaId) {
        const chapters = [];
        const seen = new Set();
        $('#nt_listchapter ul li.row, .list-chapter ul li.row').each((_, el) => {
            const link = $(el).find('a').first();
            const href = link.attr('href') ?? '';
            if (!href)
                return;
            const parts = href.split('/').filter(Boolean);
            const chapSlug = parts.pop() ?? '';
            if (!chapSlug || seen.has(chapSlug))
                return;
            const name = link.text().replace(/\s+/g, ' ').trim() || chapSlug;
            const numMatch = name.match(/(\d+(?:\.\d+)?)/) || chapSlug.match(/(\d+(?:\.\d+)?)/);
            const chapNum = numMatch ? parseFloat(numMatch[1]) : 0;
            const timeText = $(el).find('.col-xs-4').first().text().trim();
            const time = this.parseRelativeTime(timeText);
            seen.add(chapSlug);
            chapters.push(App.createChapter({
                id: chapSlug,
                chapNum: isNaN(chapNum) ? 0 : chapNum,
                name,
                langCode: '🇻🇳',
                time,
            }));
        });
        return chapters;
    }
    parseChapterDetails($, baseUrl) {
        const pages = [];
        const seen = new Set();
        $('.reading-detail .page-chapter img').each((_, el) => {
            const rawSrc = $(el).attr('data-original')
                || $(el).attr('data-src')
                || $(el).attr('src')
                || '';
            const url = this.toAbsoluteUrl(rawSrc, baseUrl);
            if (url && !url.startsWith('data:image') && !seen.has(url)) {
                seen.add(url);
                pages.push(url);
            }
        });
        return pages;
    }
    parseSearchTags($) {
        const tags = [];
        const seen = new Set();
        $('.genres a, .dropdown-genres a').each((_, el) => {
            const href = $(el).attr('href') ?? '';
            const match = href.match(/\/tim-truyen\/([^/?#]+)/i);
            const label = $(el).text().trim();
            if (!match || !label || seen.has(match[1]))
                return;
            seen.add(match[1]);
            tags.push(App.createTag({ id: match[1], label }));
        });
        return tags.length > 0 ? [
            App.createTagSection({
                id: 'genres',
                label: 'Thể loại',
                tags,
            }),
        ] : [];
    }
}
exports.BaoTangTruyenParser = BaoTangTruyenParser;

},{}],64:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetSettings = exports.domainSettings = exports.getDomain = exports.DEFAULT_BASE_URL = void 0;
exports.DEFAULT_BASE_URL = 'https://www.baotangtruyen.vip';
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
