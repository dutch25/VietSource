#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <AVFoundation/AVFoundation.h>
#import <MediaPlayer/MediaPlayer.h>
#import <Network/Network.h>
#include "sherpa-onnx/c-api/c-api.h"
#import "SherpaTarHelper.h"
#import "EdgeTTSGEC.h"

@interface VSOverlayWindow : UIWindow
@property (nonatomic, weak) UIView *floatingBtn;
@property (nonatomic, weak) UIView *miniPlayer;
@end

@implementation VSOverlayWindow
- (UIView *)hitTest:(CGPoint)point withEvent:(UIEvent *)event {
    UIView *hit = [super hitTest:point withEvent:event];
    if (self.rootViewController.presentedViewController != nil) {
        return hit;
    }
    if (self.miniPlayer && !self.miniPlayer.hidden && [hit isDescendantOfView:self.miniPlayer]) {
        return hit;
    }
    if (self.floatingBtn && !self.floatingBtn.hidden && [hit isDescendantOfView:self.floatingBtn]) {
        return hit;
    }
    return nil;
}
@end

@interface VSToolsManager : NSObject <AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate>
@property (nonatomic, strong) VSOverlayWindow *overlayWindow;
@property (nonatomic, strong) UIButton *floatingBtn;

// Mini Player UI
@property (nonatomic, strong) UIView *miniPlayer;
@property (nonatomic, strong) UIView *readerHighlightView;
@property (nonatomic, strong) UIView *statusDot;
@property (nonatomic, strong) UILabel *statusLabel;
@property (nonatomic, strong) UILabel *snippetLabel;
@property (nonatomic, strong) UIButton *playPauseBtn;
@property (nonatomic, strong) UIButton *speedBtn;
@property (nonatomic, strong) UIButton *voiceBtn;
@property (nonatomic, strong) UIButton *autoBtn;
@property (nonatomic, strong) UIButton *sleepBtn;
@property (nonatomic, strong) UIButton *expandBtn;
@property (nonatomic, strong) UIView *expandedPanel;
@property (nonatomic, strong) UIButton *scrollBtn;
@property (nonatomic, strong) UIButton *rainBtn;
@property (nonatomic, strong) UIButton *netBtn;
@property (nonatomic, strong) UILabel *pitchLabel;
@property (nonatomic, strong) UISlider *pitchSlider;
@property (nonatomic, strong) UILabel *extraLabel;
@property (nonatomic, strong) UISlider *extraSlider;
@property (nonatomic, strong) UISlider *volumeSlider;
@property (nonatomic, assign) BOOL isExpanded;

// TTS Engines & Voices
@property (nonatomic, strong) AVSpeechSynthesizer *synthesizer;
@property (nonatomic, strong) AVAudioPlayer *audioPlayer;
@property (nonatomic, strong) AVAudioPlayer *keepAlivePlayer;
@property (nonatomic, assign) BOOL rainEnabled;
@property (nonatomic, assign) float rainVolume;
@property (nonatomic, assign) BOOL autoScrollEnabled;
@property (nonatomic, assign) float scrollSpeed; // px/sec
@property (nonatomic, strong) CADisplayLink *scrollLink;
@property (nonatomic, weak) UIScrollView *cachedScrollView;
@property (nonatomic, assign) CFTimeInterval lastScrollTs;
@property (nonatomic, assign) BOOL isInBackground;
@property (nonatomic, assign) BOOL remoteConfigured;
@property (nonatomic, assign) const SherpaOnnxOfflineTts *sherpaTts;
@property (nonatomic, strong) dispatch_queue_t sherpaQueue;
@property (nonatomic, assign) BOOL sherpaDownloading;
@property (nonatomic, strong) NSURLSession *ttsSession;
@property (nonatomic, strong) NSMutableSet<NSURLSessionTask *> *activeTasks;
@property (nonatomic, strong) NSMutableDictionary<NSNumber *, NSData *> *audioCache;
@property (nonatomic, strong) NSMutableArray<NSString *> *chunks;
@property (nonatomic, assign) NSInteger currentChunk;
@property (nonatomic, copy) NSString *selectedVoiceId;
@property (nonatomic, copy) NSString *selectedVoiceTitle;
@property (nonatomic, assign) BOOL autoTurnPage;
@property (nonatomic, copy) NSString *lastPageSignature;
@property (nonatomic, strong) NSMutableSet<NSString *> *visitedPageSignatures;
@property (nonatomic, strong) NSArray<NSString *> *lastSpokenTail;
@property (nonatomic, assign) BOOL isPlaying;
@property (nonatomic, assign) BOOL isPaused;
@property (nonatomic, assign) float speedMultiplier; // 1.0, 1.25, 1.5
@property (nonatomic, assign) float pitchMultiplier; // 0.80 .. 1.20
@property (nonatomic, assign) float ttsVolume;       // 0.0 .. 1.0
@property (nonatomic, assign) NSInteger netMode;     // 0=WiFiOnly(4G->Offline), 1=AlwaysOnline, 2=OfflineOnly
@property (nonatomic, assign) BOOL isOnCellular;
@property (nonatomic, assign) NSInteger sleepMinutes; // 0=Off, 15, 30, 45, 60, -1=EndOfPage
@property (nonatomic, strong) NSDate *sleepEndDate;
@property (nonatomic, strong) NSTimer *sleepCheckTimer;
@property (nonatomic, assign) NSUInteger sessionToken;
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
        float savedSpd = [[NSUserDefaults standardUserDefaults] floatForKey:@"VSToolsSpeed"];
        inst.speedMultiplier = (savedSpd >= 1.0f && savedSpd <= 3.0f) ? savedSpd : 1.5f;
        inst.pitchMultiplier = 1.0f;
        inst.ttsVolume = 1.0f;
        inst.rainVolume = 0.22f;
        inst.scrollSpeed = 36.0f;
        inst.selectedVoiceId = [[NSUserDefaults standardUserDefaults] stringForKey:@"VSToolsVoiceId"] ?: @"edge_hoaimy";
        inst.selectedVoiceTitle = [[NSUserDefaults standardUserDefaults] stringForKey:@"VSToolsVoiceTitle"] ?: @"Hoài My (Edge)";
        inst.netMode = [[NSUserDefaults standardUserDefaults] integerForKey:@"VSToolsNetMode"]; // default 0: WiFi Online / 4G Offline
        inst.autoTurnPage = YES;
        inst.chunks = [NSMutableArray array];
        inst.audioCache = [NSMutableDictionary dictionary];
        inst.activeTasks = [NSMutableSet set];
        inst.visitedPageSignatures = [NSMutableSet set];
        inst.sherpaQueue = dispatch_queue_create("com.vietsource.sherpa", DISPATCH_QUEUE_SERIAL);

        [[NSNotificationCenter defaultCenter] addObserverForName:UIApplicationDidEnterBackgroundNotification object:nil queue:[NSOperationQueue mainQueue] usingBlock:^(NSNotification *n) {
            inst.isInBackground = YES;
            [inst.statusDot.layer removeAnimationForKey:@"pulse"];
            inst.scrollLink.paused = YES;
        }];
        [[NSNotificationCenter defaultCenter] addObserverForName:UIApplicationWillEnterForegroundNotification object:nil queue:[NSOperationQueue mainQueue] usingBlock:^(NSNotification *n) {
            inst.isInBackground = NO;
            if (inst.autoScrollEnabled && inst.scrollLink) {
                inst.lastScrollTs = 0;
                inst.scrollLink.paused = NO;
            }
        }];
        [[NSNotificationCenter defaultCenter] addObserverForName:AVAudioSessionInterruptionNotification object:nil queue:[NSOperationQueue mainQueue] usingBlock:^(NSNotification *n) {
            NSInteger type = [n.userInfo[AVAudioSessionInterruptionTypeKey] integerValue];
            if (type == AVAudioSessionInterruptionTypeBegan) {
                if (inst.isPlaying && !inst.isPaused) {
                    if (inst.audioPlayer.isPlaying) [inst.audioPlayer pause];
                    if (inst.synthesizer.isSpeaking) [inst.synthesizer pauseSpeakingAtBoundary:AVSpeechBoundaryWord];
                }
            } else if (type == AVAudioSessionInterruptionTypeEnded) {
                NSUInteger opts = [n.userInfo[AVAudioSessionInterruptionOptionKey] unsignedIntegerValue];
                if (inst.isPlaying && !inst.isPaused && (opts & AVAudioSessionInterruptionOptionShouldResume)) {
                    [[AVAudioSession sharedInstance] setActive:YES error:nil];
                    if (inst.audioPlayer) [inst.audioPlayer play];
                    else if (inst.synthesizer.isPaused) [inst.synthesizer continueSpeaking];
                }
            }
        }];

        NSURLSessionConfiguration *cfg = [NSURLSessionConfiguration ephemeralSessionConfiguration];
        cfg.URLCache = nil;
        cfg.requestCachePolicy = NSURLRequestReloadIgnoringLocalCacheData;
        cfg.timeoutIntervalForRequest = 10.0;
        cfg.HTTPMaximumConnectionsPerHost = 2;
        inst.ttsSession = [NSURLSession sessionWithConfiguration:cfg];

        [inst startNetworkMonitor];
    });
    return inst;
}

- (void)startNetworkMonitor {
    nw_path_monitor_t monitor = nw_path_monitor_create();
    nw_path_monitor_set_queue(monitor, dispatch_get_main_queue());
    __weak typeof(self) weakSelf = self;
    nw_path_monitor_set_update_handler(monitor, ^(nw_path_t path) {
        BOOL hasWifi = nw_path_uses_interface_type(path, nw_interface_type_wifi) ||
                       nw_path_uses_interface_type(path, nw_interface_type_wired);
        BOOL hasCell = nw_path_uses_interface_type(path, nw_interface_type_cellular);
        weakSelf.isOnCellular = (hasCell && !hasWifi);
    });
    nw_path_monitor_start(monitor);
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
    UIPanGestureRecognizer *pan = [[UIPanGestureRecognizer alloc] initWithTarget:self action:@selector(handleDragBtn:)];
    [btn addGestureRecognizer:pan];

    [rootVC.view addSubview:btn];
    ov.floatingBtn = btn;

    [self buildMiniPlayerInView:rootVC.view bounds:ov.bounds];
    ov.miniPlayer = self.miniPlayer;

    UIView *hl = [[UIView alloc] initWithFrame:CGRectZero];
    hl.backgroundColor = [[UIColor systemRedColor] colorWithAlphaComponent:0.20];
    hl.layer.cornerRadius = 6.0;
    hl.layer.borderColor = [[UIColor systemRedColor] colorWithAlphaComponent:0.40].CGColor;
    hl.layer.borderWidth = 1.0;
    hl.userInteractionEnabled = NO;
    hl.hidden = YES;
    [rootVC.view insertSubview:hl belowSubview:self.miniPlayer];
    self.readerHighlightView = hl;

    self.overlayWindow = ov;
    self.floatingBtn = btn;
    [self attachToggleGestureToAppWindows];
}

- (void)buildMiniPlayerInView:(UIView *)container bounds:(CGRect)bounds {
    CGFloat w = MIN(342.0, bounds.size.width - 18.0);
    CGFloat h = 132.0;
    CGFloat x = (bounds.size.width - w) / 2.0;
    CGFloat y = bounds.size.height - h - 42.0;

    UIView *card = [[UIView alloc] initWithFrame:CGRectMake(x, y, w, h)];
    card.backgroundColor = [[UIColor colorWithRed:0.09 green:0.10 blue:0.13 alpha:1.0] colorWithAlphaComponent:0.94];
    card.layer.cornerRadius = 16.0;
    card.layer.borderWidth = 1.0;
    card.layer.borderColor = [[UIColor whiteColor] colorWithAlphaComponent:0.14].CGColor;
    card.layer.shadowColor = [UIColor blackColor].CGColor;
    card.layer.shadowOpacity = 0.45;
    card.layer.shadowRadius = 12.0;
    card.layer.shadowOffset = CGSizeMake(0, 4);
    card.autoresizingMask = UIViewAutoresizingFlexibleLeftMargin | UIViewAutoresizingFlexibleRightMargin | UIViewAutoresizingFlexibleTopMargin;
    card.hidden = YES;

    UIPanGestureRecognizer *drag = [[UIPanGestureRecognizer alloc] initWithTarget:self action:@selector(handleDragPlayer:)];
    [card addGestureRecognizer:drag];

    // Top status bar
    UIView *dot = [[UIView alloc] initWithFrame:CGRectMake(14, 14, 8, 8)];
    dot.layer.cornerRadius = 4;
    dot.backgroundColor = [UIColor systemGreenColor];
    [card addSubview:dot];
    self.statusDot = dot;

    UILabel *st = [[UILabel alloc] initWithFrame:CGRectMake(28, 9, w - 96, 18)];
    st.font = [UIFont systemFontOfSize:11 weight:UIFontWeightSemibold];
    st.textColor = [UIColor colorWithWhite:0.78 alpha:1.0];
    st.text = @"TTS Sẵn Sàng";
    [card addSubview:st];
    self.statusLabel = st;

    UIButton *expBtn = [UIButton buttonWithType:UIButtonTypeSystem];
    expBtn.frame = CGRectMake(w - 64, 6, 26, 24);
    [expBtn setTitle:@"⤢" forState:UIControlStateNormal];
    [expBtn setTitleColor:[UIColor colorWithWhite:0.82 alpha:1.0] forState:UIControlStateNormal];
    expBtn.titleLabel.font = [UIFont systemFontOfSize:14 weight:UIFontWeightBold];
    [expBtn addTarget:self action:@selector(toggleExpandPlayerTapped) forControlEvents:UIControlEventTouchUpInside];
    [card addSubview:expBtn];
    self.expandBtn = expBtn;

    UIButton *closeBtn = [UIButton buttonWithType:UIButtonTypeSystem];
    closeBtn.frame = CGRectMake(w - 34, 6, 26, 24);
    [closeBtn setTitle:@"✕" forState:UIControlStateNormal];
    [closeBtn setTitleColor:[UIColor colorWithWhite:0.7 alpha:1.0] forState:UIControlStateNormal];
    closeBtn.titleLabel.font = [UIFont systemFontOfSize:14 weight:UIFontWeightBold];
    [closeBtn addTarget:self action:@selector(stopAndHidePlayer) forControlEvents:UIControlEventTouchUpInside];
    [card addSubview:closeBtn];

    // Current reading text indicator
    UILabel *snip = [[UILabel alloc] initWithFrame:CGRectMake(14, 29, w - 28, 34)];
    snip.font = [UIFont systemFontOfSize:12 weight:UIFontWeightRegular];
    snip.textColor = [UIColor whiteColor];
    snip.numberOfLines = 2;
    snip.lineBreakMode = NSLineBreakByTruncatingTail;
    snip.text = @"Đang chuẩn bị nội dung...";
    [card addSubview:snip];
    self.snippetLabel = snip;

    // Controls row
    CGFloat ctrlY = 67.0;
    UIButton *prevBtn = [self makePillButton:@"⏮" frame:CGRectMake(10, ctrlY, 28, 28) action:@selector(prevChunkTapped)];
    UIButton *playBtn = [self makePillButton:@"⏸" frame:CGRectMake(41, ctrlY, 32, 28) action:@selector(togglePlayPauseTapped)];
    UIButton *nextBtn = [self makePillButton:@"⏭" frame:CGRectMake(76, ctrlY, 28, 28) action:@selector(nextChunkTapped)];
    UIButton *spdBtn  = [self makePillButton:[NSString stringWithFormat:@"%.2gx", self.speedMultiplier] frame:CGRectMake(107, ctrlY, 40, 28) action:@selector(cycleSpeedTapped)];
    UIButton *autoB   = [self makePillButton:@"Auto" frame:CGRectMake(150, ctrlY, 40, 28) action:@selector(toggleAutoNextTapped)];
    UIButton *slpBtn  = [self makePillButton:@"⏱" frame:CGRectMake(193, ctrlY, 46, 28) action:@selector(cycleSleepTimerTapped)];
    UIButton *vBtn    = [self makePillButton:@"Giọng ▾" frame:CGRectMake(242, ctrlY, w - 252, 28) action:@selector(showVoiceDropdownTapped)];

    [card addSubview:prevBtn];
    [card addSubview:playBtn];
    [card addSubview:nextBtn];
    [card addSubview:spdBtn];
    [card addSubview:autoB];
    [card addSubview:slpBtn];
    [card addSubview:vBtn];

    self.playPauseBtn = playBtn;
    self.speedBtn = spdBtn;
    self.autoBtn = autoB;
    self.sleepBtn = slpBtn;
    self.voiceBtn = vBtn;

    // Volume bar row
    UILabel *volIcon = [[UILabel alloc] initWithFrame:CGRectMake(14, 100, 22, 22)];
    volIcon.text = @"🔊";
    volIcon.font = [UIFont systemFontOfSize:13];
    [card addSubview:volIcon];

    UISlider *slider = [[UISlider alloc] initWithFrame:CGRectMake(40, 99, w - 54, 24)];
    slider.minimumValue = 0.0f;
    slider.maximumValue = 1.0f;
    slider.value = self.ttsVolume;
    slider.minimumTrackTintColor = [UIColor systemRedColor];
    slider.maximumTrackTintColor = [UIColor colorWithWhite:0.35 alpha:1.0];
    [slider addTarget:self action:@selector(volumeChanged:) forControlEvents:UIControlEventValueChanged];
    [card addSubview:slider];
    self.volumeSlider = slider;

    // Expandable panel (hidden in compact mode)
    UIView *exp = [[UIView alloc] initWithFrame:CGRectMake(0, 132, w, 108)];
    exp.hidden = YES;
    exp.alpha = 0.0;

    UIView *sep = [[UIView alloc] initWithFrame:CGRectMake(12, 0, w - 24, 0.5)];
    sep.backgroundColor = [UIColor colorWithWhite:1.0 alpha:0.14];
    [exp addSubview:sep];

    CGFloat bw = (w - 35.0) / 4.0;
    UIButton *sBtn = [self makePillButton:@"📜 Cuộn" frame:CGRectMake(10, 8, bw, 30) action:@selector(toggleAutoScrollTapped)];
    UIButton *rBtn = [self makePillButton:@"🌧 Mưa" frame:CGRectMake(15 + bw, 8, bw, 30) action:@selector(toggleRainTapped)];
    NSString *netTitle = (self.netMode == 0) ? @"📡 Wi-Fi" : (self.netMode == 1) ? @"📡 4G+WiFi" : @"📡 Offline";
    UIButton *nBtn = [self makePillButton:netTitle frame:CGRectMake(20 + bw * 2, 8, bw, 30) action:@selector(cycleNetModeTapped)];
    UIButton *rldBtn = [self makePillButton:@"🔄 Reload" frame:CGRectMake(25 + bw * 3, 8, bw, 30) action:@selector(quickReloadTapped)];
    [exp addSubview:sBtn];
    [exp addSubview:rBtn];
    [exp addSubview:nBtn];
    [exp addSubview:rldBtn];
    self.scrollBtn = sBtn;
    self.rainBtn = rBtn;
    self.netBtn = nBtn;

    UILabel *pLbl = [[UILabel alloc] initWithFrame:CGRectMake(12, 46, 98, 20)];
    pLbl.font = [UIFont systemFontOfSize:11 weight:UIFontWeightMedium];
    pLbl.textColor = [UIColor colorWithWhite:0.84 alpha:1.0];
    pLbl.text = @"🎵 Cao độ: 1.00x";
    [exp addSubview:pLbl];
    self.pitchLabel = pLbl;

    UISlider *pSl = [[UISlider alloc] initWithFrame:CGRectMake(114, 44, w - 128, 24)];
    pSl.minimumValue = 0.80f;
    pSl.maximumValue = 1.20f;
    pSl.value = self.pitchMultiplier;
    pSl.minimumTrackTintColor = [UIColor systemTealColor];
    pSl.maximumTrackTintColor = [UIColor colorWithWhite:0.35 alpha:1.0];
    [pSl addTarget:self action:@selector(pitchChanged:) forControlEvents:UIControlEventValueChanged];
    [exp addSubview:pSl];
    self.pitchSlider = pSl;

    UILabel *exLbl = [[UILabel alloc] initWithFrame:CGRectMake(12, 78, 98, 20)];
    exLbl.font = [UIFont systemFontOfSize:11 weight:UIFontWeightMedium];
    exLbl.textColor = [UIColor colorWithWhite:0.84 alpha:1.0];
    exLbl.text = @"📜 Cuộn: 36px/s";
    [exp addSubview:exLbl];
    self.extraLabel = exLbl;

    UISlider *exSl = [[UISlider alloc] initWithFrame:CGRectMake(114, 76, w - 128, 24)];
    exSl.minimumValue = 10.0f;
    exSl.maximumValue = 120.0f;
    exSl.value = self.scrollSpeed;
    exSl.minimumTrackTintColor = [UIColor systemOrangeColor];
    exSl.maximumTrackTintColor = [UIColor colorWithWhite:0.35 alpha:1.0];
    [exSl addTarget:self action:@selector(extraSliderChanged:) forControlEvents:UIControlEventValueChanged];
    [exp addSubview:exSl];
    self.extraSlider = exSl;

    [card addSubview:exp];
    self.expandedPanel = exp;

    [container addSubview:card];
    self.miniPlayer = card;
}

- (UIButton *)makePillButton:(NSString *)title frame:(CGRect)frame action:(SEL)sel {
    UIButton *b = [UIButton buttonWithType:UIButtonTypeSystem];
    b.frame = frame;
    b.backgroundColor = [UIColor colorWithWhite:1.0 alpha:0.10];
    b.layer.cornerRadius = 8.0;
    [b setTitle:title forState:UIControlStateNormal];
    [b setTitleColor:[UIColor whiteColor] forState:UIControlStateNormal];
    b.titleLabel.font = [UIFont systemFontOfSize:12 weight:UIFontWeightSemibold];
    [b addTarget:self action:sel forControlEvents:UIControlEventTouchUpInside];
    return b;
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

            UILongPressGestureRecognizer *lp = [[UILongPressGestureRecognizer alloc] initWithTarget:self action:@selector(handleLongPressRead:)];
            lp.minimumPressDuration = 0.42;
            lp.cancelsTouchesInView = NO;
            lp.name = @"VSLongPressRead";
            [w addGestureRecognizer:lp];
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

- (void)handleDragBtn:(UIPanGestureRecognizer *)pan {
    UIView *superview = self.floatingBtn.superview;
    if (!superview) return;
    CGPoint delta = [pan translationInView:superview];
    CGPoint center = self.floatingBtn.center;
    center.x = MIN(MAX(26, center.x + delta.x), superview.bounds.size.width - 26);
    center.y = MIN(MAX(60, center.y + delta.y), superview.bounds.size.height - 60);
    self.floatingBtn.center = center;
    [pan setTranslation:CGPointZero inView:superview];
}

- (void)handleDragPlayer:(UIPanGestureRecognizer *)pan {
    UIView *superview = self.miniPlayer.superview;
    if (!superview) return;
    CGPoint delta = [pan translationInView:superview];
    CGPoint center = self.miniPlayer.center;
    CGFloat hw = self.miniPlayer.bounds.size.width * 0.5;
    CGFloat hh = self.miniPlayer.bounds.size.height * 0.5;
    center.x = MIN(MAX(hw + 6, center.x + delta.x), superview.bounds.size.width - hw - 6);
    center.y = MIN(MAX(hh + 44, center.y + delta.y), superview.bounds.size.height - hh - 20);
    self.miniPlayer.center = center;
    [pan setTranslation:CGPointZero inView:superview];
}

- (void)toggleButton {
    self.floatingBtn.hidden = !self.floatingBtn.hidden;
    [self bringToFrontIfNeeded];
}

#pragma mark - View Text Extraction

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

- (UIViewController *)topViewControllerFrom:(UIViewController *)root {
    if (!root) return nil;
    while (root.presentedViewController) {
        root = root.presentedViewController;
    }
    if ([root isKindOfClass:[UINavigationController class]]) {
        UIViewController *top = ((UINavigationController *)root).topViewController;
        return top ? [self topViewControllerFrom:top] : root;
    }
    if ([root isKindOfClass:[UITabBarController class]]) {
        UIViewController *sel = ((UITabBarController *)root).selectedViewController;
        return sel ? [self topViewControllerFrom:sel] : root;
    }
    return root;
}

- (void)collectTextFromView:(UIView *)view
                   inWindow:(UIWindow *)win
                   webViews:(NSMutableArray<WKWebView *> *)webViews
                     chunks:(NSMutableArray<NSString *> *)chunks
                       seen:(NSMutableSet<NSString *> *)seen
                      stats:(NSMutableDictionary<NSString *, NSNumber *> *)stats {
    if (view.hidden || view.alpha < 0.01) return;
    if ([view isKindOfClass:[UITabBar class]] ||
        [view isKindOfClass:[UINavigationBar class]] ||
        [view isKindOfClass:[UIVisualEffectView class]]) return;

    CGRect screenRect = [view convertRect:view.bounds toView:win];
    if (!CGRectIsEmpty(screenRect) && !CGRectIntersectsRect(screenRect, win.bounds)) return;

    if ([view isKindOfClass:[WKWebView class]]) {
        [webViews addObject:(WKWebView *)view];
        stats[@"wv"] = @([stats[@"wv"] integerValue] + 1);
    } else if ([view isKindOfClass:[UITextView class]]) {
        stats[@"tv"] = @([stats[@"tv"] integerValue] + 1);
        UITextView *tv = (UITextView *)view;
        NSString *t = (tv.text.length > 0 ? tv.text : tv.attributedText.string);
        [self appendCandidateText:t minLen:12 toChunks:chunks seen:seen];
    } else if ([view isKindOfClass:[UILabel class]]) {
        stats[@"lbl"] = @([stats[@"lbl"] integerValue] + 1);
        UILabel *lbl = (UILabel *)view;
        NSString *t = (lbl.text.length > 0 ? lbl.text : lbl.attributedText.string);
        [self appendCandidateText:t minLen:18 toChunks:chunks seen:seen];
    } else {
        NSString *acc = view.accessibilityLabel;
        if (acc.length > 0) {
            stats[@"acc"] = @([stats[@"acc"] integerValue] + 1);
            [self appendCandidateText:acc minLen:18 toChunks:chunks seen:seen];
        }
        NSArray *elems = view.accessibilityElements;
        if ([elems isKindOfClass:[NSArray class]]) {
            for (id el in elems) {
                if ([el respondsToSelector:@selector(accessibilityLabel)]) {
                    NSString *elAcc = [el accessibilityLabel];
                    if (elAcc.length > 0) {
                        stats[@"acc"] = @([stats[@"acc"] integerValue] + 1);
                        [self appendCandidateText:elAcc minLen:18 toChunks:chunks seen:seen];
                    }
                }
            }
        }
    }

    for (UIView *sub in view.subviews) {
        [self collectTextFromView:sub inWindow:win webViews:webViews chunks:chunks seen:seen stats:stats];
    }
}

- (void)appendCandidateText:(NSString *)raw minLen:(NSUInteger)minLen toChunks:(NSMutableArray<NSString *> *)chunks seen:(NSMutableSet<NSString *> *)seen {
    if (![raw isKindOfClass:[NSString class]]) return;
    NSString *t = [raw stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (t.length < minLen) return;
    if ([t isEqualToString:@"VS"] || [t hasSuffix:@"%"]) return;
    if ([t hasPrefix:@"Vol. TBA"] || [t hasPrefix:@"Vol. "]) return;
    if ([seen containsObject:t]) return;
    [seen addObject:t];
    [chunks addObject:t];
}

- (void)extractVisibleTextWithCompletion:(void (^)(NSString * _Nullable text, NSString *debugInfo))completion {
    UIWindow *appWin = [self appContentWindow];
    if (!appWin) { completion(nil, @"No active appWindow"); return; }

    UIViewController *topVC = [self topViewControllerFrom:appWin.rootViewController];
    UIView *scanRoot = topVC.view ?: appWin;

    NSMutableArray<WKWebView *> *webViews = [NSMutableArray array];
    NSMutableArray<NSString *> *nativeChunks = [NSMutableArray array];
    NSMutableSet<NSString *> *seen = [NSMutableSet set];
    NSMutableDictionary<NSString *, NSNumber *> *stats = [NSMutableDictionary dictionary];

    [self collectTextFromView:scanRoot inWindow:appWin webViews:webViews chunks:nativeChunks seen:seen stats:stats];

    NSString *nativeJoined = [nativeChunks componentsJoinedByString:@"\n"];
    NSString *vcName = NSStringFromClass([topVC class]) ?: @"nil";
    NSString *dbg = [NSString stringWithFormat:@"VC=%@ WV=%@ TV=%@ LBL=%@ ACC=%@ len=%lu",
                     vcName, stats[@"wv"] ?: @0, stats[@"tv"] ?: @0, stats[@"lbl"] ?: @0, stats[@"acc"] ?: @0,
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
                    NSString *finalText = bestWebText.length > 20 ? bestWebText : (nativeJoined.length > 60 ? nativeJoined : nil);
                    completion(finalText, [NSString stringWithFormat:@"%@ webLen=%lu", dbg, (unsigned long)bestWebText.length]);
                }
            }];
        }
        return;
    }

    completion(nativeJoined.length > 60 ? nativeJoined : nil, dbg);
}

#pragma mark - Chunking & Dual TTS Playback

- (NSString *)cleanTextForTTS:(NSString *)rawLine {
    NSMutableString *s = [[rawLine stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]] mutableCopy];
    if (s.length == 0) return @"";
    // Filter decorative dividers and navigation junk
    NSCharacterSet *punct = [NSCharacterSet characterSetWithCharactersInString:@"*-=~_•·[]() \t"];
    if ([s stringByTrimmingCharactersInSet:punct].length == 0) return @"";
    for (NSString *junk in @[@"[Chương trước]", @"[Chương sau]", @"Chương trước", @"Chương sau", @"Đọc tiếp"]) {
        if ([s caseInsensitiveCompare:junk] == NSOrderedSame) return @"";
    }
    // Pronunciation dictionary for smoother Vietnamese TTS
    NSDictionary<NSString *, NSString *> *dict = @{
        @"Lv.": @"Cấp ",
        @"LV.": @"Cấp ",
        @"HP": @"máu",
        @"MP": @"nội lực",
        @"EXP": @"kinh nghiệm",
        @" vs ": @" đấu với ",
        @"…": @", ",
        @"...": @", "
    };
    for (NSString *k in dict) {
        [s replaceOccurrencesOfString:k withString:dict[k] options:0 range:NSMakeRange(0, s.length)];
    }
    return [s stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceCharacterSet]];
}

- (void)buildChunksFromText:(NSString *)cleaned {
    [self.chunks removeAllObjects];
    [self.audioCache removeAllObjects];
    [self.visitedPageSignatures removeAllObjects];

    NSUInteger maxLen = ([self.selectedVoiceId hasPrefix:@"google_"]) ? 170 : 520;
    NSArray<NSString *> *lines = [cleaned componentsSeparatedByCharactersInSet:[NSCharacterSet newlineCharacterSet]];
    for (NSString *rawLine in lines) {
        NSString *line = [self cleanTextForTTS:rawLine];
        if (line.length == 0) continue;

        if (line.length <= maxLen) {
            [self.chunks addObject:line];
            continue;
        }

        // Split long paragraphs at word boundaries <= maxLen
        NSArray<NSString *> *words = [line componentsSeparatedByCharactersInSet:[NSCharacterSet whitespaceCharacterSet]];
        NSMutableString *buf = [NSMutableString string];
        for (NSString *w in words) {
            if (w.length == 0) continue;
            if (buf.length + w.length + 1 > maxLen && buf.length > 0) {
                [self.chunks addObject:[buf copy]];
                [buf setString:@""];
            }
            if (buf.length > 0) [buf appendString:@" "];
            [buf appendString:w];
        }
        if (buf.length > 0) [self.chunks addObject:[buf copy]];
    }
}

- (void)showTapRippleAtPoint:(CGPoint)ptInOverlay {
    UIView *host = self.overlayWindow.rootViewController.view;
    if (!host) return;
    UIView *ring = [[UIView alloc] initWithFrame:CGRectMake(ptInOverlay.x - 14, ptInOverlay.y - 14, 28, 28)];
    ring.layer.cornerRadius = 14;
    ring.backgroundColor = [[UIColor systemRedColor] colorWithAlphaComponent:0.35];
    ring.layer.borderColor = [UIColor whiteColor].CGColor;
    ring.layer.borderWidth = 1.5;
    ring.userInteractionEnabled = NO;
    [host addSubview:ring];

    [UIView animateWithDuration:0.38 delay:0 options:UIViewAnimationOptionCurveEaseOut animations:^{
        ring.transform = CGAffineTransformMakeScale(2.4, 2.4);
        ring.alpha = 0.0;
    } completion:^(BOOL finished) {
        [ring removeFromSuperview];
    }];
}

- (NSString *)tappedNativeTextAtPoint:(CGPoint)pt inView:(UIView *)root window:(UIWindow *)win {
    UIView *hit = [root hitTest:[root convertPoint:pt fromView:win] withEvent:nil];
    for (UIView *v = hit; v && v != root.superview; v = v.superview) {
        if ([v isKindOfClass:[UILabel class]]) {
            NSString *t = [((UILabel *)v).text ?: ((UILabel *)v).attributedText.string stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
            if (t.length >= 12) return t;
        } else if ([v isKindOfClass:[UITextView class]]) {
            NSString *t = [((UITextView *)v).text ?: ((UITextView *)v).attributedText.string stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
            if (t.length >= 12) return t;
        } else if (v.accessibilityLabel.length >= 12) {
            return [v.accessibilityLabel stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
        }
    }
    return nil;
}

- (void)handleLongPressRead:(UILongPressGestureRecognizer *)lp {
    if (lp.state != UIGestureRecognizerStateBegan) return;
    UIWindow *appWin = [self appContentWindow];
    if (!appWin) return;
    CGPoint ptInWin = [lp locationInView:appWin];
    CGPoint ptInOv = [self.overlayWindow convertPoint:ptInWin fromWindow:appWin];
    [self showTapRippleAtPoint:ptInOv];

    UIViewController *topVC = [self topViewControllerFrom:appWin.rootViewController];
    UIView *scanRoot = topVC.view ?: appWin;
    UIView *hit = [scanRoot hitTest:[scanRoot convertPoint:ptInWin fromView:appWin] withEvent:nil];

    // Check if user long-pressed inside a WKWebView
    WKWebView *hitWV = nil;
    for (UIView *v = hit; v; v = v.superview) {
        if ([v isKindOfClass:[WKWebView class]]) { hitWV = (WKWebView *)v; break; }
    }

    if (hitWV) {
        CGPoint ptInWV = [hitWV convertPoint:ptInWin fromView:appWin];
        NSString *js = [NSString stringWithFormat:
                        @"(function(){var r=document.caretRangeFromPoint?document.caretRangeFromPoint(%f,%f):null;"
                        "var n=r?r.startContainer:document.elementFromPoint(%f,%f);"
                        "while(n&&n.nodeType!==1)n=n.parentElement;"
                        "return n?(n.innerText||n.textContent||''):'';})()",
                        ptInWV.x, ptInWV.y, ptInWV.x, ptInWV.y];
        [hitWV evaluateJavaScript:js completionHandler:^(id res, NSError *err) {
            NSString *target = [res isKindOfClass:[NSString class]] ? [(NSString *)res stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]] : nil;
            [self extractVisibleTextWithCompletion:^(NSString *text, NSString *debugInfo) {
                dispatch_async(dispatch_get_main_queue(), ^{
                    [self startTTSWithText:text jumpToSnippet:target debugInfo:debugInfo];
                });
            }];
        }];
        return;
    }

    NSString *nativeSnippet = [self tappedNativeTextAtPoint:ptInWin inView:scanRoot window:appWin];
    [self extractVisibleTextWithCompletion:^(NSString *text, NSString *debugInfo) {
        dispatch_async(dispatch_get_main_queue(), ^{
            [self startTTSWithText:text jumpToSnippet:nativeSnippet debugInfo:debugInfo];
        });
    }];
}

- (void)startTTSWithText:(NSString *)rawText debugInfo:(NSString *)debugInfo {
    [self startTTSWithText:rawText jumpToSnippet:nil debugInfo:debugInfo];
}

- (void)startTTSWithText:(NSString *)rawText jumpToSnippet:(NSString * _Nullable)snippet debugInfo:(NSString *)debugInfo {
    NSString *cleaned = [rawText stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (cleaned.length == 0) {
        [self showToast:[NSString stringWithFormat:@"Hãy mở trang đọc truyện chữ trước khi bật TTS.\n(%@)", debugInfo ?: @""]];
        return;
    }

    [self stopInternalOnly];
    [self buildChunksFromText:cleaned];
    if (self.chunks.count == 0) return;

    NSInteger startIdx = 0;
    if (snippet.length >= 10) {
        NSString *needle = [snippet substringToIndex:MIN((NSUInteger)24, snippet.length)];
        for (NSInteger i = 0; i < (NSInteger)self.chunks.count; i++) {
            if ([self.chunks[i] containsString:needle] || [snippet containsString:self.chunks[i]]) {
                startIdx = i;
                break;
            }
        }
    } else if (self.lastSpokenTail.count > 0) {
        NSInteger matchedEnd = -1;
        for (NSInteger t = (NSInteger)self.lastSpokenTail.count - 1; t >= 0 && matchedEnd < 0; t--) {
            NSString *spoken = self.lastSpokenTail[t];
            if (spoken.length < 16) continue;
            NSString *tailNeedle = [spoken substringFromIndex:(spoken.length > 28 ? spoken.length - 28 : 0)];
            for (NSInteger i = 0; i < (NSInteger)self.chunks.count; i++) {
                if ([self.chunks[i] isEqualToString:spoken] || [self.chunks[i] containsString:tailNeedle]) {
                    matchedEnd = i;
                    break;
                }
            }
        }
        self.lastSpokenTail = nil;
        if (matchedEnd >= 0) {
            if (matchedEnd + 1 >= (NSInteger)self.chunks.count) {
                [self updateMiniPlayerUIWithState:@"Đã đọc hết" dotColor:[UIColor systemGrayColor]];
                return;
            }
            startIdx = matchedEnd + 1;
        }
    }
    self.lastSpokenTail = nil;

    NSError *audioErr = nil;
    [[AVAudioSession sharedInstance] setCategory:AVAudioSessionCategoryPlayback
                                            mode:AVAudioSessionModeSpokenAudio
                                         options:0
                                           error:&audioErr];
    [[AVAudioSession sharedInstance] setActive:YES error:nil];
    [[UIApplication sharedApplication] beginReceivingRemoteControlEvents];
    [self ensureKeepAlivePlayer];

    [self setupRemoteCommandsOnce];
    self.sessionToken++;
    self.lastPageSignature = [cleaned substringToIndex:MIN((NSUInteger)80, cleaned.length)];
    [self.visitedPageSignatures addObject:self.lastPageSignature];
    self.currentChunk = startIdx;
    self.isPlaying = YES;
    self.isPaused = NO;
    [self showMiniPlayerAnimated];
    [self bringToFrontIfNeeded];
    [self playCurrentChunk];
}

- (void)showMiniPlayerAnimated {
    if (!self.miniPlayer.hidden && self.miniPlayer.alpha > 0.9) return;
    self.miniPlayer.hidden = NO;
    self.miniPlayer.alpha = 0.0;
    self.miniPlayer.transform = CGAffineTransformMakeScale(0.94, 0.94);
    [UIView animateWithDuration:0.32 delay:0 usingSpringWithDamping:0.80 initialSpringVelocity:0.5 options:UIViewAnimationOptionAllowUserInteraction animations:^{
        self.miniPlayer.alpha = 1.0;
        self.miniPlayer.transform = CGAffineTransformIdentity;
    } completion:nil];
}

- (void)updateMiniPlayerUIWithState:(NSString *)stateText dotColor:(UIColor *)dotColor {
    dispatch_async(dispatch_get_main_queue(), ^{
        NSInteger idx = MIN(self.currentChunk + 1, (NSInteger)self.chunks.count);
        self.statusLabel.text = [NSString stringWithFormat:@"%@ (%ld/%lu) · %@", stateText, (long)idx, (unsigned long)self.chunks.count, self.selectedVoiceTitle ?: @"TTS"];
        self.statusDot.backgroundColor = dotColor;

        if (!self.isPaused && self.isPlaying && !self.isInBackground) {
            if (![self.statusDot.layer animationForKey:@"pulse"]) {
                CABasicAnimation *pulse = [CABasicAnimation animationWithKeyPath:@"transform.scale"];
                pulse.duration = 0.8;
                pulse.fromValue = @(0.9);
                pulse.toValue = @(1.35);
                pulse.autoreverses = YES;
                pulse.repeatCount = HUGE_VALF;
                [self.statusDot.layer addAnimation:pulse forKey:@"pulse"];
            }
        } else {
            [self.statusDot.layer removeAnimationForKey:@"pulse"];
        }

        if (self.currentChunk >= 0 && self.currentChunk < (NSInteger)self.chunks.count) {
            NSString *nextText = self.chunks[self.currentChunk];
            if (![self.snippetLabel.text isEqualToString:nextText]) {
                [UIView transitionWithView:self.snippetLabel duration:0.20 options:UIViewAnimationOptionTransitionCrossDissolve animations:^{
                    self.snippetLabel.text = nextText;
                } completion:nil];
            }
            if (self.isPlaying && !self.isPaused) {
                [self highlightChunkInReader:nextText];
            }
        }
        [self updateNowPlayingInfo];
        [self.playPauseBtn setTitle:(self.isPaused ? @"▶" : @"⏸") forState:UIControlStateNormal];
        [self.speedBtn setTitle:[NSString stringWithFormat:@"%.2gx", self.speedMultiplier] forState:UIControlStateNormal];
        self.autoBtn.backgroundColor = self.autoTurnPage
            ? [[UIColor systemGreenColor] colorWithAlphaComponent:0.35]
            : [UIColor colorWithWhite:1.0 alpha:0.10];
        [self updateSleepButtonTitle];
        [self.voiceBtn setTitle:@"Giọng ▾" forState:UIControlStateNormal];
    });
}

- (BOOL)isEdgeVoiceSelected {
    return [self.selectedVoiceId hasPrefix:@"edge_"];
}

- (BOOL)isOnlineVoiceSelected {
    if (self.netMode == 2) return NO; // Offline-only mode
    if (self.netMode == 0 && self.isOnCellular) return NO; // WiFi-only mode: auto fallback to iOS Offline on 4G
    return [self.selectedVoiceId hasPrefix:@"google_"] || [self isEdgeVoiceSelected];
}

- (NSString *)xmlEscaped:(NSString *)s {
    NSMutableString *m = [s mutableCopy];
    [m replaceOccurrencesOfString:@"&" withString:@"&amp;" options:0 range:NSMakeRange(0, m.length)];
    [m replaceOccurrencesOfString:@"<" withString:@"&lt;" options:0 range:NSMakeRange(0, m.length)];
    [m replaceOccurrencesOfString:@">" withString:@"&gt;" options:0 range:NSMakeRange(0, m.length)];
    return m;
}

- (void)receiveEdgeWS:(NSURLSessionWebSocketTask *)ws
               buffer:(NSMutableData *)mp3Data
                index:(NSInteger)idx
                token:(NSUInteger)token
           completion:(void (^)(NSData * _Nullable mp3))completion {
    [ws receiveMessageWithCompletionHandler:^(NSURLSessionWebSocketMessage *message, NSError *error) {
        if (token != self.sessionToken) {
            [ws cancelWithCloseCode:NSURLSessionWebSocketCloseCodeNormalClosure reason:nil];
            dispatch_async(dispatch_get_main_queue(), ^{ [self.activeTasks removeObject:ws]; });
            return;
        }
        if (error) {
            [ws cancelWithCloseCode:NSURLSessionWebSocketCloseCodeNormalClosure reason:nil];
            dispatch_async(dispatch_get_main_queue(), ^{
                [self.activeTasks removeObject:ws];
                if (completion) completion(mp3Data.length > 500 ? mp3Data : nil);
            });
            return;
        }
        if (message.type == NSURLSessionWebSocketMessageTypeData && message.data.length > 2) {
            const uint8_t *bytes = (const uint8_t *)message.data.bytes;
            uint16_t hLen = ((uint16_t)bytes[0] << 8) | bytes[1];
            NSUInteger payloadOffset = 2 + (NSUInteger)hLen;
            if (message.data.length > payloadOffset) {
                [mp3Data appendBytes:(bytes + payloadOffset) length:(message.data.length - payloadOffset)];
            }
        } else if (message.type == NSURLSessionWebSocketMessageTypeString &&
                   [message.string containsString:@"Path:turn.end"]) {
            [ws cancelWithCloseCode:NSURLSessionWebSocketCloseCodeNormalClosure reason:nil];
            dispatch_async(dispatch_get_main_queue(), ^{
                [self.activeTasks removeObject:ws];
                if (mp3Data.length > 500) {
                    self.audioCache[@(idx)] = [mp3Data copy];
                    if (completion) completion(self.audioCache[@(idx)]);
                } else {
                    if (completion) completion(nil);
                }
            });
            return;
        }
        [self receiveEdgeWS:ws buffer:mp3Data index:idx token:token completion:completion];
    }];
}

- (void)fetchEdgeTTSForIndex:(NSInteger)idx token:(NSUInteger)token completion:(void (^)(NSData * _Nullable mp3))completion {
    if (idx < 0 || idx >= (NSInteger)self.chunks.count) {
        if (completion) completion(nil);
        return;
    }
    NSData *cached = self.audioCache[@(idx)];
    if (cached) {
        if (completion) completion(cached);
        return;
    }

    char gecBuf[82];
    vs_edge_gec_v2([[NSDate date] timeIntervalSince1970], gecBuf);
    NSString *gec = [NSString stringWithUTF8String:gecBuf];
    NSString *cid = [[[NSUUID UUID] UUIDString] stringByReplacingOccurrencesOfString:@"-" withString:@""];
    NSString *urlStr = [NSString stringWithFormat:
                        @"wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1"
                        "?TrustedClientToken=6A5AA1D4EAFF4E9FB37E23D68491D6F4"
                        "&Sec-MS-GEC=%@&Sec-MS-GEC-Version=2-143.0.3650.75&ConnectionId=%@",
                        gec, cid];
    NSURL *url = [NSURL URLWithString:urlStr];
    if (!url) { if (completion) completion(nil); return; }

    NSMutableURLRequest *req = [NSMutableURLRequest requestWithURL:url];
    req.timeoutInterval = 10.0;
    [req setValue:@"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0" forHTTPHeaderField:@"User-Agent"];
    [req setValue:@"chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold" forHTTPHeaderField:@"Origin"];

    NSURLSessionWebSocketTask *ws = [self.ttsSession webSocketTaskWithRequest:req];
    [self.activeTasks addObject:ws];
    [ws resume];

    NSString *cfg = @"Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n"
                     "{\"context\":{\"synthesis\":{\"audio\":{\"metadataoptions\":{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"false\"},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}";
    NSString *reqId = [[[NSUUID UUID] UUIDString] stringByReplacingOccurrencesOfString:@"-" withString:@""];
    NSString *voiceName = ([self.selectedVoiceId hasPrefix:@"edge_namminh"]) ? @"vi-VN-NamMinhNeural" : @"vi-VN-HoaiMyNeural";
    NSInteger basePitch = 0;
    NSInteger baseRate = 0;
    if ([self.selectedVoiceId isEqualToString:@"edge_hoaimy_night"]) { basePitch = -6; baseRate = -8; }
    else if ([self.selectedVoiceId isEqualToString:@"edge_hoaimy_fast"]) { basePitch = 4; baseRate = 12; }
    else if ([self.selectedVoiceId isEqualToString:@"edge_namminh_deep"]) { basePitch = -10; baseRate = -6; }

    NSInteger userPitchPct = (NSInteger)llroundf((self.pitchMultiplier - 1.0f) * 100.0f);
    NSInteger totalPitch = basePitch + userPitchPct;
    NSString *pitchStr = [NSString stringWithFormat:@"%+ld%%", (long)totalPitch];
    NSString *rateStr = [NSString stringWithFormat:@"%+ld%%", (long)baseRate];
    NSString *ssml = [NSString stringWithFormat:
                      @"X-RequestId:%@\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n"
                      "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='vi-VN'>"
                      "<voice name='%@'><prosody pitch='%@' rate='%@'>%@</prosody></voice></speak>",
                      reqId, voiceName, pitchStr, rateStr, [self xmlEscaped:self.chunks[idx]]];

    [ws sendMessage:[[NSURLSessionWebSocketMessage alloc] initWithString:cfg] completionHandler:^(NSError *err1) {
        if (err1) {
            [ws cancelWithCloseCode:NSURLSessionWebSocketCloseCodeNormalClosure reason:nil];
            dispatch_async(dispatch_get_main_queue(), ^{
                [self.activeTasks removeObject:ws];
                if (completion) completion(nil);
            });
            return;
        }
        [ws sendMessage:[[NSURLSessionWebSocketMessage alloc] initWithString:ssml] completionHandler:^(NSError *err2) {
            if (err2) {
                [ws cancelWithCloseCode:NSURLSessionWebSocketCloseCodeNormalClosure reason:nil];
                dispatch_async(dispatch_get_main_queue(), ^{
                    [self.activeTasks removeObject:ws];
                    if (completion) completion(nil);
                });
                return;
            }
            [self receiveEdgeWS:ws buffer:[NSMutableData data] index:idx token:token completion:completion];
        }];
    }];
}

- (void)fetchGoogleTTSForIndex:(NSInteger)idx token:(NSUInteger)token completion:(void (^)(NSData * _Nullable mp3))completion {
    if (idx < 0 || idx >= (NSInteger)self.chunks.count) {
        if (completion) completion(nil);
        return;
    }
    NSData *cached = self.audioCache[@(idx)];
    if (cached) {
        if (completion) completion(cached);
        return;
    }
    NSString *text = self.chunks[idx];
    NSString *encoded = [text stringByAddingPercentEncodingWithAllowedCharacters:[NSCharacterSet URLQueryAllowedCharacterSet]];
    NSString *spdParam = [self.selectedVoiceId isEqualToString:@"google_slow"] ? @"&ttsspeed=0.88" : @"";
    NSString *urlStr = [NSString stringWithFormat:@"https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob%@&q=%@", spdParam, encoded];
    NSURL *url = [NSURL URLWithString:urlStr];
    if (!url) { if (completion) completion(nil); return; }

    NSMutableURLRequest *req = [NSMutableURLRequest requestWithURL:url];
    req.timeoutInterval = 8.0;
    [req setValue:@"Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15" forHTTPHeaderField:@"User-Agent"];

    __block NSURLSessionDataTask *task = nil;
    task = [self.ttsSession dataTaskWithRequest:req completionHandler:^(NSData *data, NSURLResponse *resp, NSError *err) {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (task) [self.activeTasks removeObject:task];
            if (token != self.sessionToken) return;
            NSHTTPURLResponse *http = (NSHTTPURLResponse *)resp;
            if (!err && http.statusCode == 200 && data.length > 500) {
                self.audioCache[@(idx)] = data;
                if (completion) completion(data);
            } else {
                if (completion) completion(nil);
            }
        });
    }];
    [self.activeTasks addObject:task];
    [task resume];
}

- (void)findScrollViewsInView:(UIView *)view out:(NSMutableArray<UIScrollView *> *)out {
    if (view.hidden || view.alpha < 0.01) return;
    if ([view isKindOfClass:[UIScrollView class]]) {
        [out addObject:(UIScrollView *)view];
    }
    for (UIView *sub in view.subviews) {
        [self findScrollViewsInView:sub out:out];
    }
}

- (void)autoAdvancePageAndContinue {
    if (!self.autoTurnPage || !self.isPlaying || self.isPaused) {
        [self stopInternalOnly];
        [self updateMiniPlayerUIWithState:@"Đã đọc xong" dotColor:[UIColor systemGrayColor]];
        return;
    }

    UIWindow *appWin = [self appContentWindow];
    UIViewController *topVC = [self topViewControllerFrom:appWin.rootViewController];
    UIView *scanRoot = topVC.view ?: appWin;

    NSMutableArray<UIScrollView *> *scrolls = [NSMutableArray array];
    [self findScrollViewsInView:scanRoot out:scrolls];

    UIScrollView *bestScroll = nil;
    CGFloat bestArea = 0;
    for (UIScrollView *sv in scrolls) {
        CGFloat area = sv.bounds.size.width * sv.bounds.size.height;
        if (area > bestArea && (sv.contentSize.width > sv.bounds.size.width + 20 || sv.contentSize.height > sv.bounds.size.height + 20)) {
            bestArea = area;
            bestScroll = sv;
        }
    }

    BOOL didScroll = NO;
    if (bestScroll) {
        CGPoint off = bestScroll.contentOffset;
        if (bestScroll.contentSize.width > bestScroll.bounds.size.width + 20) {
            CGFloat nextX = off.x + bestScroll.bounds.size.width;
            if (nextX < bestScroll.contentSize.width - 10) {
                [bestScroll setContentOffset:CGPointMake(nextX, off.y) animated:YES];
                didScroll = YES;
            }
        } else if (bestScroll.contentSize.height > bestScroll.bounds.size.height + 20) {
            CGFloat maxY = MAX(0, bestScroll.contentSize.height - bestScroll.bounds.size.height);
            CGFloat nextY = MIN(off.y + bestScroll.bounds.size.height * 0.85, maxY);
            if (nextY > off.y + 10) {
                [bestScroll setContentOffset:CGPointMake(off.x, nextY) animated:YES];
                didScroll = YES;
            }
        }
    }

    if (!didScroll) {
        [self stopInternalOnly];
        [self updateMiniPlayerUIWithState:@"Hết trang" dotColor:[UIColor systemGrayColor]];
        return;
    }

    [self updateMiniPlayerUIWithState:@"Đang lật trang" dotColor:[UIColor systemTealColor]];
    NSArray<NSString *> *prevTail = self.lastSpokenTail;
    NSUInteger tok = self.sessionToken;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.75 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        if (tok != self.sessionToken || !self.isPlaying || self.isPaused) return;
        [self extractVisibleTextWithCompletion:^(NSString *text, NSString *debugInfo) {
            dispatch_async(dispatch_get_main_queue(), ^{
                if (tok != self.sessionToken || !self.isPlaying || self.isPaused) return;
                NSString *cleaned = [text stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
                if (cleaned.length > 60) {
                    NSString *newSig = [cleaned substringToIndex:MIN((NSUInteger)80, cleaned.length)];
                    if (![newSig isEqualToString:self.lastPageSignature] &&
                        ![self.visitedPageSignatures containsObject:newSig]) {
                        self.lastSpokenTail = prevTail;
                        [self startTTSWithText:cleaned jumpToSnippet:nil debugInfo:debugInfo];
                        return;
                    }
                }
                [self stopInternalOnly];
                [self updateMiniPlayerUIWithState:@"Đã đọc hết" dotColor:[UIColor systemGrayColor]];
            });
        }];
    });
}

- (NSString *)sherpaRootDir {
    NSString *docs = NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject;
    return [docs stringByAppendingPathComponent:@"VSTools_AI_Voice"];
}

- (NSString *)sherpaModelBaseDir {
    return [[self sherpaRootDir] stringByAppendingPathComponent:@"vits-piper-vi_VN-vais1000-medium"];
}

- (BOOL)isSherpaModelInstalled {
    NSFileManager *fm = [NSFileManager defaultManager];
    NSString *base = [self sherpaModelBaseDir];
    BOOL isDir = NO;
    return [fm fileExistsAtPath:[base stringByAppendingPathComponent:@"vi_VN-vais1000-medium.onnx"]] &&
           [fm fileExistsAtPath:[base stringByAppendingPathComponent:@"tokens.txt"]] &&
           [fm fileExistsAtPath:[base stringByAppendingPathComponent:@"espeak-ng-data"] isDirectory:&isDir] && isDir;
}

- (void)downloadSherpaModelTapped {
    if (self.sherpaDownloading) {
        [self showToast:@"Đang tải Model AI Offline, vui lòng chờ..."];
        return;
    }
    self.sherpaDownloading = YES;
    [self showMiniPlayerAnimated];
    [self updateMiniPlayerUIWithState:@"Tải AI ~60MB..." dotColor:[UIColor systemBlueColor]];

    NSURL *url = [NSURL URLWithString:@"https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-vi_VN-vais1000-medium.tar.bz2"];
    __weak typeof(self) weakSelf = self;
    NSURLSessionDownloadTask *dl = [self.ttsSession downloadTaskWithURL:url completionHandler:^(NSURL *location, NSURLResponse *resp, NSError *err) {
        if (err || !location) {
            dispatch_async(dispatch_get_main_queue(), ^{
                weakSelf.sherpaDownloading = NO;
                [weakSelf updateMiniPlayerUIWithState:@"Lỗi tải AI" dotColor:[UIColor systemRedColor]];
                [weakSelf showToast:[NSString stringWithFormat:@"Không tải được Model AI: %@", err.localizedDescription ?: @"Network error"]];
            });
            return;
        }
        NSString *tmpPath = [NSTemporaryDirectory() stringByAppendingPathComponent:@"vi_model.tar.bz2"];
        [[NSFileManager defaultManager] removeItemAtPath:tmpPath error:nil];
        [[NSFileManager defaultManager] moveItemAtURL:location toURL:[NSURL fileURLWithPath:tmpPath] error:nil];

        dispatch_async(dispatch_get_main_queue(), ^{
            [weakSelf updateMiniPlayerUIWithState:@"Đang giải nén AI..." dotColor:[UIColor systemTealColor]];
        });
        BOOL ok = vs_extract_tar_bz2(tmpPath, [weakSelf sherpaRootDir]);
        [[NSFileManager defaultManager] removeItemAtPath:tmpPath error:nil];

        dispatch_async(dispatch_get_main_queue(), ^{
            weakSelf.sherpaDownloading = NO;
            if (ok && [weakSelf isSherpaModelInstalled]) {
                [weakSelf showToast:@"Đã tải & cài đặt xong Model AI Tiếng Việt (Offline 100%)!"];
                [weakSelf selectVoiceId:@"sherpa_vi" title:@"AI Offline (VITS)"];
            } else {
                [weakSelf updateMiniPlayerUIWithState:@"Lỗi giải nén AI" dotColor:[UIColor systemRedColor]];
                [weakSelf showToast:@"Giải nén Model AI thất bại. Hãy thử lại qua Wi-Fi."];
            }
        });
    }];
    [dl resume];
}

- (void)fetchSherpaTTSForIndex:(NSInteger)idx token:(NSUInteger)token completion:(void (^)(NSData * _Nullable wav))completion {
    if (idx < 0 || idx >= (NSInteger)self.chunks.count || ![self isSherpaModelInstalled]) {
        if (completion) dispatch_async(dispatch_get_main_queue(), ^{ completion(nil); });
        return;
    }
    NSData *cached = self.audioCache[@(idx)];
    if (cached) {
        if (completion) dispatch_async(dispatch_get_main_queue(), ^{ completion(cached); });
        return;
    }
    NSString *text = [self.chunks[idx] copy];
    __weak typeof(self) weakSelf = self;
    dispatch_async(self.sherpaQueue, ^{
        if (!weakSelf || token != weakSelf.sessionToken) return;
        if (!weakSelf.sherpaTts) {
            NSString *base = [weakSelf sherpaModelBaseDir];
            NSString *onnx = [base stringByAppendingPathComponent:@"vi_VN-vais1000-medium.onnx"];
            NSString *tokens = [base stringByAppendingPathComponent:@"tokens.txt"];
            NSString *espeak = [base stringByAppendingPathComponent:@"espeak-ng-data"];
            SherpaOnnxOfflineTtsConfig cfg;
            memset(&cfg, 0, sizeof(cfg));
            cfg.model.vits.model = [onnx fileSystemRepresentation];
            cfg.model.vits.tokens = [tokens fileSystemRepresentation];
            cfg.model.vits.data_dir = [espeak fileSystemRepresentation];
            cfg.model.vits.noise_scale = 0.667f;
            cfg.model.vits.noise_scale_w = 0.8f;
            cfg.model.vits.length_scale = 1.0f;
            cfg.model.num_threads = 2;
            cfg.model.debug = 0;
            cfg.model.provider = "cpu";
            weakSelf.sherpaTts = SherpaOnnxCreateOfflineTts(&cfg);
        }
        if (!weakSelf.sherpaTts) {
            if (completion) dispatch_async(dispatch_get_main_queue(), ^{ completion(nil); });
            return;
        }
        const SherpaOnnxGeneratedAudio *audio = SherpaOnnxOfflineTtsGenerate(weakSelf.sherpaTts, [text UTF8String], 0, 1.0f);
        NSData *wav = audio ? vs_pcm_float_to_wav(audio->samples, audio->n, audio->sample_rate) : nil;
        if (audio) SherpaOnnxDestroyOfflineTtsGeneratedAudio(audio);
        dispatch_async(dispatch_get_main_queue(), ^{
            if (token != weakSelf.sessionToken) return;
            if (wav) weakSelf.audioCache[@(idx)] = wav;
            if (completion) completion(wav);
        });
    });
}

- (void)playCurrentChunk {
    if (self.currentChunk < 0 || self.currentChunk >= (NSInteger)self.chunks.count) {
        if (self.sleepMinutes == -1) {
            [self stopAndHidePlayer];
            return;
        }
        if (self.chunks.count > 0) {
            NSInteger start = MAX(0, (NSInteger)self.chunks.count - 4);
            self.lastSpokenTail = [self.chunks subarrayWithRange:NSMakeRange(start, self.chunks.count - start)];
        }
        [self autoAdvancePageAndContinue];
        return;
    }

    // Evict old cached audio to keep memory minimal
    for (NSNumber *k in [self.audioCache allKeys]) {
        if (k.integerValue < self.currentChunk - 1 || k.integerValue > self.currentChunk + 3) {
            [self.audioCache removeObjectForKey:k];
        }
    }

    NSUInteger tok = self.sessionToken;
    self.isPaused = NO;

    if ([self.selectedVoiceId isEqualToString:@"sherpa_vi"] ||
        (![self isOnlineVoiceSelected] && [self isSherpaModelInstalled] && ![self.selectedVoiceId hasPrefix:@"ios_"])) {
        if ([self isSherpaModelInstalled]) {
            [self updateMiniPlayerUIWithState:@"AI Offline" dotColor:[UIColor systemPurpleColor]];
            [self fetchSherpaTTSForIndex:self.currentChunk token:tok completion:^(NSData *wav) {
                if (tok != self.sessionToken || self.isPaused) return;
                if (wav) {
                    NSError *err = nil;
                    self.audioPlayer = [[AVAudioPlayer alloc] initWithData:wav error:&err];
                    if (self.audioPlayer && !err) {
                        self.audioPlayer.delegate = self;
                        self.audioPlayer.enableRate = YES;
                        self.audioPlayer.rate = self.speedMultiplier;
                        self.audioPlayer.volume = self.ttsVolume;
                        [self.audioPlayer prepareToPlay];
                        [self.audioPlayer play];
                        [self updateMiniPlayerUIWithState:@"Đang đọc (AI)" dotColor:[UIColor systemPurpleColor]];
                        [self fetchSherpaTTSForIndex:(self.currentChunk + 1) token:tok completion:nil];
                        return;
                    }
                }
                [self speakChunkOffline:self.currentChunk];
            }];
            return;
        }
    }

    if ([self isOnlineVoiceSelected]) {
        [self updateMiniPlayerUIWithState:@"Đang tải" dotColor:[UIColor systemYellowColor]];
        void (^playAudioData)(NSData *) = ^(NSData *mp3) {
            if (tok != self.sessionToken || self.isPaused) return;
            if (mp3) {
                NSError *err = nil;
                self.audioPlayer = [[AVAudioPlayer alloc] initWithData:mp3 error:&err];
                if (self.audioPlayer && !err) {
                    self.audioPlayer.delegate = self;
                    self.audioPlayer.enableRate = YES;
                    self.audioPlayer.rate = self.speedMultiplier;
                    self.audioPlayer.volume = self.ttsVolume;
                    [self.audioPlayer prepareToPlay];
                    [self.audioPlayer play];
                    [self updateMiniPlayerUIWithState:@"Đang đọc" dotColor:[UIColor systemGreenColor]];
                    if ([self isEdgeVoiceSelected]) {
                        [self fetchEdgeTTSForIndex:(self.currentChunk + 1) token:tok completion:nil];
                    } else {
                        [self fetchGoogleTTSForIndex:(self.currentChunk + 1) token:tok completion:nil];
                    }
                    return;
                }
            }
            if ([self isEdgeVoiceSelected]) {
                [self fetchGoogleTTSForIndex:self.currentChunk token:tok completion:^(NSData *gMp3) {
                    if (tok != self.sessionToken || self.isPaused) return;
                    if (gMp3) {
                        NSError *gErr = nil;
                        self.audioPlayer = [[AVAudioPlayer alloc] initWithData:gMp3 error:&gErr];
                        if (self.audioPlayer && !gErr) {
                            self.audioPlayer.delegate = self;
                            self.audioPlayer.enableRate = YES;
                            self.audioPlayer.rate = self.speedMultiplier;
                            self.audioPlayer.volume = self.ttsVolume;
                            [self.audioPlayer prepareToPlay];
                            [self.audioPlayer play];
                            [self updateMiniPlayerUIWithState:@"Đang đọc (Google)" dotColor:[UIColor systemGreenColor]];
                            return;
                        }
                    }
                    [self speakChunkOffline:self.currentChunk];
                }];
            } else {
                [self speakChunkOffline:self.currentChunk];
            }
        };

        if ([self isEdgeVoiceSelected]) {
            [self fetchEdgeTTSForIndex:self.currentChunk token:tok completion:playAudioData];
        } else {
            [self fetchGoogleTTSForIndex:self.currentChunk token:tok completion:playAudioData];
        }
    } else {
        [self speakChunkOffline:self.currentChunk];
    }
}

- (AVSpeechSynthesisVoice *)bestVietnameseVoice {
    NSArray<AVSpeechSynthesisVoice *> *voices = [AVSpeechSynthesisVoice speechVoices];
    AVSpeechSynthesisVoice *fallback = [AVSpeechSynthesisVoice voiceWithLanguage:@"vi-VN"];
    for (AVSpeechSynthesisVoice *v in voices) {
        if ([v.identifier isEqualToString:self.selectedVoiceId]) return v;
    }
    for (AVSpeechSynthesisVoice *v in voices) {
        if ([v.language hasPrefix:@"vi"]) {
            if (v.quality == AVSpeechSynthesisVoiceQualityEnhanced) return v;
            if (!fallback) fallback = v;
        }
    }
    return fallback;
}

- (void)speakChunkOffline:(NSInteger)idx {
    if (!self.synthesizer) {
        self.synthesizer = [[AVSpeechSynthesizer alloc] init];
        self.synthesizer.delegate = self;
    }
    [self.synthesizer stopSpeakingAtBoundary:AVSpeechBoundaryImmediate];

    AVSpeechUtterance *utt = [AVSpeechUtterance speechUtteranceWithString:self.chunks[idx]];
    AVSpeechSynthesisVoice *voice = [self bestVietnameseVoice];
    if (voice) utt.voice = voice;
    utt.volume = self.ttsVolume;
    if ([self.selectedVoiceId isEqualToString:@"ios_male"]) utt.pitchMultiplier = MIN(2.0f, MAX(0.5f, 0.85f * self.pitchMultiplier));
    else if ([self.selectedVoiceId isEqualToString:@"ios_female"]) utt.pitchMultiplier = MIN(2.0f, MAX(0.5f, 1.15f * self.pitchMultiplier));
    else utt.pitchMultiplier = MIN(2.0f, MAX(0.5f, self.pitchMultiplier));

    utt.rate = MIN(MAX(AVSpeechUtteranceDefaultSpeechRate * self.speedMultiplier, AVSpeechUtteranceMinimumSpeechRate), AVSpeechUtteranceMaximumSpeechRate);
    [self.synthesizer speakUtterance:utt];
    NSString *st = (self.netMode == 0 && self.isOnCellular && ([self.selectedVoiceId hasPrefix:@"edge_"] || [self.selectedVoiceId hasPrefix:@"google_"]))
        ? @"Offline (4G)"
        : @"Đang đọc";
    [self updateMiniPlayerUIWithState:st dotColor:[UIColor systemGreenColor]];
}

#pragma mark - Delegates

- (void)audioPlayerDidFinishPlaying:(AVAudioPlayer *)player successfully:(BOOL)flag {
    if (!self.isPlaying || self.isPaused) return;
    self.currentChunk++;
    [self playCurrentChunk];
}

- (void)speechSynthesizer:(AVSpeechSynthesizer *)synthesizer didFinishSpeechUtterance:(AVSpeechUtterance *)utterance {
    if (!self.isPlaying || self.isPaused) return;
    self.currentChunk++;
    [self playCurrentChunk];
}

#pragma mark - Mini Player Actions

- (void)togglePlayPauseTapped {
    if (!self.isPlaying) {
        [self playCurrentChunk];
        return;
    }
    if (self.isPaused) {
        self.isPaused = NO;
        if (self.audioPlayer) {
            [self.audioPlayer play];
            [self updateMiniPlayerUIWithState:@"Đang đọc" dotColor:[UIColor systemGreenColor]];
        } else if (self.synthesizer.isPaused) {
            [self.synthesizer continueSpeaking];
            [self updateMiniPlayerUIWithState:@"Đang đọc" dotColor:[UIColor systemGreenColor]];
        } else {
            [self playCurrentChunk];
        }
    } else {
        self.isPaused = YES;
        if (self.audioPlayer.isPlaying) [self.audioPlayer pause];
        if (self.synthesizer.isSpeaking) [self.synthesizer pauseSpeakingAtBoundary:AVSpeechBoundaryWord];
        [self updateMiniPlayerUIWithState:@"Tạm dừng" dotColor:[UIColor systemOrangeColor]];
    }
}

- (void)prevChunkTapped {
    if (self.chunks.count == 0) return;
    [self stopAudioOnly];
    self.isPlaying = YES;
    self.currentChunk = MAX(0, self.currentChunk - 1);
    [self playCurrentChunk];
}

- (void)nextChunkTapped {
    if (self.chunks.count == 0) return;
    [self stopAudioOnly];
    self.isPlaying = YES;
    self.currentChunk = MIN((NSInteger)self.chunks.count - 1, self.currentChunk + 1);
    [self playCurrentChunk];
}

- (void)cycleSpeedTapped {
    if (self.speedMultiplier < 1.1f) self.speedMultiplier = 1.25f;
    else if (self.speedMultiplier < 1.4f) self.speedMultiplier = 1.5f;
    else if (self.speedMultiplier < 1.8f) self.speedMultiplier = 2.0f;
    else if (self.speedMultiplier < 2.3f) self.speedMultiplier = 2.5f;
    else if (self.speedMultiplier < 2.8f) self.speedMultiplier = 3.0f;
    else self.speedMultiplier = 1.0f;

    [[NSUserDefaults standardUserDefaults] setFloat:self.speedMultiplier forKey:@"VSToolsSpeed"];
    if (self.audioPlayer) self.audioPlayer.rate = self.speedMultiplier;
    [self updateMiniPlayerUIWithState:(self.isPaused ? @"Tạm dừng" : @"Đang đọc")
                             dotColor:(self.isPaused ? [UIColor systemOrangeColor] : [UIColor systemGreenColor])];
}

- (void)toggleAutoNextTapped {
    self.autoTurnPage = !self.autoTurnPage;
    [self updateMiniPlayerUIWithState:(self.isPaused ? @"Tạm dừng" : @"Đang đọc")
                             dotColor:(self.isPaused ? [UIColor systemOrangeColor] : [UIColor systemGreenColor])];
}

- (void)selectVoiceId:(NSString *)vid title:(NSString *)title {
    self.selectedVoiceId = vid;
    self.selectedVoiceTitle = title;
    [[NSUserDefaults standardUserDefaults] setObject:vid forKey:@"VSToolsVoiceId"];
    [[NSUserDefaults standardUserDefaults] setObject:title forKey:@"VSToolsVoiceTitle"];
    [self.audioCache removeAllObjects];
    [self stopAudioOnly];
    if (self.chunks.count > 0) {
        NSString *joined = [self.chunks componentsJoinedByString:@"\n"];
        [self buildChunksFromText:joined];
        self.currentChunk = MIN(self.currentChunk, MAX(0, (NSInteger)self.chunks.count - 1));
        self.isPlaying = YES;
        [self playCurrentChunk];
    }
}

- (void)updateSleepButtonTitle {
    if (!self.sleepBtn) return;
    if (self.sleepMinutes == -1) {
        [self.sleepBtn setTitle:@"Hết" forState:UIControlStateNormal];
        self.sleepBtn.backgroundColor = [[UIColor systemPurpleColor] colorWithAlphaComponent:0.45];
    } else if (self.sleepMinutes > 0 && self.sleepEndDate) {
        NSTimeInterval rem = [self.sleepEndDate timeIntervalSinceNow];
        NSInteger mins = MAX(1, (NSInteger)ceil(rem / 60.0));
        [self.sleepBtn setTitle:[NSString stringWithFormat:@"%ldm", (long)mins] forState:UIControlStateNormal];
        self.sleepBtn.backgroundColor = [[UIColor systemPurpleColor] colorWithAlphaComponent:0.45];
    } else {
        [self.sleepBtn setTitle:@"⏱" forState:UIControlStateNormal];
        self.sleepBtn.backgroundColor = [UIColor colorWithWhite:1.0 alpha:0.10];
    }
}

- (void)cycleSleepTimerTapped {
    if (self.sleepMinutes == 0) self.sleepMinutes = 15;
    else if (self.sleepMinutes == 15) self.sleepMinutes = 30;
    else if (self.sleepMinutes == 30) self.sleepMinutes = 45;
    else if (self.sleepMinutes == 45) self.sleepMinutes = 60;
    else if (self.sleepMinutes == 60) self.sleepMinutes = -1;
    else self.sleepMinutes = 0;

    [self.sleepCheckTimer invalidate];
    self.sleepCheckTimer = nil;

    if (self.sleepMinutes > 0) {
        self.sleepEndDate = [NSDate dateWithTimeIntervalSinceNow:(self.sleepMinutes * 60.0)];
        __weak typeof(self) weakSelf = self;
        self.sleepCheckTimer = [NSTimer scheduledTimerWithTimeInterval:5.0 repeats:YES block:^(NSTimer *t) {
            if (!weakSelf || !weakSelf.isPlaying || !weakSelf.sleepEndDate) {
                [t invalidate];
                return;
            }
            if ([weakSelf.sleepEndDate timeIntervalSinceNow] <= 0) {
                [t invalidate];
                weakSelf.sleepCheckTimer = nil;
                weakSelf.sleepMinutes = 0;
                weakSelf.sleepEndDate = nil;
                [weakSelf stopAndHidePlayer];
            } else {
                [weakSelf updateSleepButtonTitle];
            }
        }];
    } else {
        self.sleepEndDate = nil;
    }
    [self updateSleepButtonTitle];
}

- (void)showVoiceDropdownTapped {
    UIViewController *presenter = self.overlayWindow.rootViewController;
    if (!presenter) return;

    UIAlertController *sheet = [UIAlertController alertControllerWithTitle:@"Chọn Giọng Đọc (TTS)"
                                                                   message:@"Mẹo: Vào Cài đặt iPhone → Trợ năng → Nội dung được đọc → Tiếng Việt để tải giọng Linh (Enhanced)"
                                                            preferredStyle:UIAlertControllerStyleActionSheet];

    NSArray<NSArray<NSString *> *> *presets = @[
        @[@"edge_hoaimy", @"Hoài My (Edge Neural Nữ - Chuẩn)"],
        @[@"edge_hoaimy_night", @"Hoài My (Đêm Khuya - Êm/Nhẹ)"],
        @[@"edge_hoaimy_fast", @"Hoài My (Review Nhanh)"],
        @[@"edge_namminh", @"Nam Minh (Edge Neural Nam - Chuẩn)"],
        @[@"edge_namminh_deep", @"Nam Minh (Trầm Ấm - Kể Chuyện)"],
        @[@"google_vi", @"Chị Google (TikTok/CapCut - Chuẩn)"],
        @[@"google_slow", @"Chị Google (Kể Chuyện - Nhẹ)"],
        @[@"ios_male", @"iOS Nam Trầm (Offline - Pitch 0.85)"],
        @[@"ios_female", @"iOS Nữ Thanh (Offline - Pitch 1.15)"],
    ];
    if ([self isSherpaModelInstalled]) {
        NSString *mark = [self.selectedVoiceId isEqualToString:@"sherpa_vi"] ? @"✓ " : @"";
        [sheet addAction:[UIAlertAction actionWithTitle:[mark stringByAppendingString:@"AI Offline (VITS Neural Tiếng Việt)"] style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
            [self selectVoiceId:@"sherpa_vi" title:@"AI Offline (VITS)"];
        }]];
    } else {
        [sheet addAction:[UIAlertAction actionWithTitle:@"⬇ Tải Model AI Tiếng Việt (~60MB Offline)" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
            [self downloadSherpaModelTapped];
        }]];
    }
    for (NSArray<NSString *> *p in presets) {
        NSString *mark = [self.selectedVoiceId isEqualToString:p[0]] ? @"✓ " : @"";
        [sheet addAction:[UIAlertAction actionWithTitle:[mark stringByAppendingString:p[1]] style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
            [self selectVoiceId:p[0] title:p[1]];
        }]];
    }

    for (AVSpeechSynthesisVoice *v in [AVSpeechSynthesisVoice speechVoices]) {
        if ([v.language hasPrefix:@"vi"]) {
            NSString *q = (v.quality == AVSpeechSynthesisVoiceQualityEnhanced) ? @" (Enhanced)" : @"";
            NSString *title = [NSString stringWithFormat:@"iOS %@%@ [%@]", v.name, q, v.language];
            NSString *mark = [self.selectedVoiceId isEqualToString:v.identifier] ? @"✓ " : @"";
            [sheet addAction:[UIAlertAction actionWithTitle:[mark stringByAppendingString:title] style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
                [self selectVoiceId:v.identifier title:[NSString stringWithFormat:@"iOS %@", v.name]];
            }]];
        }
    }

    [sheet addAction:[UIAlertAction actionWithTitle:@"Đóng" style:UIAlertActionStyleCancel handler:nil]];
    if (sheet.popoverPresentationController && self.voiceBtn) {
        sheet.popoverPresentationController.sourceView = self.voiceBtn;
        sheet.popoverPresentationController.sourceRect = self.voiceBtn.bounds;
    }
    [presenter presentViewController:sheet animated:YES completion:nil];
}

- (void)volumeChanged:(UISlider *)sender {
    self.ttsVolume = sender.value;
    if (self.audioPlayer) {
        self.audioPlayer.volume = self.ttsVolume;
    }
}

- (void)stopAudioOnly {
    self.sessionToken++;
    for (NSURLSessionTask *t in [self.activeTasks allObjects]) {
        [t cancel];
    }
    [self.activeTasks removeAllObjects];
    if (self.audioPlayer) {
        self.audioPlayer.delegate = nil;
        [self.audioPlayer stop];
        self.audioPlayer = nil;
    }
    if (self.synthesizer) {
        [self.synthesizer stopSpeakingAtBoundary:AVSpeechBoundaryImmediate];
    }
}

- (void)stopInternalOnly {
    self.isPlaying = NO;
    self.isPaused = NO;
    [self stopAudioOnly];
}

- (void)stopAndHidePlayer {
    [self stopInternalOnly];
    [self.sleepCheckTimer invalidate];
    self.sleepCheckTimer = nil;
    self.sleepEndDate = nil;
    self.sleepMinutes = 0;
    [self stopAutoScroll];
    [self stopKeepAlivePlayer];
    [self clearHighlightInReader];
    [MPNowPlayingInfoCenter defaultCenter].nowPlayingInfo = nil;
    [MPNowPlayingInfoCenter defaultCenter].playbackState = MPNowPlayingPlaybackStateStopped;
    [[UIApplication sharedApplication] endReceivingRemoteControlEvents];
    [self.statusDot.layer removeAnimationForKey:@"pulse"];
    [self.chunks removeAllObjects];
    [self.audioCache removeAllObjects];
    [self.visitedPageSignatures removeAllObjects];
    [[AVAudioSession sharedInstance] setActive:NO withOptions:AVAudioSessionSetActiveOptionNotifyOthersOnDeactivation error:nil];
    [UIView animateWithDuration:0.22 animations:^{
        self.miniPlayer.alpha = 0.0;
        self.miniPlayer.transform = CGAffineTransformMakeScale(0.94, 0.94);
    } completion:^(BOOL finished) {
        self.miniPlayer.hidden = YES;
        self.miniPlayer.alpha = 1.0;
        self.miniPlayer.transform = CGAffineTransformIdentity;
    }];
}

#pragma mark - Lock Screen, Highlight, Expand UI, Rain, AutoScroll, Translate, Export

- (void)setupRemoteCommandsOnce {
    if (self.remoteConfigured) return;
    self.remoteConfigured = YES;
    [[UIApplication sharedApplication] beginReceivingRemoteControlEvents];
    MPRemoteCommandCenter *cc = [MPRemoteCommandCenter sharedCommandCenter];
    [cc.playCommand removeTarget:nil];
    [cc.pauseCommand removeTarget:nil];
    [cc.togglePlayPauseCommand removeTarget:nil];
    [cc.nextTrackCommand removeTarget:nil];
    [cc.previousTrackCommand removeTarget:nil];

    cc.playCommand.enabled = YES;
    cc.pauseCommand.enabled = YES;
    cc.togglePlayPauseCommand.enabled = YES;
    cc.nextTrackCommand.enabled = YES;
    cc.previousTrackCommand.enabled = YES;
    __weak typeof(self) weakSelf = self;
    [cc.playCommand addTargetWithHandler:^MPRemoteCommandHandlerStatus(MPRemoteCommandEvent *e) {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (weakSelf.isPaused) [weakSelf togglePlayPauseTapped];
        });
        return MPRemoteCommandHandlerStatusSuccess;
    }];
    [cc.pauseCommand addTargetWithHandler:^MPRemoteCommandHandlerStatus(MPRemoteCommandEvent *e) {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (!weakSelf.isPaused && weakSelf.isPlaying) [weakSelf togglePlayPauseTapped];
        });
        return MPRemoteCommandHandlerStatusSuccess;
    }];
    [cc.togglePlayPauseCommand addTargetWithHandler:^MPRemoteCommandHandlerStatus(MPRemoteCommandEvent *e) {
        dispatch_async(dispatch_get_main_queue(), ^{
            [weakSelf togglePlayPauseTapped];
        });
        return MPRemoteCommandHandlerStatusSuccess;
    }];
    [cc.nextTrackCommand addTargetWithHandler:^MPRemoteCommandHandlerStatus(MPRemoteCommandEvent *e) {
        dispatch_async(dispatch_get_main_queue(), ^{
            [weakSelf nextChunkTapped];
        });
        return MPRemoteCommandHandlerStatusSuccess;
    }];
    [cc.previousTrackCommand addTargetWithHandler:^MPRemoteCommandHandlerStatus(MPRemoteCommandEvent *e) {
        dispatch_async(dispatch_get_main_queue(), ^{
            [weakSelf prevChunkTapped];
        });
        return MPRemoteCommandHandlerStatusSuccess;
    }];
}

- (void)updateNowPlayingInfo {
    if (!self.isPlaying) return;
    NSString *snip = (self.currentChunk >= 0 && self.currentChunk < (NSInteger)self.chunks.count)
        ? self.chunks[self.currentChunk]
        : @"VietSource TTS";
    NSMutableDictionary *info = [NSMutableDictionary dictionary];
    info[MPMediaItemPropertyTitle] = [snip substringToIndex:MIN((NSUInteger)60, snip.length)];
    info[MPMediaItemPropertyArtist] = [NSString stringWithFormat:@"VietSource · %@ (%ld/%lu)",
                                       self.selectedVoiceTitle ?: @"TTS", (long)(self.currentChunk + 1), (unsigned long)self.chunks.count];
    NSTimeInterval dur = self.audioPlayer ? self.audioPlayer.duration : 10.0;
    NSTimeInterval cur = self.audioPlayer ? self.audioPlayer.currentTime : 0.0;
    info[MPMediaItemPropertyPlaybackDuration] = @(MAX(1.0, dur));
    info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = @(cur);
    info[MPNowPlayingInfoPropertyPlaybackRate] = self.isPaused ? @0.0 : @(self.speedMultiplier);
    [MPNowPlayingInfoCenter defaultCenter].playbackState = self.isPaused ? MPNowPlayingPlaybackStatePaused : MPNowPlayingPlaybackStatePlaying;
    [MPNowPlayingInfoCenter defaultCenter].nowPlayingInfo = info;
}

- (void)findWebViewsInView:(UIView *)view out:(NSMutableArray<WKWebView *> *)out {
    if (view.hidden || view.alpha < 0.01) return;
    if ([view isKindOfClass:[WKWebView class]]) [out addObject:(WKWebView *)view];
    for (UIView *sub in view.subviews) [self findWebViewsInView:sub out:out];
}

- (CGRect)findHighlightRectInView:(UIView *)view window:(UIWindow *)win n1:(NSString *)n1 n2:(NSString *)n2 {
    if (view.hidden || view.alpha < 0.01) return CGRectZero;
    if ([view isKindOfClass:[UITabBar class]] ||
        [view isKindOfClass:[UINavigationBar class]] ||
        [view isKindOfClass:[UIVisualEffectView class]]) return CGRectZero;

    CGRect screenRect = [view convertRect:view.bounds toView:win];
    if (!CGRectIsEmpty(screenRect) && !CGRectIntersectsRect(screenRect, win.bounds)) return CGRectZero;

    if ([view isKindOfClass:[UILabel class]]) {
        NSString *t = ((UILabel *)view).text ?: ((UILabel *)view).attributedText.string;
        if (t.length >= 8 && ([t rangeOfString:n1 options:NSCaseInsensitiveSearch].location != NSNotFound ||
                              (n2.length >= 8 && [t rangeOfString:n2 options:NSCaseInsensitiveSearch].location != NSNotFound))) {
            return [view convertRect:view.bounds toView:self.overlayWindow];
        }
    } else if ([view isKindOfClass:[UITextView class]]) {
        UITextView *tv = (UITextView *)view;
        NSString *t = tv.text ?: tv.attributedText.string;
        NSRange hit = [t rangeOfString:n1 options:NSCaseInsensitiveSearch];
        if (hit.location == NSNotFound && n2.length >= 8) hit = [t rangeOfString:n2 options:NSCaseInsensitiveSearch];
        if (hit.location != NSNotFound) {
            UITextPosition *p1 = [tv positionFromPosition:tv.beginningOfDocument offset:hit.location];
            UITextPosition *p2 = [tv positionFromPosition:p1 offset:hit.length];
            if (p1 && p2) {
                UITextRange *tr = [tv textRangeFromPosition:p1 toPosition:p2];
                CGRect r = [tv firstRectForRange:tr];
                if (!CGRectIsEmpty(r) && !CGRectIsNull(r)) {
                    return [tv convertRect:r toView:self.overlayWindow];
                }
            }
            return [tv convertRect:tv.bounds toView:self.overlayWindow];
        }
    } else {
        NSArray *elems = view.accessibilityElements;
        if ([elems isKindOfClass:[NSArray class]]) {
            for (id el in elems) {
                if ([el respondsToSelector:@selector(accessibilityLabel)] && [el respondsToSelector:@selector(accessibilityFrame)]) {
                    NSString *acc = [el accessibilityLabel];
                    if (acc.length >= 8 && ([acc rangeOfString:n1 options:NSCaseInsensitiveSearch].location != NSNotFound ||
                                            (n2.length >= 8 && [acc rangeOfString:n2 options:NSCaseInsensitiveSearch].location != NSNotFound))) {
                        CGRect accFrame = [el accessibilityFrame];
                        if (!CGRectIsEmpty(accFrame)) {
                            return [self.overlayWindow convertRect:accFrame fromCoordinateSpace:[UIScreen mainScreen].coordinateSpace];
                        }
                    }
                }
            }
        }
        NSString *acc = view.accessibilityLabel;
        if (acc.length >= 8 && ([acc rangeOfString:n1 options:NSCaseInsensitiveSearch].location != NSNotFound ||
                                (n2.length >= 8 && [acc rangeOfString:n2 options:NSCaseInsensitiveSearch].location != NSNotFound))) {
            return [view convertRect:view.bounds toView:self.overlayWindow];
        }
    }

    for (UIView *sub in view.subviews) {
        CGRect r = [self findHighlightRectInView:sub window:win n1:n1 n2:n2];
        if (!CGRectIsEmpty(r)) return r;
    }
    return CGRectZero;
}

- (void)highlightChunkInReader:(NSString *)chunkText {
    if (self.isInBackground || chunkText.length < 8) return;
    UIWindow *appWin = [self appContentWindow];
    if (!appWin) return;
    UIViewController *topVC = [self topViewControllerFrom:appWin.rootViewController];
    UIView *root = topVC.view ?: appWin;

    NSString *n1 = [chunkText substringToIndex:MIN((NSUInteger)22, chunkText.length)];
    NSString *n2 = (chunkText.length > 22) ? [chunkText substringWithRange:NSMakeRange(6, MIN((NSUInteger)16, chunkText.length - 6))] : n1;

    CGRect targetRect = [self findHighlightRectInView:root window:appWin n1:n1 n2:n2];
    if (!CGRectIsEmpty(targetRect) && targetRect.size.height > 4 && targetRect.size.height < self.overlayWindow.bounds.size.height * 0.7) {
        CGRect padded = CGRectInset(targetRect, -4, -2);
        self.readerHighlightView.hidden = NO;
        [UIView animateWithDuration:0.18 animations:^{
            self.readerHighlightView.frame = padded;
        }];
        return;
    }
    self.readerHighlightView.hidden = YES;

    // Fallback: WKWebView
    NSMutableArray<WKWebView *> *wvs = [NSMutableArray array];
    [self findWebViewsInView:root out:wvs];
    if (wvs.count == 0) return;

    NSString *needle = [[chunkText substringToIndex:MIN((NSUInteger)28, chunkText.length)]
                        stringByReplacingOccurrencesOfString:@"\\" withString:@"\\\\"];
    needle = [needle stringByReplacingOccurrencesOfString:@"'" withString:@"\\'"];
    needle = [needle stringByReplacingOccurrencesOfString:@"\n" withString:@" "];

    NSString *js = [NSString stringWithFormat:
        @"(function(){try{"
        "var old=document.querySelectorAll('.vs-tts-hl');"
        "for(var i=0;i<old.length;i++){old[i].style.background='';old[i].classList.remove('vs-tts-hl');}"
        "var n='%@';if(!n)return;"
        "var ps=document.querySelectorAll('p,div,span');"
        "for(var i=0;i<ps.length;i++){"
        "var el=ps[i];if(el.children.length>2)continue;"
        "var t=(el.innerText||'').trim();"
        "if(t.indexOf(n)!==-1){"
        "el.classList.add('vs-tts-hl');"
        "el.style.background='rgba(255,59,48,0.24)';"
        "el.style.borderRadius='4px';"
        "el.scrollIntoView({behavior:'smooth',block:'center'});"
        "break;}}}catch(e){}})()", needle];
    WKWebView *bestWV = nil;
    CGFloat bestArea = 0;
    for (WKWebView *wv in wvs) {
        CGFloat area = wv.bounds.size.width * wv.bounds.size.height;
        if (area > bestArea) { bestArea = area; bestWV = wv; }
    }
    if (bestWV) [bestWV evaluateJavaScript:js completionHandler:nil];
}

- (void)clearHighlightInReader {
    self.readerHighlightView.hidden = YES;
    self.readerHighlightView.frame = CGRectZero;

    UIWindow *appWin = [self appContentWindow];
    UIViewController *topVC = [self topViewControllerFrom:appWin.rootViewController];
    UIView *root = topVC.view ?: appWin;

    NSMutableArray<WKWebView *> *wvs = [NSMutableArray array];
    [self findWebViewsInView:root out:wvs];
    NSString *js = @"document.querySelectorAll('.vs-tts-hl').forEach(function(e){e.style.background='';e.classList.remove('vs-tts-hl');});";
    for (WKWebView *wv in wvs) {
        [wv evaluateJavaScript:js completionHandler:nil];
    }
}

- (void)toggleExpandPlayerTapped {
    self.isExpanded = !self.isExpanded;
    [self.expandBtn setTitle:(self.isExpanded ? @"⤡" : @"⤢") forState:UIControlStateNormal];
    CGFloat targetH = self.isExpanded ? 240.0 : 132.0;
    CGRect f = self.miniPlayer.frame;
    CGFloat delta = targetH - f.size.height;
    f.size.height = targetH;
    f.origin.y = MAX(44.0, MIN(f.origin.y - delta, self.miniPlayer.superview.bounds.size.height - targetH - 16.0));

    if (self.isExpanded) self.expandedPanel.hidden = NO;
    [UIView animateWithDuration:0.25 delay:0 usingSpringWithDamping:0.85 initialSpringVelocity:0.4 options:UIViewAnimationOptionAllowUserInteraction animations:^{
        self.miniPlayer.frame = f;
        self.expandedPanel.alpha = self.isExpanded ? 1.0 : 0.0;
    } completion:^(BOOL finished) {
        if (!self.isExpanded) self.expandedPanel.hidden = YES;
    }];
}

- (void)pitchChanged:(UISlider *)sender {
    self.pitchMultiplier = sender.value;
    self.pitchLabel.text = [NSString stringWithFormat:@"🎵 Cao độ: %.2fx", self.pitchMultiplier];
    [self.audioCache removeAllObjects];
}

- (void)extraSliderChanged:(UISlider *)sender {
    if (self.rainEnabled) {
        self.rainVolume = sender.value / 150.0f;
        if (self.keepAlivePlayer) self.keepAlivePlayer.volume = self.rainVolume;
        self.extraLabel.text = [NSString stringWithFormat:@"🌧 Mưa: %d%%", (int)llroundf(self.rainVolume * 100.0f)];
    } else {
        self.scrollSpeed = sender.value;
        self.extraLabel.text = [NSString stringWithFormat:@"📜 Cuộn: %dpx/s", (int)llroundf(self.scrollSpeed)];
    }
}

- (NSData *)generateAnimeRainWavData {
    uint32_t sampleRate = 22050;
    uint32_t seconds = 6;
    uint32_t numSamples = sampleRate * seconds;
    uint32_t fadeSamples = sampleRate / 2; // 0.5s crossfade for seamless loop
    float *buf = (float *)calloc(numSamples + fadeSamples, sizeof(float));

    // 1. Ultra-soft warm rain wash (3-stage low-pass pink noise, zero harsh hiss)
    float b0 = 0, b1 = 0, b2 = 0, lp1 = 0, lp2 = 0;
    uint32_t seed = 987654321u;
    for (uint32_t i = 0; i < numSamples + fadeSamples; i++) {
        seed = seed * 1664525u + 1013904223u;
        float white = ((float)(seed >> 16) / 32768.0f) - 1.0f;
        b0 = 0.998f * b0 + white * 0.018f;
        b1 = 0.988f * b1 + white * 0.022f;
        b2 = 0.960f * b2 + white * 0.030f;
        float pink = (b0 + b1 + b2) * 0.35f;
        lp1 = lp1 + 0.14f * (pink - lp1);
        lp2 = lp2 + 0.14f * (lp1 - lp2);
        buf[i] = lp2 * 0.45f;
    }

    // 2. Soft anime water-droplet plinks (gentle decaying sine tones)
    for (int d = 0; d < 28; d++) {
        seed = seed * 1664525u + 1013904223u;
        uint32_t start = (seed >> 8) % (numSamples - 2500);
        seed = seed * 1664525u + 1013904223u;
        float freq = 460.0f + (float)((seed >> 16) % 680);
        float amp = 0.035f + 0.025f * ((float)((seed >> 8) & 0xFF) / 255.0f);
        uint32_t dur = (uint32_t)(0.16f * sampleRate);
        for (uint32_t k = 0; k < dur && (start + k) < numSamples + fadeSamples; k++) {
            float t = (float)k / (float)sampleRate;
            float env = sinf(fminf(1.0f, t / 0.008f) * (float)M_PI_2) * expf(-t * 26.0f);
            buf[start + k] += amp * env * sinf(2.0f * (float)M_PI * freq * t);
        }
    }

    // 3. Crossfade tail into head for a click-free seamless loop
    for (uint32_t i = 0; i < fadeSamples; i++) {
        float w = (float)i / (float)fadeSamples;
        buf[i] = buf[i] * w + buf[numSamples + i] * (1.0f - w);
    }

    uint32_t dataSize = numSamples * 2;
    NSMutableData *wav = [NSMutableData dataWithCapacity:(44 + dataSize)];
    uint32_t chunkSize = 36 + dataSize;
    uint16_t audioFmt = 1, numCh = 1, bits = 16;
    uint32_t byteRate = sampleRate * 2;
    uint16_t blockAlign = 2;
    uint32_t sub1 = 16;

    [wav appendBytes:"RIFF" length:4]; [wav appendBytes:&chunkSize length:4];
    [wav appendBytes:"WAVEfmt " length:8]; [wav appendBytes:&sub1 length:4];
    [wav appendBytes:&audioFmt length:2]; [wav appendBytes:&numCh length:2];
    [wav appendBytes:&sampleRate length:4]; [wav appendBytes:&byteRate length:4];
    [wav appendBytes:&blockAlign length:2]; [wav appendBytes:&bits length:2];
    [wav appendBytes:"data" length:4]; [wav appendBytes:&dataSize length:4];

    for (uint32_t i = 0; i < numSamples; i++) {
        int16_t pcm = (int16_t)fmaxf(-32767.0f, fminf(32767.0f, buf[i] * 32767.0f));
        [wav appendBytes:&pcm length:2];
    }
    free(buf);
    return wav;
}

- (void)ensureKeepAlivePlayer {
    if (self.keepAlivePlayer) {
        self.keepAlivePlayer.volume = self.rainEnabled ? self.rainVolume : 0.001f;
        if (!self.keepAlivePlayer.isPlaying) [self.keepAlivePlayer play];
        return;
    }
    NSData *wav = [self generateAnimeRainWavData];
    self.keepAlivePlayer = [[AVAudioPlayer alloc] initWithData:wav error:nil];
    if (self.keepAlivePlayer) {
        self.keepAlivePlayer.numberOfLoops = -1;
        self.keepAlivePlayer.volume = self.rainEnabled ? self.rainVolume : 0.001f;
        [self.keepAlivePlayer prepareToPlay];
        [self.keepAlivePlayer play];
    }
}

- (void)stopKeepAlivePlayer {
    self.rainEnabled = NO;
    if (self.keepAlivePlayer) {
        [self.keepAlivePlayer stop];
        self.keepAlivePlayer = nil;
    }
    if (self.rainBtn) self.rainBtn.backgroundColor = [UIColor colorWithWhite:1.0 alpha:0.10];
}

- (void)toggleRainTapped {
    self.rainEnabled = !self.rainEnabled;
    if (self.rainEnabled) {
        [self ensureKeepAlivePlayer];
        self.rainBtn.backgroundColor = [[UIColor systemTealColor] colorWithAlphaComponent:0.42];
        self.extraLabel.text = [NSString stringWithFormat:@"🌧 Mưa: %d%%", (int)llroundf(self.rainVolume * 100.0f)];
        self.extraSlider.value = MIN(120.0f, MAX(10.0f, self.rainVolume * 150.0f));
    } else {
        if (self.keepAlivePlayer) self.keepAlivePlayer.volume = 0.001f;
        self.rainBtn.backgroundColor = [UIColor colorWithWhite:1.0 alpha:0.10];
        self.extraLabel.text = [NSString stringWithFormat:@"📜 Cuộn: %dpx/s", (int)llroundf(self.scrollSpeed)];
        self.extraSlider.value = self.scrollSpeed;
    }
}

- (void)cycleNetModeTapped {
    self.netMode = (self.netMode + 1) % 3;
    [[NSUserDefaults standardUserDefaults] setInteger:self.netMode forKey:@"VSToolsNetMode"];
    NSString *netTitle = (self.netMode == 0) ? @"📡 Wi-Fi" : (self.netMode == 1) ? @"📡 4G+WiFi" : @"📡 Offline";
    [self.netBtn setTitle:netTitle forState:UIControlStateNormal];
}

- (void)quickReloadTapped {
    [self reloadCurrentScreenKeepingCache:^{
        [self updateMiniPlayerUIWithState:@"Đã làm mới" dotColor:[UIColor systemTealColor]];
    }];
}

- (void)stopAutoScroll {
    self.autoScrollEnabled = NO;
    self.cachedScrollView = nil;
    if (self.scrollLink) {
        [self.scrollLink invalidate];
        self.scrollLink = nil;
    }
    self.scrollBtn.backgroundColor = [UIColor colorWithWhite:1.0 alpha:0.10];
}

- (void)toggleAutoScrollTapped {
    if (self.autoScrollEnabled) {
        [self stopAutoScroll];
        return;
    }
    UIWindow *appWin = [self appContentWindow];
    UIViewController *topVC = [self topViewControllerFrom:appWin.rootViewController];
    NSMutableArray<UIScrollView *> *scrolls = [NSMutableArray array];
    [self findScrollViewsInView:(topVC.view ?: appWin) out:scrolls];
    UIScrollView *best = nil; CGFloat bestArea = 0;
    for (UIScrollView *sv in scrolls) {
        CGFloat area = sv.bounds.size.width * sv.bounds.size.height;
        if (area > bestArea && sv.contentSize.height > sv.bounds.size.height + 20) {
            bestArea = area; best = sv;
        }
    }
    if (!best) return;
    self.cachedScrollView = best;
    self.autoScrollEnabled = YES;
    self.lastScrollTs = 0;
    self.scrollLink = [CADisplayLink displayLinkWithTarget:self selector:@selector(onScrollTick:)];
    if (@available(iOS 15.0, *)) {
        self.scrollLink.preferredFrameRateRange = CAFrameRateRangeMake(20, 30, 30);
    }
    [self.scrollLink addToRunLoop:[NSRunLoop mainRunLoop] forMode:NSRunLoopCommonModes];
    self.scrollBtn.backgroundColor = [[UIColor systemGreenColor] colorWithAlphaComponent:0.42];
}

- (void)onScrollTick:(CADisplayLink *)link {
    if (!self.autoScrollEnabled || self.isInBackground) return;
    UIScrollView *best = self.cachedScrollView;
    if (!best || !best.window) { [self stopAutoScroll]; return; }
    if (self.lastScrollTs == 0) { self.lastScrollTs = link.timestamp; return; }
    CFTimeInterval dt = link.timestamp - self.lastScrollTs;
    self.lastScrollTs = link.timestamp;
    if (dt <= 0 || dt > 0.2) return;

    CGFloat maxY = MAX(0, best.contentSize.height - best.bounds.size.height);
    CGFloat nextY = best.contentOffset.y + (self.scrollSpeed * (CGFloat)dt);
    if (nextY >= maxY) {
        [best setContentOffset:CGPointMake(best.contentOffset.x, maxY) animated:NO];
        [self stopAutoScroll];
    } else {
        [best setContentOffset:CGPointMake(best.contentOffset.x, nextY) animated:NO];
    }
}

#pragma mark - Cache & Menu

- (void)triggerRefreshInView:(UIView *)view {
    if ([view isKindOfClass:[UIScrollView class]]) {
        UIScrollView *sv = (UIScrollView *)view;
        if (sv.refreshControl) {
            [sv.refreshControl beginRefreshing];
            [sv.refreshControl sendActionsForControlEvents:UIControlEventValueChanged];
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.6 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
                [sv.refreshControl endRefreshing];
            });
        }
    }
    for (UIView *sub in view.subviews) {
        [self triggerRefreshInView:sub];
    }
}

- (void)reloadCurrentScreenKeepingCache:(void (^)(void))done {
    dispatch_async(dispatch_get_main_queue(), ^{
        UIApplication *app = [UIApplication sharedApplication];
        UIWindowScene *ws = [self activeWindowScene];
        if (ws) {
            [[NSNotificationCenter defaultCenter] postNotificationName:UISceneWillEnterForegroundNotification object:ws];
            [[NSNotificationCenter defaultCenter] postNotificationName:UISceneDidActivateNotification object:ws];
        }
        [[NSNotificationCenter defaultCenter] postNotificationName:UIApplicationWillEnterForegroundNotification object:app];
        [[NSNotificationCenter defaultCenter] postNotificationName:UIApplicationDidBecomeActiveNotification object:app];

        UIWindow *appWin = [self appContentWindow];
        UIViewController *topVC = [self topViewControllerFrom:appWin.rootViewController];
        if (topVC.view) {
            [self triggerRefreshInView:topVC.view];
            [topVC viewWillAppear:NO];
            [topVC viewDidAppear:NO];
        }
        if (done) done();
    });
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
                                                                   message:@"Mini Player TTS & Tiện ích nhanh"
                                                            preferredStyle:UIAlertControllerStyleActionSheet];

    [sheet addAction:[UIAlertAction actionWithTitle:@"🔊 Đọc truyện chữ (Mở Mini Player)" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
        [self extractVisibleTextWithCompletion:^(NSString *text, NSString *debugInfo) {
            dispatch_async(dispatch_get_main_queue(), ^{
                [self startTTSWithText:text debugInfo:debugInfo];
            });
        }];
    }]];

    if (!self.miniPlayer.hidden) {
        [sheet addAction:[UIAlertAction actionWithTitle:@"⏹ Đóng Mini Player TTS" style:UIAlertActionStyleDestructive handler:^(UIAlertAction *a) {
            [self stopAndHidePlayer];
        }]];
    }

    NSString *netLabel = (self.netMode == 0) ? @"📡 Chế độ mạng: Chỉ Wi-Fi (4G → Offline)"
                       : (self.netMode == 1) ? @"📡 Chế độ mạng: Luôn Online (Wi-Fi + 4G)"
                                             : @"📡 Chế độ mạng: Chỉ Offline (0% Data / Ngủ)";
    [sheet addAction:[UIAlertAction actionWithTitle:netLabel style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
        self.netMode = (self.netMode + 1) % 3;
        [[NSUserDefaults standardUserDefaults] setInteger:self.netMode forKey:@"VSToolsNetMode"];
        NSString *desc = (self.netMode == 0) ? @"Chỉ dùng giọng Online (Edge/Google) khi có Wi-Fi. Khi dùng 4G sẽ tự chuyển sang giọng iOS Offline."
                       : (self.netMode == 1) ? @"Luôn dùng giọng Online (Edge/Google) trên cả Wi-Fi và 4G."
                                             : @"Chỉ dùng giọng iOS Offline (0% Data, tiết kiệm pin khi ngủ).";
        [self showToast:desc];
    }]];

    [sheet addAction:[UIAlertAction actionWithTitle:@"🔄 Reload Extensions & App State (Giữ Cache)" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
        [self reloadCurrentScreenKeepingCache:^{
            [self showToast:@"Đã kích hoạt lại Scene/Foreground Active (như lúc vừa mở app) để kiểm tra & cập nhật extension."];
        }];
    }]];

    [sheet addAction:[UIAlertAction actionWithTitle:@"🗑 Xóa Cache (Khi lỗi ảnh/mạng)" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
        [self flushCacheAndRefreshUI:^{
            [self showToast:@"Đã xóa cache URLSession & WebView (giữ nguyên Cloudflare cookies)."];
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
