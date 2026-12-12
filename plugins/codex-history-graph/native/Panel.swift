import AppKit
import WebKit
import Carbon.HIToolbox

private let defaults = UserDefaults.standard
private let codexID = "com.openai.codex"
private let home = Bundle.main.bundleURL.deletingLastPathComponent()
private func dictionary(_ name: String) -> [String: Any]? {
    guard let data = try? Data(contentsOf: home.appendingPathComponent(name)),
          let value = try? JSONSerialization.jsonObject(with: data) else { return nil }
    return value as? [String: Any]
}
final class Panel: NSPanel {
    override var canBecomeKey: Bool { true }
}
final class Controller: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var panel: Panel!
    var view: WKWebView!
    var status: NSStatusItem!
    var hotkey: EventHotKeyRef?
    var request = ""
    var port: Int?
    var wanted = true
    var snapTask: DispatchWorkItem?
    var onlyCodex: Bool { defaults.bool(forKey: "focus") }
    var pinned: Bool { defaults.bool(forKey: "pinned") }

    func applicationDidFinishLaunching(_ notification: Notification) {
        defaults.register(defaults: ["pinned":true,"snap":true])
        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        status.button?.image = NSImage(systemSymbolName:"point.3.connected.trianglepath.dotted",accessibilityDescription:"对话图谱") ?? NSImage(systemSymbolName:"arrow.triangle.branch",accessibilityDescription:"对话图谱")
        status.button?.target = self
        status.button?.action = #selector(statusAction)
        status.button?.sendAction(on: [.leftMouseUp,.rightMouseUp])
        let rect = NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1200,height:800)
        panel = Panel(contentRect:NSRect(x:rect.maxX-356,y:rect.midY-300,width:336,height:min(600,rect.height-48)),styleMask:[.titled,.closable,.resizable,.utilityWindow],backing:.buffered,defer:false)
        panel.title = "对话图谱"
        panel.titleVisibility = .hidden
        panel.titlebarAppearsTransparent = true
        panel.isReleasedWhenClosed = false
        panel.hidesOnDeactivate = false
        panel.isFloatingPanel = true
        panel.collectionBehavior = [.canJoinAllSpaces,.fullScreenAuxiliary]
        panel.minSize = NSSize(width:234,height:260)
        panel.setFrameAutosaveName("HistoryGraph03")
        panel.delegate = self
        let config = WKWebViewConfiguration()
        config.userContentController.add(self,name:"historyPanel")
        view = WKWebView(frame:.zero,configuration:config)
        view.navigationDelegate = self
        panel.contentView = view
        NSWorkspace.shared.notificationCenter.addObserver(self,selector:#selector(focusChanged),name:NSWorkspace.didActivateApplicationNotification,object:nil)
        installShortcut()
        show()
    }
    func installShortcut() {
        var type = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _,_,_ in
            DispatchQueue.main.async { (NSApp.delegate as? Controller)?.toggle() }
            return noErr
        },1,&type,nil,nil)
        let id = EventHotKeyID(signature:0x48475250,id:1)
        let result = RegisterEventHotKey(UInt32(kVK_ANSI_G),UInt32(cmdKey | optionKey),id,GetApplicationEventTarget(),0,&hotkey)
        status.button?.toolTip = result == noErr ? "对话图谱  ⌥⌘G · 右键设置" : "对话图谱 · 快捷键被占用，右键设置"
    }
    func loadRequest() {
        guard let server = dictionary("server.json"),let raw = server["url"] as? String,
              var url = URLComponents(string:raw),url.scheme=="http",url.host=="127.0.0.1",url.port != nil else {return}
        let data = dictionary("panel.json") ?? [:]
        let stamp = (data["stamp"] as? String ?? "") + raw
        if request == stamp { return }
        request = stamp
        port = url.port
        url.queryItems = ["thread","node","scope"].compactMap { key in
            guard let text = data[key] as? String else {return nil}
            return URLQueryItem(name:key,value:text)
        }
        if let target = url.url { view.load(URLRequest(url:target)) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,decisionHandler: @escaping (WKNavigationActionPolicy)->Void) {
        let url = action.request.url
        decisionHandler(url?.scheme=="http" && url?.host=="127.0.0.1" && url?.port==port && action.targetFrame?.isMainFrame==true ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { request = ""; loadRequest() }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {show();return true}
    func windowShouldClose(_ sender:NSWindow)->Bool {hide();return false}
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {false}
    func show(){
        wanted = true
        loadRequest()
        panel.level = pinned ? .floating : .normal
        panel.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        update()
    }
    @objc func hide(){wanted=false;panel.orderOut(nil)}
    @objc func toggle(){if panel.isVisible {hide()}else{show()}}
    @objc func focusChanged(){
        guard onlyCodex && wanted else {return}
        let front = NSWorkspace.shared.frontmostApplication?.bundleIdentifier
        if front==codexID || front==Bundle.main.bundleIdentifier {panel.orderFront(nil)}else{panel.orderOut(nil)}
    }
    @objc func statusAction(){
        if NSApp.currentEvent?.type != .rightMouseUp {toggle();return}
        let menu = NSMenu()
        let items = [("显示或隐藏图谱",#selector(toggle),false),("始终置顶",#selector(pin),pinned),("仅在 Codex 前台显示",#selector(focus),onlyCodex),("贴近窗口时吸附",#selector(snap),defaults.bool(forKey:"snap")),("退出悬浮窗",#selector(quit),false)]
        for (title,action,on) in items {
            let item=menu.addItem(withTitle:title,action:action,keyEquivalent:"")
            item.target=self;item.state=on ? .on : .off
        }
        status.menu=menu;status.button?.performClick(nil);status.menu=nil
    }
    @objc func pin(){defaults.set(!pinned,forKey:"pinned");panel.level=pinned ? .floating : .normal;update()}
    @objc func focus(){defaults.set(!onlyCodex,forKey:"focus");focusChanged();update()}
    @objc func snap(){defaults.set(!defaults.bool(forKey:"snap"),forKey:"snap");update()}
    @objc func quit(){NSApp.terminate(nil)}
    func windowDidMove(_ notification: Notification) {
        snapTask?.cancel()
        if !defaults.bool(forKey:"snap") {return}
        let task=DispatchWorkItem { [weak self] in self?.align() }
        snapTask=task; DispatchQueue.main.asyncAfter(deadline:.now()+0.21,execute:task)
    }
    func align(){
        guard panel.isVisible, let screen=panel.screen?.visibleFrame else{return}
        let frame=panel.frame
        var targets=[screen.minX+6,screen.maxX-frame.width-6]
        if let pid=NSRunningApplication.runningApplications(withBundleIdentifier:codexID).first?.processIdentifier,
           let windows=CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],kCGNullWindowID) as? [[String:Any]] {
            for win in windows where win[kCGWindowOwnerPID as String] as? Int32 == pid && win[kCGWindowLayer as String] as? Int == 0 {
                guard let bounds=win[kCGWindowBounds as String] as? [String:CGFloat],let x=bounds["X"],let width=bounds["Width"],width>400 else{continue}
                targets += [x-frame.width-6,x+width+6]
            }
        }
        if let x=targets.filter({$0>=screen.minX && $0+frame.width<=screen.maxX}).min(by:{abs($0-frame.minX)<abs($1-frame.minX)}),
           abs(x-frame.minX)<16 && abs(x-frame.minX)>0.9 {panel.setFrameOrigin(NSPoint(x:x,y:frame.minY))}
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host=="127.0.0.1",message.frameInfo.securityOrigin.port==port else{return}
        switch message.body as? String {
        case "pin":pin()
        case "focus":focus()
        case "snap":snap()
        case "hide":hide()
        case "quit":quit()
        case "ready":update()
        default:break
        }
    }
    func update(){
        let state=["pin":pinned,"focus":onlyCodex,"snap":defaults.bool(forKey:"snap"),"shortcut":hotkey != nil]
        if let data=try? JSONSerialization.data(withJSONObject:state),let json=String(data:data,encoding:.utf8){
            view.evaluateJavaScript("window.panelOptions="+json)
        }
    }
}
let app=NSApplication.shared
let main=Controller()
app.delegate=main
app.setActivationPolicy(.accessory)
app.run()
