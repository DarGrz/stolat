// Koncert Życzeń streamer as a Mac app: one button starts and stops the 24/7 YouTube live
// stream (workers/concert-streamer, bundled inside the app). Needs Node and FFmpeg
// (brew install node ffmpeg). Build: ./build.sh
import Cocoa
import IOKit.pwr_mgt

let panelURL = URL(string: "https://www.stolatci.pl/admin/koncert")!
let studioURL = URL(string: "https://studio.youtube.com")!
let keyNames = ["YOUTUBE_STREAM_KEY", "YOUTUBE_VERTICAL_STREAM_KEY", "CONCERT_TOKEN"]

/// Keys live in a private file of the app (like .env.local); the first time they are taken
/// from the project's .env.local if it is on this Mac.
enum Keys {
  static var file: URL {
    let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("Koncert Streamer", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    return dir.appendingPathComponent("keys.env")
  }

  static func parse(_ text: String) -> [String: String] {
    var out: [String: String] = [:]
    for line in text.split(separator: "\n") {
      guard let eq = line.firstIndex(of: "="), !line.hasPrefix("#") else { continue }
      let name = line[..<eq].trimmingCharacters(in: .whitespaces)
      var value = line[line.index(after: eq)...].trimmingCharacters(in: .whitespaces)
      if value.hasPrefix("\"") && value.hasSuffix("\"") && value.count >= 2 { value = String(value.dropFirst().dropLast()) }
      // Also accepted: YOUTUBE_STREAM_KEY_PION (the vertical key under its .env.local name).
      let key = name == "YOUTUBE_STREAM_KEY_PION" ? "YOUTUBE_VERTICAL_STREAM_KEY" : name
      if keyNames.contains(key) { out[key] = value }
    }
    return out
  }

  /// The app's own keys; a key never set there is taken from the project's .env.local if it is on this Mac
  /// (a field cleared in Klucze stays empty, so the vertical stream can be switched off).
  static func load() -> [String: String] {
    var keys = (try? String(contentsOf: file, encoding: .utf8)).map(parse) ?? [:]
    let project = Bundle.main.object(forInfoDictionaryKey: "KoncertProjectEnv") as? String ?? ""
    if let text = try? String(contentsOfFile: project, encoding: .utf8) {
      let found = parse(text)
      let missing = found.filter { keys[$0.key] == nil }  // an emptied field stays off
      if !missing.isEmpty {
        keys.merge(missing) { _, new in new }
        save(keys)
      }
    }
    return keys
  }

  static func save(_ keys: [String: String]) {
    let text = keyNames.compactMap { name in keys[name].map { "\(name)=\($0)" } }.joined(separator: "\n") + "\n"
    FileManager.default.createFile(atPath: file.path, contents: text.data(using: .utf8), attributes: [.posixPermissions: 0o600])
  }
}

func findTool(_ name: String) -> String? {
  let paths = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"] + (ProcessInfo.processInfo.environment["PATH"] ?? "").split(separator: ":").map(String.init)
  return paths.map { "\($0)/\(name)" }.first { FileManager.default.isExecutableFile(atPath: $0) }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
  var window: NSWindow!
  let statusDot = NSTextField(labelWithString: "●")
  let statusLabel = NSTextField(labelWithString: "Wyłączony")
  let nowLabel = NSTextField(wrappingLabelWithString: "")
  let button = NSButton(title: "", target: nil, action: nil)
  let awake = NSButton(checkboxWithTitle: "Nie usypiaj Maca podczas nadawania", target: nil, action: nil)
  let logView = NSTextView()
  var process: Process?
  /// The user wants it on: an unexpected exit restarts it.
  var wanted = false
  var sleepAssertion: IOPMAssertionID = 0
  var startedAt: Date?
  /// The second, vertical stream (phones) is on too.
  var vertical = false
  var timer: Timer?

  func applicationDidFinishLaunching(_ notification: Notification) {
    buildMenu()
    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 620, height: 520),
                      styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    window.title = "Koncert Życzeń — streamer"
    window.minSize = NSSize(width: 480, height: 400)
    window.delegate = self
    window.contentView = buildContent()
    window.center()
    window.setFrameAutosaveName("KoncertStreamerMain")
    window.makeKeyAndOrderFront(nil)
    update()
    timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.updateClock() }
  }

  func buildContent() -> NSView {
    statusDot.font = .systemFont(ofSize: 30)
    statusLabel.font = .boldSystemFont(ofSize: 26)
    nowLabel.font = .systemFont(ofSize: 15)
    nowLabel.textColor = .secondaryLabelColor
    button.bezelStyle = .rounded
    button.controlSize = .large
    button.font = .boldSystemFont(ofSize: 17)
    button.keyEquivalent = "\r"
    button.target = self
    button.action = #selector(toggle(_:))
    awake.target = self
    awake.action = #selector(awakeChanged(_:))
    awake.state = UserDefaults.standard.bool(forKey: "keepAwake") ? .on : .off

    let header = NSStackView(views: [statusDot, statusLabel])
    header.spacing = 8
    let info = NSTextField(wrappingLabelWithString:
      "Streamer składa transmisję z filmów klientów i wysyła ją na YouTube. Transmisja trwa tylko wtedy, gdy ten przycisk jest włączony, Mac nie śpi i jest internet (ok. 3 Mb/s wysyłania).")
    info.font = .systemFont(ofSize: 12)
    info.textColor = .secondaryLabelColor
    let links = NSStackView(views: [
      linkButton("Panel → Koncert (pauza, pomijanie)", #selector(openPanel(_:))),
      linkButton("YouTube Studio", #selector(openStudio(_:))),
      linkButton("Klucze…", #selector(editKeys(_:))),
    ])
    links.spacing = 12

    logView.isEditable = false
    logView.font = .monospacedSystemFont(ofSize: 11, weight: .regular)
    logView.textContainerInset = NSSize(width: 6, height: 6)
    let scroll = NSScrollView()
    scroll.documentView = logView
    scroll.hasVerticalScroller = true
    scroll.borderType = .bezelBorder
    logView.autoresizingMask = [.width]
    logView.isVerticallyResizable = true
    scroll.translatesAutoresizingMaskIntoConstraints = false

    let stack = NSStackView(views: [header, nowLabel, button, awake, info, links, scroll])
    stack.orientation = .vertical
    stack.alignment = .leading
    stack.spacing = 12
    stack.edgeInsets = NSEdgeInsets(top: 20, left: 20, bottom: 20, right: 20)
    stack.setCustomSpacing(18, after: nowLabel)
    NSLayoutConstraint.activate([
      button.widthAnchor.constraint(greaterThanOrEqualToConstant: 280),
      scroll.widthAnchor.constraint(equalTo: stack.widthAnchor, constant: -40),
      scroll.heightAnchor.constraint(greaterThanOrEqualToConstant: 140),
      nowLabel.widthAnchor.constraint(equalTo: stack.widthAnchor, constant: -40),
      info.widthAnchor.constraint(equalTo: stack.widthAnchor, constant: -40),
    ])
    return stack
  }

  func linkButton(_ title: String, _ action: Selector) -> NSButton {
    let b = NSButton(title: title, target: self, action: action)
    b.bezelStyle = .inline
    return b
  }

  // MARK: state

  var running: Bool { process?.isRunning == true }

  func update() {
    if running {
      statusDot.textColor = startedAt == nil ? .systemOrange : .systemRed
      statusLabel.stringValue = startedAt == nil ? "Uruchamiam…" : "NADAJE NA ŻYWO\(vertical ? " · poziom + pion" : "")"
      button.title = "■  Zakończ nadawanie"
    } else {
      statusDot.textColor = .tertiaryLabelColor
      statusLabel.stringValue = wanted ? "Wznawiam…" : "Wyłączony"
      button.title = "▶  Rozpocznij nadawanie"
      if !wanted { nowLabel.stringValue = "Transmisja na YouTube nie idzie." }
    }
    NSApp.dockTile.badgeLabel = running ? "LIVE" : nil
    updateAwake()
  }

  func updateClock() {
    guard running, let startedAt else { return }
    let s = Int(Date().timeIntervalSince(startedAt))
    statusLabel.stringValue = String(format: "NADAJE NA ŻYWO · %d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) + (vertical ? " · poziom + pion" : "")
  }

  func updateAwake() {
    let want = running && awake.state == .on
    if want && sleepAssertion == 0 {
      IOPMAssertionCreateWithName(kIOPMAssertionTypePreventUserIdleSystemSleep as CFString,
                                  IOPMAssertionLevel(kIOPMAssertionLevelOn), "Koncert Życzeń nadaje na YouTube" as CFString, &sleepAssertion)
    } else if !want && sleepAssertion != 0 {
      IOPMAssertionRelease(sleepAssertion)
      sleepAssertion = 0
    }
  }

  @objc func awakeChanged(_ sender: Any?) {
    UserDefaults.standard.set(awake.state == .on, forKey: "keepAwake")
    updateAwake()
  }

  func log(_ line: String) {
    let storage = logView.textStorage!
    storage.append(NSAttributedString(string: line + "\n", attributes: [.font: logView.font!, .foregroundColor: NSColor.labelColor]))
    if storage.length > 60_000 { storage.deleteCharacters(in: NSRange(location: 0, length: storage.length - 40_000)) }
    logView.scrollToEndOfDocument(nil)
  }

  /// Reads the streamer's log lines ("… [koncert] gra: Dla Zosi — tytuł") into the status.
  func handle(_ line: String) {
    log(line)
    guard let range = line.range(of: "[koncert] ") else { return }
    let message = String(line[range.upperBound...])
    if message.hasPrefix("nadawanie na YouTube rozpoczęte") { startedAt = startedAt ?? Date() }
    if message.hasPrefix("pion: nadawanie") { vertical = true }
    if message.hasPrefix("gra: ") { nowLabel.stringValue = "Teraz gra: " + message.dropFirst(5) }
    if message.hasPrefix("pauza") { nowLabel.stringValue = "⏸ Pauza z panelu — na transmisji plansza przerwy" }
    if message.hasPrefix("połączenie zakończone") { nowLabel.stringValue = "Połączenie z YouTube zerwane — łączę ponownie…" }
    update()
  }

  // MARK: start / stop

  @objc func toggle(_ sender: Any?) {
    if running || wanted { stop() } else { start() }
  }

  func start() {
    guard let node = findTool("node") else { return fail("Brak Node.js. Zainstaluj w Terminalu: brew install node") }
    guard let ffmpeg = findTool("ffmpeg") else { return fail("Brak FFmpeg. Zainstaluj w Terminalu: brew install ffmpeg") }
    let keys = Keys.load()
    guard let streamKey = keys["YOUTUBE_STREAM_KEY"], !streamKey.isEmpty,
          let token = keys["CONCERT_TOKEN"], !token.isEmpty else {
      editKeys(nil)
      return
    }
    guard let dir = Bundle.main.resourceURL?.appendingPathComponent("streamer") else { return }
    let proc = Process()
    proc.executableURL = URL(fileURLWithPath: node)
    proc.arguments = ["streamer.mjs"]
    proc.currentDirectoryURL = dir
    var env = ProcessInfo.processInfo.environment
    env["PATH"] = [URL(fileURLWithPath: ffmpeg).deletingLastPathComponent().path, URL(fileURLWithPath: node).deletingLastPathComponent().path,
                   env["PATH"] ?? "/usr/bin:/bin"].joined(separator: ":")
    env["YOUTUBE_STREAM_KEY"] = streamKey
    env["CONCERT_TOKEN"] = token
    if let vertical = keys["YOUTUBE_VERTICAL_STREAM_KEY"], !vertical.isEmpty { env["YOUTUBE_VERTICAL_STREAM_KEY"] = vertical }
    env["CONCERT_API"] = "https://www.stolatci.pl"
    proc.environment = env
    let pipe = Pipe()
    proc.standardOutput = pipe
    proc.standardError = pipe
    var buffer = Data()
    pipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
      let data = handle.availableData
      guard !data.isEmpty else { return }
      buffer.append(data)
      while let nl = buffer.firstIndex(of: 10) {
        let line = String(decoding: buffer[buffer.startIndex..<nl], as: UTF8.self)
        buffer.removeSubrange(buffer.startIndex...nl)
        DispatchQueue.main.async { self?.handle(line) }
      }
    }
    proc.terminationHandler = { [weak self] p in
      DispatchQueue.main.async { self?.ended(p.terminationStatus) }
    }
    do {
      try proc.run()
    } catch {
      return fail("Nie udało się uruchomić streamera: \(error.localizedDescription)")
    }
    process = proc
    wanted = true
    startedAt = nil
    nowLabel.stringValue = "Łączę się z YouTube…"
    log("— start \(Date().formatted(date: .omitted, time: .standard)) —")
    update()
  }

  func stop(then done: (() -> Void)? = nil) {
    wanted = false
    guard let proc = process, proc.isRunning else { update(); done?(); return }
    statusLabel.stringValue = "Kończę…"
    proc.interrupt()  // Ctrl+C: the streamer closes the stream cleanly
    DispatchQueue.main.asyncAfter(deadline: .now() + 20) { if proc.isRunning { proc.terminate() } }
    stopDone = done
  }
  var stopDone: (() -> Void)?

  func ended(_ status: Int32) {
    process = nil
    startedAt = nil
    vertical = false
    log("— streamer zakończony (kod \(status)) —")
    // Code 3: the switch-off timer from Admin → Koncert ended the stream; it stays off.
    if status == 3 {
      wanted = false
      log("Wyłączony timerem z panelu (Admin → Koncert).")
    }
    if wanted {
      nowLabel.stringValue = "Streamer się zatrzymał — uruchamiam ponownie za 10 s…"
      DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in
        if let self, self.wanted, !self.running { self.start() }
      }
    }
    update()
    stopDone?()
    stopDone = nil
  }

  func fail(_ message: String) {
    let alert = NSAlert()
    alert.messageText = message
    alert.beginSheetModal(for: window)
  }

  // MARK: keys

  @objc func editKeys(_ sender: Any?) {
    let keys = Keys.load()
    let alert = NSAlert()
    alert.messageText = "Klucze transmisji"
    alert.informativeText = "Klucz transmisji poziomej z YouTube Studio, klucz drugiej transmisji (pionowej, na telefony; można zostawić pusty) i CONCERT_TOKEN (ten sam co na Vercelu). Zostają tylko na tym Macu."
    let streamField = NSSecureTextField(frame: NSRect(x: 0, y: 60, width: 340, height: 24))
    streamField.placeholderString = "YOUTUBE_STREAM_KEY"
    streamField.stringValue = keys["YOUTUBE_STREAM_KEY"] ?? ""
    let verticalField = NSSecureTextField(frame: NSRect(x: 0, y: 30, width: 340, height: 24))
    verticalField.placeholderString = "Klucz pionowy (telefony) — opcjonalnie"
    verticalField.stringValue = keys["YOUTUBE_VERTICAL_STREAM_KEY"] ?? ""
    let tokenField = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 340, height: 24))
    tokenField.placeholderString = "CONCERT_TOKEN"
    tokenField.stringValue = keys["CONCERT_TOKEN"] ?? ""
    let box = NSView(frame: NSRect(x: 0, y: 0, width: 340, height: 84))
    box.addSubview(streamField)
    box.addSubview(verticalField)
    box.addSubview(tokenField)
    alert.accessoryView = box
    alert.addButton(withTitle: "Zapisz")
    alert.addButton(withTitle: "Anuluj")
    alert.beginSheetModal(for: window) { response in
      guard response == .alertFirstButtonReturn else { return }
      Keys.save(["YOUTUBE_STREAM_KEY": streamField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines),
                 "YOUTUBE_VERTICAL_STREAM_KEY": verticalField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines),
                 "CONCERT_TOKEN": tokenField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)])
    }
  }

  @objc func openPanel(_ sender: Any?) { NSWorkspace.shared.open(panelURL) }
  @objc func openStudio(_ sender: Any?) { NSWorkspace.shared.open(studioURL) }

  // MARK: window and quit

  func windowShouldClose(_ sender: NSWindow) -> Bool {
    if running { sender.orderOut(nil); return false }  // keeps streaming; ⌘Q asks first
    return true
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { !running }

  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
    window.makeKeyAndOrderFront(nil)
    return true
  }

  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    guard running else { return .terminateNow }
    let alert = NSAlert()
    alert.messageText = "Zakończyć transmisję?"
    alert.informativeText = "Transmisja na YouTube się zatrzyma."
    alert.addButton(withTitle: "Zakończ transmisję")
    alert.addButton(withTitle: "Anuluj")
    guard alert.runModal() == .alertFirstButtonReturn else { return .terminateCancel }
    stop { NSApp.reply(toApplicationShouldTerminate: true) }
    return .terminateLater
  }

  func buildMenu() {
    let main = NSMenu()
    let appItem = NSMenuItem()
    let appMenu = NSMenu()
    appMenu.addItem(withTitle: "Klucze…", action: #selector(editKeys(_:)), keyEquivalent: ",")
    appMenu.addItem(.separator())
    appMenu.addItem(withTitle: "Ukryj", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    appMenu.addItem(withTitle: "Zakończ", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    appItem.submenu = appMenu
    main.addItem(appItem)
    let editItem = NSMenuItem()
    let editMenu = NSMenu(title: "Edycja")
    editMenu.addItem(withTitle: "Wytnij", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    editMenu.addItem(withTitle: "Kopiuj", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    editMenu.addItem(withTitle: "Wklej", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    editMenu.addItem(withTitle: "Zaznacz wszystko", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    editItem.submenu = editMenu
    main.addItem(editItem)
    let windowItem = NSMenuItem()
    let windowMenu = NSMenu(title: "Okno")
    windowMenu.addItem(withTitle: "Zamknij okno", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    windowMenu.addItem(withTitle: "Minimalizuj", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
    windowItem.submenu = windowMenu
    main.addItem(windowItem)
    NSApp.mainMenu = main
  }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
