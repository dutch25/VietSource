#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <AVFoundation/AVFoundation.h>

@interface VSOverlayWindow : UIWindow
@property (nonatomic, weak) UIView *interactiveView;
@end

@implementation VSOverlayWindow
- (UIView *)hitTest:(CGPoint)point withEvent:(UIEvent *)event {
    UIView *hit = [super hitTest:point withEvent:event];
    if (self.rootViewController.presentedViewController != nil) {
        return hit;
    }
    if (self.interactiveView && !self.interactiveView.hidden && [hit isDescendantOfView:self.interactiveView]) {
        return hit;
    }
    return nil;
}
@end

@interface VSToolsManager : NSObject <AVSpeechSynthesizerDelegate>
@property (nonatomic, strong) VSOverlayWindow *overlayWindow;
@property (nonatomic, strong) UIButton *floatingBtn;
@property (nonatomic, strong) AVSpeechSynthesizer *synthesizer;
@property (nonatomic, assign) float speechRate;
@property (nonatomic, strong) NSMutableArray<NSString *> *chunks;
@property (nonatomic, assign) NSUInteger currentChunk;
@property (nonatomic, assign) BOOL installed;
+ (instancetype)shared;
- (void)installIfNeeded;
- (void)bringToFrontIfNeeded;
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

- (UIWindowScene *)activeWindowScene {
    for (UIScene *scene in [UIApplication sharedApplication].connectedScenes) {
        if (scene.activationState == UISceneActivationStateForegroundActive &&
            [scene isKindOfClass:[UIWindowScene class]]) {
            return (UIWindowScene *)scene;
        }
    }
    for (UIScene *scene in [UIApplication sharedApplication].connectedScenes) {
        if ([scene isKindOfClass:[UIWindowScene class]]) {
            return (UIWindowScene *)scene;
        }
    }
    return nil;
}

- (UIWindow *)appContentWindow {
    UIWindowScene *ws = [self activeWindowScene];
    if (!ws) return nil;
    for (UIWindow *w in ws.windows) {
        if (w != self.overlayWindow && !w.hidden && w.isKeyWindow) return w;
    }
    for (UIWindow *w in ws.windows) {
        if (w != self.overlayWindow && !w.hidden) return w;
    }
    return nil;
}

- (void)installIfNeeded {
    if (self.installed) {
        [self bringToFrontIfNeeded];
        return;
    }
    UIWindowScene *ws = [self activeWindowScene];
    if (!ws) return;
    self.installed = YES;

    VSOverlayWindow *ov = [[VSOverlayWindow alloc] initWithWindowScene:ws];
    ov.frame = ws.coordinateSpace.bounds;
    ov.windowLevel = UIWindowLevelAlert + 100;
    ov.backgroundColor = [UIColor clearColor];
    ov.opaque = NO;

    UIViewController *rootVC = [[UIViewController alloc] init];
    rootVC.view.backgroundColor = [UIColor clearColor];
    ov.rootViewController = rootVC;
    ov.hidden = NO;

    UIButton *btn = [UIButton buttonWithType:UIButtonTypeCustom];
    btn.frame = CGRectMake(ov.bounds.size.width - 54, ov.bounds.size.height - 150, 42, 42);
    btn.layer.cornerRadius = 21;
    btn.backgroundColor = [[UIColor systemRedColor] colorWithAlphaComponent:0.88];
    btn.layer.borderColor = [[UIColor whiteColor] colorWithAlphaComponent:0.45].CGColor;
    btn.layer.borderWidth = 1.0;
    [btn setTitle:@"VS" forState:UIControlStateNormal];
    [btn setTitleColor:[UIColor whiteColor] forState:UIControlStateNormal];
    btn.titleLabel.font = [UIFont boldSystemFontOfSize:13];
    btn.autoresizingMask = UIViewAutoresizingFlexibleLeftMargin | UIViewAutoresizingFlexibleTopMargin;

    [btn addTarget:self action:@selector(showMenu) forControlEvents:UIControlEventTouchUpInside];
    UIPanGestureRecognizer *pan = [[UIPanGestureRecognizer alloc] initWithTarget:self action:@selector(handleDrag:)];
    [btn addGestureRecognizer:pan];

    [rootVC.view addSubview:btn];
    ov.interactiveView = btn;

    self.overlayWindow = ov;
    self.floatingBtn = btn;
    [self attachToggleGestureToAppWindows];
}

- (void)attachToggleGestureToAppWindows {
    UIWindowScene *ws = [self activeWindowScene];
    if (!ws) return;
    for (UIWindow *w in ws.windows) {
        if (w == self.overlayWindow) continue;
        BOOL already = NO;
        for (UIGestureRecognizer *gr in w.gestureRecognizers) {
            if ([gr.name isEqualToString:@"VSToggle3Tap"]) { already = YES; break; }
        }
        if (!already) {
            UITapGestureRecognizer *tripleTap = [[UITapGestureRecognizer alloc] initWithTarget:self action:@selector(toggleButton)];
            tripleTap.numberOfTouchesRequired = 3;
            tripleTap.cancelsTouchesInView = NO;
            tripleTap.name = @"VSToggle3Tap";
            [w addGestureRecognizer:tripleTap];
        }
    }
}

- (void)bringToFrontIfNeeded {
    if (!self.overlayWindow) return;
    UIWindowScene *ws = [self activeWindowScene];
    if (ws && self.overlayWindow.windowScene != ws) {
        self.overlayWindow.windowScene = ws;
    }
    self.overlayWindow.windowLevel = UIWindowLevelAlert + 100;
    self.overlayWindow.hidden = NO;
    [self attachToggleGestureToAppWindows];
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
    [self bringToFrontIfNeeded];
}

- (void)collectTextFromView:(UIView *)view
                   webViews:(NSMutableArray<WKWebView *> *)webViews
                     chunks:(NSMutableArray<NSString *> *)chunks
                       seen:(NSMutableSet<NSString *> *)seen
                      stats:(NSMutableDictionary<NSString *, NSNumber *> *)stats {
    if (view.hidden || view.alpha < 0.01) return;

    if ([view isKindOfClass:[WKWebView class]]) {
        [webViews addObject:(WKWebView *)view];
        stats[@"wv"] = @([stats[@"wv"] integerValue] + 1);
    } else if ([view isKindOfClass:[UITextView class]]) {
        stats[@"tv"] = @([stats[@"tv"] integerValue] + 1);
        UITextView *tv = (UITextView *)view;
        NSString *t = (tv.text.length > 0 ? tv.text : tv.attributedText.string);
        [self appendCandidateText:t toChunks:chunks seen:seen];
    } else if ([view isKindOfClass:[UILabel class]]) {
        stats[@"lbl"] = @([stats[@"lbl"] integerValue] + 1);
        UILabel *lbl = (UILabel *)view;
        NSString *t = (lbl.text.length > 0 ? lbl.text : lbl.attributedText.string);
        [self appendCandidateText:t toChunks:chunks seen:seen];
    } else {
        NSString *acc = view.accessibilityLabel;
        if (acc.length > 0) {
            stats[@"acc"] = @([stats[@"acc"] integerValue] + 1);
            [self appendCandidateText:acc toChunks:chunks seen:seen];
        }
        NSArray *elems = view.accessibilityElements;
        if ([elems isKindOfClass:[NSArray class]]) {
            for (id el in elems) {
                if ([el respondsToSelector:@selector(accessibilityLabel)]) {
                    NSString *elAcc = [el accessibilityLabel];
                    if (elAcc.length > 0) {
                        stats[@"acc"] = @([stats[@"acc"] integerValue] + 1);
                        [self appendCandidateText:elAcc toChunks:chunks seen:seen];
                    }
                }
            }
        }
    }

    for (UIView *sub in view.subviews) {
        [self collectTextFromView:sub webViews:webViews chunks:chunks seen:seen stats:stats];
    }
}

- (void)appendCandidateText:(NSString *)raw toChunks:(NSMutableArray<NSString *> *)chunks seen:(NSMutableSet<NSString *> *)seen {
    if (![raw isKindOfClass:[NSString class]]) return;
    NSString *t = [raw stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (t.length < 4) return;
    if ([t isEqualToString:@"VS"] || [t hasSuffix:@"%"]) return;
    if ([seen containsObject:t]) return;
    [seen addObject:t];
    [chunks addObject:t];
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

- (void)extractVisibleTextWithCompletion:(void (^)(NSString * _Nullable text, NSString *debugInfo))completion {
    UIWindowScene *ws = [self activeWindowScene];
    if (!ws) { completion(nil, @"No active windowScene"); return; }

    NSMutableArray<WKWebView *> *webViews = [NSMutableArray array];
    NSMutableArray<NSString *> *nativeChunks = [NSMutableArray array];
    NSMutableSet<NSString *> *seen = [NSMutableSet set];
    NSMutableDictionary<NSString *, NSNumber *> *stats = [NSMutableDictionary dictionary];

    for (UIWindow *w in ws.windows) {
        if (w == self.overlayWindow || w.hidden) continue;
        [self collectTextFromView:w webViews:webViews chunks:nativeChunks seen:seen stats:stats];
    }

    NSString *nativeJoined = [nativeChunks componentsJoinedByString:@"\n"];
    NSString *dbg = [NSString stringWithFormat:@"WV=%@ TV=%@ LBL=%@ ACC=%@ len=%lu",
                     stats[@"wv"] ?: @0, stats[@"tv"] ?: @0, stats[@"lbl"] ?: @0, stats[@"acc"] ?: @0,
                     (unsigned long)nativeJoined.length];

    if (webViews.count > 0) {
        __block NSUInteger remaining = webViews.count;
        __block NSString *bestWebText = @"";
        for (WKWebView *wv in webViews.reverseObjectEnumerator) {
            [wv evaluateJavaScript:@"(document.body ? (document.body.innerText || document.body.textContent) : '') || (document.documentElement ? document.documentElement.textContent : '')"
                 completionHandler:^(id result, NSError *error) {
                if ([result isKindOfClass:[NSString class]]) {
                    NSString *s = [(NSString *)result stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
                    if (s.length > bestWebText.length) bestWebText = s;
                }
                remaining--;
                if (remaining == 0) {
                    NSString *finalText = bestWebText.length > 20 ? bestWebText : (nativeJoined.length > 10 ? nativeJoined : nil);
                    completion(finalText, [NSString stringWithFormat:@"%@ webLen=%lu", dbg, (unsigned long)bestWebText.length]);
                }
            }];
        }
        return;
    }

    completion(nativeJoined.length > 10 ? nativeJoined : nil, dbg);
}

- (void)startTTSWithText:(NSString *)rawText debugInfo:(NSString *)debugInfo {
    NSString *cleaned = [rawText stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (cleaned.length == 0) {
        [self showToast:[NSString stringWithFormat:@"Không tìm thấy nội dung chữ trên màn hình.\n(%@)", debugInfo ?: @""]];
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
    UIViewController *presenter = self.overlayWindow.rootViewController;
    if (!presenter) return;
    UIAlertController *ac = [UIAlertController alertControllerWithTitle:@"VietSource Tools" message:msg preferredStyle:UIAlertControllerStyleAlert];
    [ac addAction:[UIAlertAction actionWithTitle:@"OK" style:UIAlertActionStyleDefault handler:nil]];
    [presenter presentViewController:ac animated:YES completion:nil];
}

- (void)showMenu {
    UIViewController *presenter = self.overlayWindow.rootViewController;
    if (!presenter) return;

    UIAlertController *sheet = [UIAlertController alertControllerWithTitle:@"VietSource Tools"
                                                                   message:@"TTS đọc truyện chữ & Tiện ích nhanh"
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
            [self extractVisibleTextWithCompletion:^(NSString *text, NSString *debugInfo) {
                dispatch_async(dispatch_get_main_queue(), ^{
                    [self startTTSWithText:text debugInfo:debugInfo];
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
    [presenter presentViewController:sheet animated:YES completion:nil];
}

@end

__attribute__((constructor))
static void VietSourceToolsEntry(void) {
    [[NSNotificationCenter defaultCenter] addObserverForName:UIApplicationDidBecomeActiveNotification
                                                      object:nil
                                                       queue:[NSOperationQueue mainQueue]
                                                  usingBlock:^(NSNotification *note) {
        [[NSURLCache sharedURLCache] removeAllCachedResponses];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.8 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
            [[VSToolsManager shared] installIfNeeded];
        });
    }];
    [[NSNotificationCenter defaultCenter] addObserverForName:UIWindowDidBecomeVisibleNotification
                                                      object:nil
                                                       queue:[NSOperationQueue mainQueue]
                                                  usingBlock:^(NSNotification *note) {
        [[VSToolsManager shared] bringToFrontIfNeeded];
    }];
}
