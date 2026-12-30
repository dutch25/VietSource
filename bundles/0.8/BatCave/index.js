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
exports.BatCave = exports.BatCaveInfo = void 0;
const types_1 = require("@paperback/types");
const BatCaveParser_1 = require("./BatCaveParser");
const BatCaveSetting_1 = require("./BatCaveSetting");
exports.BatCaveInfo = {
    version: '1.0.3',
    name: 'BatCave',
    icon: 'icon.png',
    author: 'Dutch25',
    authorWebsite: 'https://github.com/Dutch25',
    description: 'Extension for BatCave.biz - Read Western Comics (Marvel, DC, Indie) Online',
    contentRating: types_1.ContentRating.EVERYONE,
    websiteBaseURL: BatCaveSetting_1.DEFAULT_BASE_URL,
    sourceTags: [],
    intents: types_1.SourceIntents.MANGA_CHAPTERS |
        types_1.SourceIntents.HOMEPAGE_SECTIONS |
        types_1.SourceIntents.SETTINGS_UI |
        types_1.SourceIntents.CLOUDFLARE_BYPASS_REQUIRED,
};
class BatCave extends types_1.Source {
    constructor() {
        super(...arguments);
        this.stateManager = App.createSourceStateManager();
        this.parser = new BatCaveParser_1.BatCaveParser();
        this.requestManager = App.createRequestManager({
            requestsPerSecond: 3,
            requestTimeout: 25000,
            interceptor: {
                interceptRequest: async (request) => {
                    const baseUrl = await this.getBaseUrl();
                    const hasReferer = Boolean(request.headers?.['referer'] || request.headers?.['Referer']);
                    request.headers = {
                        ...(request.headers ?? {}),
                        ...(hasReferer ? {} : { 'referer': `${baseUrl}/` }),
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
        return await (0, BatCaveSetting_1.getDomain)(this.stateManager);
    }
    async getSourceMenu() {
        return App.createDUISection({
            id: 'main',
            header: 'Cài đặt nguồn BatCave',
            isHidden: false,
            rows: async () => [
                (0, BatCaveSetting_1.domainSettings)(this.stateManager),
                (0, BatCaveSetting_1.resetSettings)(this.stateManager),
            ],
        });
    }
    getMangaShareUrl(mangaId) {
        return `${BatCaveSetting_1.DEFAULT_BASE_URL}/${mangaId.replace(/^\/+/, '')}`;
    }
    checkCloudflare(status, data) {
        if (status === 403 ||
            status === 503 ||
            (data && (data.includes('Just a moment...') ||
                data.includes('__guard_trust') ||
                data.includes('/_c/') ||
                data.includes('cf-challenge') ||
                data.includes('Enable JavaScript and cookies')))) {
            throw new Error(`CLOUDFLARE BYPASS ERROR:\nPlease go to ${exports.BatCaveInfo.name} source and press the cloud icon to bypass Cloudflare / site protection.`);
        }
    }
    async getCloudflareBypassRequestAsync() {
        const baseUrl = await this.getBaseUrl();
        return App.createRequest({
            url: `${baseUrl}/`,
            method: 'GET',
            headers: {
                'referer': `${baseUrl}/`,
                'user-agent': await this.requestManager.getDefaultUserAgent(),
            },
        });
    }
    async fetchHtml(url) {
        const request = App.createRequest({ url, method: 'GET' });
        const response = await this.requestManager.schedule(request, 1);
        const body = response.data;
        this.checkCloudflare(response.status, body);
        return this.cheerio.load(body);
    }
    async postFormHtml(url, formBody) {
        const request = App.createRequest({
            url,
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            data: formBody,
        });
        const response = await this.requestManager.schedule(request, 1);
        const body = response.data;
        this.checkCloudflare(response.status, body);
        return this.cheerio.load(body);
    }
    async getHomePageSections(sectionCallback) {
        const baseUrl = await this.getBaseUrl();
        const sections = [
            App.createHomeSection({
                id: 'popular',
                title: 'Popular Comics',
                containsMoreItems: true,
                type: types_1.HomeSectionType.singleRowNormal,
            }),
            App.createHomeSection({
                id: 'views',
                title: 'Most Viewed',
                containsMoreItems: true,
                type: types_1.HomeSectionType.singleRowNormal,
            }),
            App.createHomeSection({
                id: 'latest',
                title: 'Latest Releases',
                containsMoreItems: true,
                type: types_1.HomeSectionType.singleRowNormal,
            }),
        ];
        for (const section of sections) {
            sectionCallback(section);
        }
        try {
            const $pop = await this.postFormHtml(`${baseUrl}/comix/`, 'dlenewssortby=rating&dledirection=desc&set_new_sort=dle_sort_cat_1&set_direction_sort=dle_direction_cat_1');
            sections[0].items = this.parser.parseSearchMangas($pop, baseUrl).items;
            sectionCallback(sections[0]);
        }
        catch {
            // Keep empty on section failure
        }
        try {
            const $views = await this.postFormHtml(`${baseUrl}/comix/`, 'dlenewssortby=news_read&dledirection=desc&set_new_sort=dle_sort_cat_1&set_direction_sort=dle_direction_cat_1');
            sections[1].items = this.parser.parseSearchMangas($views, baseUrl).items;
            sectionCallback(sections[1]);
        }
        catch {
            // Keep empty on section failure
        }
        try {
            const $latest = await this.fetchHtml(`${baseUrl}/`);
            sections[2].items = this.parser.parseLatestMangas($latest, baseUrl).items;
            sectionCallback(sections[2]);
        }
        catch {
            // Keep empty on section failure
        }
    }
    async getViewMoreItems(homepageSectionId, metadata) {
        const baseUrl = await this.getBaseUrl();
        const page = metadata?.page ?? 1;
        const pageSegment = page > 1 ? `page/${page}/` : '';
        if (homepageSectionId === 'latest') {
            const $ = await this.fetchHtml(`${baseUrl}/${pageSegment}`);
            const { items, hasNextPage } = this.parser.parseLatestMangas($, baseUrl);
            return App.createPagedResults({
                results: items,
                metadata: hasNextPage ? { page: page + 1 } : undefined,
            });
        }
        const sortBy = homepageSectionId === 'views' ? 'news_read' : 'rating';
        const $ = await this.postFormHtml(`${baseUrl}/comix/${pageSegment}`, `dlenewssortby=${sortBy}&dledirection=desc&set_new_sort=dle_sort_cat_1&set_direction_sort=dle_direction_cat_1`);
        const { items, hasNextPage } = this.parser.parseSearchMangas($, baseUrl);
        return App.createPagedResults({
            results: items,
            metadata: hasNextPage ? { page: page + 1 } : undefined,
        });
    }
    async getMangaDetails(mangaId) {
        const baseUrl = await this.getBaseUrl();
        const cleanId = mangaId.replace(/^\/+/, '');
        const $ = await this.fetchHtml(`${baseUrl}/${cleanId}`);
        if ($('header.page__header').length === 0 && $('h1').length === 0) {
            throw new Error(`CLOUDFLARE BYPASS ERROR:\nPlease go to ${exports.BatCaveInfo.name} source and press the cloud icon to refresh site protection.`);
        }
        return this.parser.parseMangaDetails($, cleanId, baseUrl);
    }
    async getChapters(mangaId) {
        const baseUrl = await this.getBaseUrl();
        const cleanId = mangaId.replace(/^\/+/, '');
        const $ = await this.fetchHtml(`${baseUrl}/${cleanId}`);
        if ($('header.page__header').length === 0 && $('script').filter((_, el) => ($(el).html() || $(el).text() || '').includes('window.__DATA__')).length === 0) {
            throw new Error(`CLOUDFLARE BYPASS ERROR:\nPlease go to ${exports.BatCaveInfo.name} source and press the cloud icon to refresh site protection.`);
        }
        return this.parser.parseChapters($);
    }
    async getChapterDetails(mangaId, chapterId) {
        const baseUrl = await this.getBaseUrl();
        const [newsId, rawChapId] = chapterId.split('/');
        const chapNumMatch = (rawChapId ?? '').match(/^\d+/);
        const numericChapId = chapNumMatch ? chapNumMatch[0] : (rawChapId ?? chapterId);
        const request = App.createRequest({
            url: `${baseUrl}/engine/ajax/controller.php?mod=api&action=reader/getChapterData`,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'Origin': baseUrl,
                'Referer': `${baseUrl}/reader/${newsId}/${numericChapId}`,
            },
            data: JSON.stringify({
                news_id: newsId,
                chapter_id: numericChapId,
            }),
        });
        const response = await this.requestManager.schedule(request, 1);
        const rawBody = response.data;
        this.checkCloudflare(response.status, rawBody);
        const parsed = JSON.parse(rawBody);
        const images = parsed.data?.images ?? [];
        const pages = images.map((img) => {
            const trimmed = img.trim();
            return trimmed.startsWith('http')
                ? trimmed
                : `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
        });
        if (pages.length === 0) {
            throw new Error(`No pages found for chapter ${chapterId}`);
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
        const pageSegment = page > 1 ? `page/${page}/` : '';
        const searchText = (query.title ?? '').trim();
        if (searchText) {
            const url = `${baseUrl}/search/${encodeURIComponent(searchText)}/${pageSegment}`;
            const $ = await this.fetchHtml(url);
            const { items, hasNextPage } = this.parser.parseSearchMangas($, baseUrl);
            return App.createPagedResults({
                results: items,
                metadata: hasNextPage ? { page: page + 1 } : undefined,
            });
        }
        const includedTags = query.includedTags ?? [];
        const publisherIds = includedTags
            .filter((t) => t.id.startsWith('p:'))
            .map((t) => t.id.slice(2));
        const genreIds = includedTags
            .filter((t) => t.id.startsWith('g:'))
            .map((t) => t.id.slice(2));
        const filterParts = [];
        if (publisherIds.length > 0)
            filterParts.push(`p=${publisherIds.join(',')}`);
        if (genreIds.length > 0)
            filterParts.push(`g=${genreIds.join(',')}`);
        if (filterParts.length === 0) {
            filterParts.push('y[from]=1926', `y[to]=${new Date().getFullYear()}`);
        }
        const url = `${baseUrl}/ComicList/${filterParts.join('/')}/${pageSegment}`;
        const $ = await this.postFormHtml(url, 'dlenewssortby=rating&dledirection=desc&set_new_sort=dle_sort_xfilter&set_direction_sort=dle_direction_xfilter');
        const { items, hasNextPage } = this.parser.parseSearchMangas($, baseUrl);
        return App.createPagedResults({
            results: items,
            metadata: hasNextPage ? { page: page + 1 } : undefined,
        });
    }
    async getSearchTags() {
        try {
            const baseUrl = await this.getBaseUrl();
            const $ = await this.fetchHtml(`${baseUrl}/comix/`);
            return this.parser.parseSearchTags($);
        }
        catch {
            return [];
        }
    }
}
exports.BatCave = BatCave;

},{"./BatCaveParser":63,"./BatCaveSetting":64,"@paperback/types":61}],63:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BatCaveParser = void 0;
class BatCaveParser {
    normalizeMangaId(href, baseUrl) {
        let path = href.trim();
        if (path.startsWith('http')) {
            path = path.replace(/^https?:\/\/[^/]+/, '');
        }
        return path.replace(/^\/+/, '');
    }
    posterUrl(mangaId, baseUrl) {
        const lastSegment = mangaId.split('/').filter(Boolean).pop() ?? '';
        const numericId = lastSegment.split('-')[0];
        if (/^\d+$/.test(numericId)) {
            return `${baseUrl}/uploads/posts/hd/${numericId}.webp`;
        }
        return `${baseUrl}/templates/batcave/images/no-poster.png`;
    }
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
    parseLatestMangas($, baseUrl) {
        const items = [];
        const seen = new Set();
        $('#content-load > .latest.grid-item').each((_, el) => {
            const anchor = $(el).find('.latest__title > a').first();
            const title = anchor.text().trim();
            const href = anchor.attr('href') ?? '';
            if (!title || !href)
                return;
            const mangaId = this.normalizeMangaId(href, baseUrl);
            if (!mangaId || seen.has(mangaId))
                return;
            seen.add(mangaId);
            const subtitle = $(el).find('.latest__chapter, .latest__info').first().text().trim() || undefined;
            const fallbackImg = $(el).find('img').first().attr('data-src') || $(el).find('img').first().attr('src') || '';
            const image = /^\d+$/.test((mangaId.split('/').pop() ?? '').split('-')[0])
                ? this.posterUrl(mangaId, baseUrl)
                : this.toAbsoluteUrl(fallbackImg, baseUrl);
            items.push(App.createPartialSourceManga({
                mangaId,
                title,
                image,
                subtitle,
            }));
        });
        const hasNextPage = $('li.pagination a[href]').length > 0;
        return { items, hasNextPage };
    }
    parseSearchMangas($, baseUrl) {
        const items = [];
        const seen = new Set();
        $('#dle-content > .readed').each((_, el) => {
            const anchor = $(el).find('.readed__title > a').first();
            const title = anchor.text().trim();
            const href = anchor.attr('href') ?? '';
            if (!title || !href)
                return;
            const mangaId = this.normalizeMangaId(href, baseUrl);
            if (!mangaId || seen.has(mangaId))
                return;
            seen.add(mangaId);
            const fallbackImg = $(el).find('img').first().attr('data-src') || $(el).find('img').first().attr('src') || '';
            const image = /^\d+$/.test((mangaId.split('/').pop() ?? '').split('-')[0])
                ? this.posterUrl(mangaId, baseUrl)
                : this.toAbsoluteUrl(fallbackImg, baseUrl);
            items.push(App.createPartialSourceManga({
                mangaId,
                title,
                image,
            }));
        });
        const lastPaginationChild = $('div.pagination__pages').children().last();
        const hasNextPage = lastPaginationChild.length > 0 && lastPaginationChild.prop('tagName')?.toLowerCase() === 'a';
        return { items, hasNextPage };
    }
    getPageListItem($, label) {
        let value = '';
        $('.page__list > li').each((_, el) => {
            if (value)
                return;
            const divText = $(el).find('> div').first().text().trim();
            if (divText.toLowerCase().includes(label.toLowerCase())) {
                const anchorText = $(el).find('> a').first().text().trim();
                if (anchorText) {
                    value = anchorText;
                }
                else {
                    const clone = $(el).clone();
                    clone.find('div').remove();
                    value = clone.text().trim();
                }
            }
        });
        return value;
    }
    formatSlugTitle(mangaId) {
        const last = mangaId.split('/').filter(Boolean).pop() ?? mangaId;
        const cleaned = last.replace(/^\d+-/, '').replace(/\.html?$/i, '');
        return cleaned
            .replace(/[-_]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\b\w/g, (ch) => ch.toUpperCase()) || mangaId;
    }
    parseMangaDetails($, mangaId, baseUrl) {
        const ogTitle = ($('meta[property="og:title"]').attr('content') ?? '').split('|')[0].split('—')[0].trim();
        const title = $('header.page__header h1').first().text().replace(/\s+/g, ' ').trim()
            || $('h1').first().text().replace(/\s+/g, ' ').trim()
            || ogTitle
            || this.formatSlugTitle(mangaId);
        const rawPoster = $('div.page__poster img').first().attr('src')
            || $('div.page__poster img').first().attr('data-src')
            || '';
        const image = rawPoster ? this.toAbsoluteUrl(rawPoster, baseUrl) : this.posterUrl(mangaId, baseUrl);
        const publisher = this.getPageListItem($, 'Publisher');
        const year = this.getPageListItem($, 'Year');
        const bodyDesc = ($('div.page__text').first().text() || $('meta[property="og:description"]').attr('content') || '')
            .replace(/\s+/g, ' ')
            .trim();
        const descParts = [];
        if (publisher || year) {
            descParts.push([publisher, year].filter(Boolean).join(' • '));
        }
        if (bodyDesc) {
            descParts.push(bodyDesc);
        }
        const author = this.getPageListItem($, 'Writer');
        const artist = this.getPageListItem($, 'Artist');
        const releaseType = this.getPageListItem($, 'Release type');
        let status = 'Unknown';
        if (releaseType.toLowerCase().includes('ongoing')) {
            status = 'Ongoing';
        }
        else if (releaseType.toLowerCase().includes('completed')) {
            status = 'Completed';
        }
        const tags = [];
        $('div.page__tags a').each((_, el) => {
            const label = $(el).text().trim();
            const href = $(el).attr('href') ?? '';
            const genreMatch = href.match(/g=(\d+)/) || href.match(/\/([^/]+)\/?$/);
            const id = genreMatch ? `g:${genreMatch[1]}` : `tag:${label}`;
            if (label) {
                tags.push(App.createTag({ id, label }));
            }
        });
        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [title],
                image,
                desc: descParts.join('\n\n') || title,
                author,
                artist,
                status,
                tags: tags.length > 0 ? [
                    App.createTagSection({
                        id: 'genres',
                        label: 'Genres',
                        tags,
                    }),
                ] : [],
            }),
        });
    }
    parseDleDate(dateStr) {
        const match = dateStr.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
        if (!match)
            return undefined;
        const day = parseInt(match[1], 10);
        const month = parseInt(match[2], 10) - 1;
        const year = parseInt(match[3], 10);
        const parsed = new Date(year, month, day);
        return isNaN(parsed.getTime()) ? undefined : parsed;
    }
    extractJsonObject(scriptContent, marker) {
        const markerIdx = scriptContent.indexOf(marker);
        if (markerIdx === -1)
            return null;
        const eqIdx = scriptContent.indexOf('=', markerIdx + marker.length);
        if (eqIdx === -1)
            return null;
        const startBrace = scriptContent.indexOf('{', eqIdx);
        if (startBrace === -1)
            return null;
        let depth = 0;
        let inString = false;
        let escaped = false;
        for (let i = startBrace; i < scriptContent.length; i++) {
            const ch = scriptContent[i];
            if (escaped) {
                escaped = false;
                continue;
            }
            if (ch === '\\' && inString) {
                escaped = true;
                continue;
            }
            if (ch === '"') {
                inString = !inString;
                continue;
            }
            if (!inString) {
                if (ch === '{')
                    depth++;
                else if (ch === '}') {
                    depth--;
                    if (depth === 0) {
                        return scriptContent.slice(startBrace, i + 1);
                    }
                }
            }
        }
        return null;
    }
    parseChapters($) {
        let jsonStr = null;
        $('script').each((_, el) => {
            if (jsonStr)
                return;
            const content = $(el).html() || $(el).text() || '';
            if (content.includes('window.__DATA__')) {
                jsonStr = this.extractJsonObject(content, 'window.__DATA__');
            }
        });
        if (!jsonStr) {
            // Fallback: try parsing /reader/{newsId}/{chapId} links directly from HTML
            const fallbackChapters = [];
            const seen = new Set();
            $('a[href*="/reader/"]').each((_, el) => {
                const href = $(el).attr('href') ?? '';
                const match = href.match(/\/reader\/(\d+)\/(\d+)/);
                if (!match)
                    return;
                const id = `${match[1]}/${match[2]}`;
                if (seen.has(id))
                    return;
                seen.add(id);
                const name = $(el).text().replace(/\s+/g, ' ').trim() || `Issue #${fallbackChapters.length + 1}`;
                const numMatch = name.match(/#?(\d+(?:\.\d+)?)/);
                const chapNum = numMatch ? parseFloat(numMatch[1]) : fallbackChapters.length + 1;
                fallbackChapters.push(App.createChapter({
                    id,
                    chapNum,
                    name,
                    langCode: '🇺🇸',
                }));
            });
            if (fallbackChapters.length > 0) {
                return fallbackChapters;
            }
            const pageTitle = $('title').first().text().trim() || 'Unknown';
            throw new Error(`Chapter data (window.__DATA__) not found (page title: ${pageTitle})`);
        }
        const data = JSON.parse(jsonStr);
        const list = data.chapters ?? [];
        return list.map((chap, idx) => {
            const parsedPosi = Number(chap.posi);
            const chapNum = !isNaN(parsedPosi) && chap.posi !== undefined && chap.posi !== null
                ? parsedPosi
                : idx + 1;
            return App.createChapter({
                id: `${data.news_id}/${chap.id}`,
                chapNum,
                name: chap.title || `Issue #${chapNum}`,
                langCode: '🇺🇸',
                time: chap.date ? this.parseDleDate(chap.date) : undefined,
            });
        });
    }
    parseSearchTags($) {
        let jsonStr = null;
        $('script').each((_, el) => {
            if (jsonStr)
                return;
            const content = $(el).html() || $(el).text() || '';
            if (content.includes('window.__XFILTER__')) {
                jsonStr = this.extractJsonObject(content, 'window.__XFILTER__');
            }
        });
        if (!jsonStr)
            return [];
        const parsed = JSON.parse(jsonStr);
        const sections = [];
        const genres = (parsed.filter_items?.g?.values ?? []).map((item) => App.createTag({ id: `g:${item.id}`, label: item.value }));
        if (genres.length > 0) {
            sections.push(App.createTagSection({ id: 'genres', label: 'Genres', tags: genres }));
        }
        const publishers = (parsed.filter_items?.p?.values ?? []).map((item) => App.createTag({ id: `p:${item.id}`, label: item.value }));
        if (publishers.length > 0) {
            sections.push(App.createTagSection({ id: 'publishers', label: 'Publishers', tags: publishers }));
        }
        return sections;
    }
}
exports.BatCaveParser = BatCaveParser;

},{}],64:[function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetSettings = exports.domainSettings = exports.getDomain = exports.DEFAULT_BASE_URL = void 0;
exports.DEFAULT_BASE_URL = 'https://batcave.biz';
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
