#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <AVFoundation/AVFoundation.h>
#import <objc/runtime.h>

static NSURLRequest *VSBypassCacheRequestIfNeeded(NSURLRequest *request) {
    NSString *host = request.URL.host.lowercaseString;
    if (!host || (![host hasSuffix:@"github.io"] && ![host isEqualToString:@"raw.githubusercontent.com"])) {
        return request;
    }
    NSMutableURLRequest *mut = [request mutableCopy];
    mut.cachePolicy = NSURLRequestReloadIgnoringLocalCacheData;
    [mut setValue:@"no-cache, no-store, must-revalidate" forHTTPHeaderField:@"Cache-Control"];
    [mut setValue:@"no-cache" forHTTPHeaderField:@"Pragma"];
    return [mut copy];
}

static IMP orig_dataTaskWithRequest = NULL;
static IMP orig_dataTaskWithRequestCompletion = NULL;

static NSURLSessionDataTask *vs_dataTaskWithRequest(id self, SEL _cmd, NSURLRequest *request) {
    NSURLRequest *req = VSBypassCacheRequestIfNeeded(request);
    return ((NSURLSessionDataTask *(*)(id, SEL, NSURLRequest *))orig_dataTaskWithRequest)(self, _cmd, req);
}

static NSURLSessionDataTask *vs_dataTaskWithRequestCompletion(id self, SEL _cmd, NSURLRequest *request, void (^completionHandler)(NSData *, NSURLResponse *, NSError *)) {
    NSURLRequest *req = VSBypassCacheRequestIfNeeded(request);
    return ((NSURLSessionDataTask *(*)(id, SEL, NSURLRequest *, void (^)(NSData *, NSURLResponse *, NSError *)))orig_dataTaskWithRequestCompletion)(self, _cmd, req, completionHandler);
}

static void VSInstallURLSessionCacheBypass(void) {
    Class cls = [NSURLSession class];
    Method m1 = class_getInstanceMethod(cls, @selector(dataTaskWithRequest:));
    if (m1) {
        orig_dataTaskWithRequest = method_setImplementation(m1, (IMP)vs_dataTaskWithRequest);
    }
    Method m2 = class_getInstanceMethod(cls, @selector(dataTaskWithRequest:completionHandler:));
    if (m2) {
        orig_dataTaskWithRequestCompletion = method_setImplementation(m2, (IMP)vs_dataTaskWithRequestCompletion);
    }
}

@interface VSToolsManager : NSObject <AVSpeechSynthesizerDelegate>
@property (nonatomic, strong) UIButton *floatingBtn;
@property (nonatomic, strong) AVSpeechSynthesizer *synthesizer;
@property (nonatomic, assign) float speechRate;
@property (nonatomic, strong) NSMutableArray<NSString *> *chunks;
@property (nonatomic, assign) NSUInteger currentChunk;
@property (nonatomic, assign) BOOL installed;
+ (instancetype)shared;
- (void)installIfNeeded;
@end

@implementation VSToolsManager

+ (instancetype)shared {
    static VSToolsManager *inst = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        inst = [[VSToolsManager alloc] init];
        inst.speechRate = AVSpeechUtteranceDefaultSpeechRate;
        inst.chunks = [NSMutableArray array];
    });
    return inst;
}

- (UIWindow *)activeKeyWindow {
    for (UIScene *scene in [UIApplication sharedApplication].connectedScenes) {
        if (scene.activationState == UISceneActivationStateForegroundActive &&
            [scene isKindOfClass:[UIWindowScene class]]) {
            UIWindowScene *ws = (UIWindowScene *)scene;
            for (UIWindow *w in ws.windows) {
                if (w.isKeyWindow) return w;
            }
            if (ws.windows.count > 0) return ws.windows.firstObject;
        }
    }
    return nil;
}

- (UIViewController *)topViewControllerFrom:(UIViewController *)root {
    if (!root) return nil;
    while (root.presentedViewController) {
        root = root.presentedViewController;
    }
    if ([root isKindOfClass:[UINavigationController class]]) {
        return [self topViewControllerFrom:((UINavigationController *)root).topViewController];
    }
    if ([root isKindOfClass:[UITabBarController class]]) {
        return [self topViewControllerFrom:((UITabBarController *)root).selectedViewController];
    }
    return root;
}

- (void)installIfNeeded {
    if (self.installed) return;
    UIWindow *win = [self activeKeyWindow];
    if (!win) return;
    self.installed = YES;

    UIButton *btn = [UIButton buttonWithType:UIButtonTypeCustom];
    btn.frame = CGRectMake(win.bounds.size.width - 54, win.bounds.size.height - 150, 42, 42);
    btn.layer.cornerRadius = 21;
    btn.backgroundColor = [[UIColor systemRedColor] colorWithAlphaComponent:0.85];
    btn.layer.borderColor = [[UIColor whiteColor] colorWithAlphaComponent:0.4].CGColor;
    btn.layer.borderWidth = 1.0;
    [btn setTitle:@"VS" forState:UIControlStateNormal];
    [btn setTitleColor:[UIColor whiteColor] forState:UIControlStateNormal];
    btn.titleLabel.font = [UIFont boldSystemFontOfSize:13];
    btn.autoresizingMask = UIViewAutoresizingFlexibleLeftMargin | UIViewAutoresizingFlexibleTopMargin;

    [btn addTarget:self action:@selector(showMenu) forControlEvents:UIControlEventTouchUpInside];
    UIPanGestureRecognizer *pan = [[UIPanGestureRecognizer alloc] initWithTarget:self action:@selector(handleDrag:)];
    [btn addGestureRecognizer:pan];

    [win addSubview:btn];
    self.floatingBtn = btn;

    UITapGestureRecognizer *tripleTap = [[UITapGestureRecognizer alloc] initWithTarget:self action:@selector(toggleButton)];
    tripleTap.numberOfTouchesRequired = 3;
    tripleTap.cancelsTouchesInView = NO;
    [win addGestureRecognizer:tripleTap];
}

- (void)handleDrag:(UIPanGestureRecognizer *)pan {
    UIView *superview = self.floatingBtn.superview;
    if (!superview) return;
    CGPoint delta = [pan translationInView:superview];
    CGPoint center = self.floatingBtn.center;
    center.x = MIN(MAX(26, center.x + delta.x), superview.bounds.size.width - 26);
    center.y = MIN(MAX(60, center.y + delta.y), superview.bounds.size.height - 60);
    self.floatingBtn.center = center;
    [pan setTranslation:CGPointZero inView:superview];
}

- (void)toggleButton {
    self.floatingBtn.hidden = !self.floatingBtn.hidden;
}

- (void)findWebViewsInView:(UIView *)view out:(NSMutableArray<WKWebView *> *)out {
    if ([view isKindOfClass:[WKWebView class]]) {
        [out addObject:(WKWebView *)view];
    }
    for (UIView *sub in view.subviews) {
        [self findWebViewsInView:sub out:out];
    }
}

- (void)findTextViewsInView:(UIView *)view out:(NSMutableArray<UITextView *> *)out {
    if ([view isKindOfClass:[UITextView class]] && !view.hidden) {
        [out addObject:(UITextView *)view];
    }
    for (UIView *sub in view.subviews) {
        [self findTextViewsInView:sub out:out];
    }
}

- (void)flushCacheAndRefreshUI:(void (^)(void))done {
    [[NSURLCache sharedURLCache] removeAllCachedResponses];
    NSSet *cacheTypes = [NSSet setWithArray:@[WKWebsiteDataTypeMemoryCache, WKWebsiteDataTypeDiskCache]];
    [[WKWebsiteDataStore defaultDataStore] removeDataOfTypes:cacheTypes
                                               modifiedSince:[NSDate distantPast]
                                           completionHandler:^{
        dispatch_async(dispatch_get_main_queue(), ^{
            [[NSNotificationCenter defaultCenter] postNotificationName:UIApplicationDidReceiveMemoryWarningNotification
                                                                object:[UIApplication sharedApplication]];
            if (done) done();
        });
    }];
}

- (void)extractVisibleTextWithCompletion:(void (^)(NSString * _Nullable text))completion {
    UIWindow *win = [self activeKeyWindow];
    if (!win) { completion(nil); return; }

    NSMutableArray<WKWebView *> *webViews = [NSMutableArray array];
    [self findWebViewsInView:win out:webViews];
    for (WKWebView *wv in webViews.reverseObjectEnumerator) {
        if (!wv.hidden && wv.alpha > 0.01 && wv.bounds.size.height > 100) {
            [wv evaluateJavaScript:@"document.body ? document.body.innerText : ''" completionHandler:^(id result, NSError *error) {
                if ([result isKindOfClass:[NSString class]] && ((NSString *)result).length > 30) {
                    completion((NSString *)result);
                } else {
                    completion([self fallbackTextViewTextInWindow:win]);
                }
            }];
            return;
        }
    }
    completion([self fallbackTextViewTextInWindow:win]);
}

- (NSString *)fallbackTextViewTextInWindow:(UIWindow *)win {
    NSMutableArray<UITextView *> *tvs = [NSMutableArray array];
    [self findTextViewsInView:win out:tvs];
    NSString *best = @"";
    for (UITextView *tv in tvs) {
        if (tv.text.length > best.length) best = tv.text;
    }
    return best.length > 0 ? best : nil;
}

- (void)startTTSWithText:(NSString *)rawText {
    NSString *cleaned = [rawText stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (cleaned.length == 0) {
        [self showToast:@"Không tìm thấy nội dung chữ trên màn hình."];
        return;
    }

    if (!self.synthesizer) {
        self.synthesizer = [[AVSpeechSynthesizer alloc] init];
        self.synthesizer.delegate = self;
    }
    [self.synthesizer stopSpeakingAtBoundary:AVSpeechBoundaryImmediate];

    NSError *audioErr = nil;
    [[AVAudioSession sharedInstance] setCategory:AVAudioSessionCategoryPlayback
                                            mode:AVAudioSessionModeSpokenAudio
                                         options:AVAudioSessionCategoryOptionDuckOthers
                                           error:&audioErr];
    [[AVAudioSession sharedInstance] setActive:YES error:nil];

    [self.chunks removeAllObjects];
    NSArray<NSString *> *paragraphs = [cleaned componentsSeparatedByCharactersInSet:[NSCharacterSet newlineCharacterSet]];
    NSMutableString *buffer = [NSMutableString string];
    for (NSString *p in paragraphs) {
        NSString *line = [p stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceCharacterSet]];
        if (line.length == 0) continue;
        if (buffer.length + line.length > 700 && buffer.length > 0) {
            [self.chunks addObject:[buffer copy]];
            [buffer setString:@""];
        }
        [buffer appendFormat:@"%@\n", line];
    }
    if (buffer.length > 0) [self.chunks addObject:[buffer copy]];

    self.currentChunk = 0;
    [self speakNextChunk];
}

- (void)speakNextChunk {
    if (self.currentChunk >= self.chunks.count) return;
    AVSpeechUtterance *utt = [AVSpeechUtterance speechUtteranceWithString:self.chunks[self.currentChunk]];
    AVSpeechSynthesisVoice *viVoice = [AVSpeechSynthesisVoice voiceWithLanguage:@"vi-VN"];
    if (viVoice) utt.voice = viVoice;
    utt.rate = self.speechRate;
    [self.synthesizer speakUtterance:utt];
}

- (void)speechSynthesizer:(AVSpeechSynthesizer *)synthesizer didFinishSpeechUtterance:(AVSpeechUtterance *)utterance {
    self.currentChunk++;
    if (self.currentChunk < self.chunks.count) {
        [self speakNextChunk];
    }
}

- (void)showToast:(NSString *)msg {
    UIWindow *win = [self activeKeyWindow];
    UIViewController *top = [self topViewControllerFrom:win.rootViewController];
    if (!top) return;
    UIAlertController *ac = [UIAlertController alertControllerWithTitle:@"VietSource Tools" message:msg preferredStyle:UIAlertControllerStyleAlert];
    [ac addAction:[UIAlertAction actionWithTitle:@"OK" style:UIAlertActionStyleDefault handler:nil]];
    [top presentViewController:ac animated:YES completion:nil];
}

- (void)showMenu {
    UIWindow *win = [self activeKeyWindow];
    UIViewController *top = [self topViewControllerFrom:win.rootViewController];
    if (!top) return;

    UIAlertController *sheet = [UIAlertController alertControllerWithTitle:@"VietSource Tools"
                                                                   message:@"Đã tự động chặn cache GitHub Pages (kéo Refresh là nhận update ngay)"
                                                            preferredStyle:UIAlertControllerStyleActionSheet];

    if (self.synthesizer.isSpeaking) {
        NSString *pauseTitle = self.synthesizer.isPaused ? @"▶ Tiếp tục đọc (TTS)" : @"⏸ Tạm dừng đọc (TTS)";
        [sheet addAction:[UIAlertAction actionWithTitle:pauseTitle style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
            if (self.synthesizer.isPaused) [self.synthesizer continueSpeaking];
            else [self.synthesizer pauseSpeakingAtBoundary:AVSpeechBoundaryWord];
        }]];
        [sheet addAction:[UIAlertAction actionWithTitle:@"⏹ Dừng đọc (TTS)" style:UIAlertActionStyleDestructive handler:^(UIAlertAction *a) {
            [self.synthesizer stopSpeakingAtBoundary:AVSpeechBoundaryImmediate];
            [self.chunks removeAllObjects];
        }]];
    } else {
        [sheet addAction:[UIAlertAction actionWithTitle:@"🔊 Đọc truyện chữ (TTS vi-VN)" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
            [self extractVisibleTextWithCompletion:^(NSString *text) {
                dispatch_async(dispatch_get_main_queue(), ^{
                    [self startTTSWithText:text];
                });
            }];
        }]];
    }

    [sheet addAction:[UIAlertAction actionWithTitle:@"⚡ Tốc độ TTS (1.0x / 1.3x / 1.6x)" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
        if (self.speechRate < 0.52f) self.speechRate = 0.56f;
        else if (self.speechRate < 0.60f) self.speechRate = 0.62f;
        else self.speechRate = AVSpeechUtteranceDefaultSpeechRate;
        [self showToast:[NSString stringWithFormat:@"Đã đổi tốc độ TTS (rate = %.2f)", self.speechRate]];
    }]];

    [sheet addAction:[UIAlertAction actionWithTitle:@"🔄 Flush Cache & Làm Mới App (Không cần tắt)" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
        [self flushCacheAndRefreshUI:^{
            [self showToast:@"Đã xóa sạch cache & làm mới bộ nhớ (giữ Cloudflare cookies). Kéo Refresh ở External Sources để Update All ngay!"];
        }];
    }]];

    [sheet addAction:[UIAlertAction actionWithTitle:@"Ẩn nút nổi (Chạm 3 ngón để mở lại)" style:UIAlertActionStyleCancel handler:^(UIAlertAction *a) {
        self.floatingBtn.hidden = YES;
    }]];

    if (sheet.popoverPresentationController && self.floatingBtn) {
        sheet.popoverPresentationController.sourceView = self.floatingBtn;
        sheet.popoverPresentationController.sourceRect = self.floatingBtn.bounds;
    }
    [top presentViewController:sheet animated:YES completion:nil];
}

@end

__attribute__((constructor))
static void VietSourceToolsEntry(void) {
    VSInstallURLSessionCacheBypass();
    [[NSNotificationCenter defaultCenter] addObserverForName:UIApplicationDidBecomeActiveNotification
                                                      object:nil
                                                       queue:[NSOperationQueue mainQueue]
                                                  usingBlock:^(NSNotification *note) {
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.8 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
            [[VSToolsManager shared] installIfNeeded];
        });
    }];
}
