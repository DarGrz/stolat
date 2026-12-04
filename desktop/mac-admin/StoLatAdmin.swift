// StoLatCi.pl Admin: the admin panel (https://www.stolatci.pl/admin) in its own Mac window,
// with a notification and a Dock badge for every new paid customer order.
// Build: ./build.sh (needs only the Xcode Command Line Tools).
import Cocoa
import UserNotifications
import WebKit

let site = URL(string: "https://www.stolatci.pl")!
let pollSeconds: TimeInterval = 60

struct Section { let title: String; let path: String; let key: String }
let sections = [
  Section(title: "Zamówienia", path: "/admin", key: "1"),
  Section(title: "Nowy film", path: "/admin/nowy-film", key: "2"),
  Section(title: "Seria filmów", path: "/admin/seria", key: "3"),
  Section(title: "Koncert", path: "/admin/koncert", key: "4"),
  Section(title: "Odwiedziny", path: "/admin/odwiedziny", key: "5"),
  Section(title: "YouTube", path: "/admin/youtube", key: "6"),
  Section(title: "Konfiguracja AI", path: "/admin/ai-config", key: "7"),
]

// Runs in the page (it carries the admin cookie). A 401 renews the session once, then retries.
let checkScript = """
const get = () => fetch('/api/admin/dashboard', { cache: 'no-store' });
let res = await get();
if (res.status === 401) {
  const renewed = await fetch('/api/admin/refresh', { method: 'POST' });
  if (!renewed.ok) return { status: 401 };
  res = await get();
}
if (!res.ok) return { status: res.status };
const data = await res.json();
return { status: 200, orders: (data.orders || [])
  .filter((o) => o.paymentStatus === 'paid' && !o.createdByAdmin)
  .map((o) => ({ id: o.id, name: o.recipientName || '', occasion: o.occasion || '', amount: o.amountGrosze || 0 })) };
"""

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate,
  UNUserNotificationCenterDelegate {
  var window: NSWindow!
  var webView: WKWebView!
  var titleObservation: NSKeyValueObservation?
  let defaults = UserDefaults.standard
  var unseen = 0 { didSet { NSApp.dockTile.badgeLabel = unseen > 0 ? String(unseen) : nil } }

  func applicationDidFinishLaunching(_ notification: Notification) {
    buildMenu()
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .default()  // keeps the login between launches
    webView = WKWebView(frame: .zero, configuration: config)
    webView.navigationDelegate = self
    webView.uiDelegate = self
    webView.allowsBackForwardNavigationGestures = true
    webView.allowsMagnification = true

    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
                      styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    window.title = "StoLatCi.pl Admin"
    window.minSize = NSSize(width: 420, height: 400)
    window.contentView = webView
    window.center()
    window.setFrameAutosaveName("StoLatAdminMain")
    window.delegate = self
    window.makeKeyAndOrderFront(nil)
    titleObservation = webView.observe(\.title) { [weak self] view, _ in
      if let title = view.title, !title.isEmpty { self?.window.title = title }
    }
    open(path: "/admin")

    let center = UNUserNotificationCenter.current()
    center.delegate = self
    center.requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
    Timer.scheduledTimer(withTimeInterval: pollSeconds, repeats: true) { [weak self] _ in self?.checkOrders() }
  }

  // Closing the window only hides it: the app keeps watching for orders until ⌘Q.
  func windowShouldClose(_ sender: NSWindow) -> Bool { sender.orderOut(nil); return false }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool { showWindow(); return true }
  func applicationDidBecomeActive(_ notification: Notification) { unseen = 0 }

  func showWindow() {
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
    unseen = 0
  }

  func open(path: String) {
    webView.load(URLRequest(url: URL(string: path, relativeTo: site)!))
  }

  // MARK: new orders

  func checkOrders() {
    guard webView.url?.host == site.host, !webView.isLoading else { return }
    webView.callAsyncJavaScript(checkScript, arguments: [:], in: nil, in: .defaultClient) { [weak self] result in
      guard let self, case .success(let value) = result, let reply = value as? [String: Any] else { return }
      let status = (reply["status"] as? NSNumber)?.intValue ?? 0
      if status == 401 {
        if self.webView.url?.path != "/admin/login" { self.open(path: "/admin/login") }
        return
      }
      guard status == 200, let orders = reply["orders"] as? [[String: Any]] else { return }
      self.handle(orders)
    }
  }

  func handle(_ orders: [[String: Any]]) {
    let ids = orders.compactMap { $0["id"] as? String }
    let known = defaults.stringArray(forKey: "knownPaidOrders")
    defaults.set(ids, forKey: "knownPaidOrders")
    guard let known else { return }  // first run: everything already paid counts as seen
    let seen = Set(known)
    let fresh = orders.filter { !seen.contains($0["id"] as? String ?? "") }
    guard !fresh.isEmpty else { return }
    if !NSApp.isActive { unseen += fresh.count }
    for order in fresh.reversed() { notify(order) }
    if webView.url?.path == "/admin" { webView.reload() }
  }

  func notify(_ order: [String: Any]) {
    let content = UNMutableNotificationContent()
    let name = order["name"] as? String ?? ""
    let occasion = order["occasion"] as? String ?? ""
    let amount = (order["amount"] as? NSNumber)?.doubleValue ?? 0
    let price = String(format: "%.2f zł", amount / 100).replacingOccurrences(of: ".", with: ",")
    content.title = "Nowe zamówienie"
    content.body = [name, occasion, price].filter { !$0.isEmpty }.joined(separator: " · ")
    content.sound = .default
    let id = order["id"] as? String ?? UUID().uuidString
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: nil))
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                              withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
    done([.banner, .sound, .list])
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                              withCompletionHandler done: @escaping () -> Void) {
    DispatchQueue.main.async {
      self.showWindow()
      self.open(path: "/admin")
    }
    done()
  }

  // MARK: links

  func isPanel(_ url: URL?) -> Bool {
    guard let url else { return false }
    return url.host == site.host || url.scheme == "about" || url.scheme == "blob" || url.scheme == "data"
  }

  // Our pages stay in the window; YouTube, Facebook, films and the like open in the browser.
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
               decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    if action.targetFrame?.isMainFrame != false, let url = action.request.url, !isPanel(url) {
      NSWorkspace.shared.open(url)
      return decisionHandler(.cancel)
    }
    decisionHandler(.allow)
  }

  // target="_blank": our pages in the window, anything else in the browser.
  func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
               for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
    if let url = action.request.url {
      if isPanel(url) { webView.load(action.request) } else { NSWorkspace.shared.open(url) }
    }
    return nil
  }

  func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
               initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
    let alert = NSAlert()
    alert.messageText = message
    alert.beginSheetModal(for: window) { _ in completionHandler() }
  }

  func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
               initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
    let alert = NSAlert()
    alert.messageText = message
    alert.addButton(withTitle: "OK")
    alert.addButton(withTitle: "Anuluj")
    alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
  }

  func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
               initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
    let alert = NSAlert()
    alert.messageText = prompt
    let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
    field.stringValue = defaultText ?? ""
    alert.accessoryView = field
    alert.addButton(withTitle: "OK")
    alert.addButton(withTitle: "Anuluj")
    alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn ? field.stringValue : nil) }
  }

  // File inputs (e.g. uploading a picture in the panel).
  func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
               initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = parameters.allowsMultipleSelection
    panel.canChooseDirectories = parameters.allowsDirectories
    panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
  }

  // MARK: menu

  @objc func openSection(_ sender: NSMenuItem) { showWindow(); open(path: sender.representedObject as? String ?? "/admin") }
  @objc func reload(_ sender: Any?) { webView.reload() }
  @objc func goBack(_ sender: Any?) { webView.goBack() }
  @objc func goForward(_ sender: Any?) { webView.goForward() }
  @objc func openInBrowser(_ sender: Any?) { NSWorkspace.shared.open(webView.url ?? site) }
  @objc func checkNow(_ sender: Any?) { checkOrders() }
  @objc func zoomIn(_ sender: Any?) { webView.pageZoom = min(webView.pageZoom + 0.1, 2) }
  @objc func zoomOut(_ sender: Any?) { webView.pageZoom = max(webView.pageZoom - 0.1, 0.5) }
  @objc func zoomReset(_ sender: Any?) { webView.pageZoom = 1 }

  func buildMenu() {
    let main = NSMenu()
    func submenu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
      let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
      let menu = NSMenu(title: title)
      items.forEach(menu.addItem)
      item.submenu = menu
      main.addItem(item)
      return menu
    }
    func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
      let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
      item.keyEquivalentModifierMask = mods
      return item
    }
    let name = "StoLatCi.pl Admin"
    _ = submenu(name, [
      item("O aplikacji \(name)", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
      .separator(),
      item("Ukryj \(name)", #selector(NSApplication.hide(_:)), "h"),
      item("Ukryj pozostałe", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
      item("Pokaż wszystkie", #selector(NSApplication.unhideAllApplications(_:))),
      .separator(),
      item("Zakończ \(name)", #selector(NSApplication.terminate(_:)), "q"),
    ])
    _ = submenu("Edycja", [
      item("Cofnij", Selector(("undo:")), "z"),
      item("Przywróć", Selector(("redo:")), "z", [.command, .shift]),
      .separator(),
      item("Wytnij", #selector(NSText.cut(_:)), "x"),
      item("Kopiuj", #selector(NSText.copy(_:)), "c"),
      item("Wklej", #selector(NSText.paste(_:)), "v"),
      item("Zaznacz wszystko", #selector(NSText.selectAll(_:)), "a"),
    ])
    _ = submenu("Panel", sections.map { section in
      let entry = item(section.title, #selector(openSection(_:)), section.key)
      entry.representedObject = section.path
      return entry
    } + [
      .separator(),
      item("Sprawdź nowe zamówienia", #selector(checkNow(_:)), "n", [.command, .shift]),
      item("Otwórz w przeglądarce", #selector(openInBrowser(_:)), "o", [.command, .shift]),
    ])
    _ = submenu("Widok", [
      item("Odśwież", #selector(reload(_:)), "r"),
      item("Wstecz", #selector(goBack(_:)), "["),
      item("Dalej", #selector(goForward(_:)), "]"),
      .separator(),
      item("Powiększ", #selector(zoomIn(_:)), "+"),
      item("Pomniejsz", #selector(zoomOut(_:)), "-"),
      item("Rzeczywisty rozmiar", #selector(zoomReset(_:)), "0"),
    ])
    let windowMenu = submenu("Okno", [
      item("Zamknij okno", #selector(NSWindow.performClose(_:)), "w"),
      item("Minimalizuj", #selector(NSWindow.performMiniaturize(_:)), "m"),
      item("Pokaż panel", #selector(showPanel(_:)), "0", [.command, .option]),
    ])
    NSApp.windowsMenu = windowMenu
    NSApp.mainMenu = main
  }

  @objc func showPanel(_ sender: Any?) { showWindow() }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
