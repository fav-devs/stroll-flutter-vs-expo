import SwiftUI
import UIKit

/// Shows tests one after the other, keeps their results, saves and sends them.
@MainActor
final class Runner: ObservableObject {
    static let shared = Runner()

    @Published private(set) var run: LabRun
    @Published private(set) var running = false
    @Published private(set) var saved = 0
    @Published private(set) var statuses: [String: String] = [:]
    @Published private(set) var now = ""

    /// The run before this one, as the last start of the app wrote it (store.keep).
    let previousRun: String?
    private var greeted = false
    private var stopAsked = false

    private init() {
        run = DeviceFacts.newRun()
        previousRun = UserDefaults.standard.string(forKey: "lab.lastRun")
    }

    // MARK: Start

    /// Called with the first drawn frame.
    func firstFrame() async {
        if greeted { return }
        greeted = true
        await greet()
        saved = await Task.detached { RunStore.countSaved() }.value
    }

    func greet() async {
        guard await Collector.shared.hello(run: run.run) else { return }
        if let lost = UserDefaults.standard.string(forKey: "lab.inside") {
            UserDefaults.standard.removeObject(forKey: "lab.inside")
            await Collector.shared.log("the run before this one ended inside \(lost)")
        }
        let plan = await Collector.shared.plan()
        if plan.auto { await runAll(only: plan.only, skip: plan.skip) }
    }

    // MARK: Many tests

    func runAll(only: [String] = [], skip: [String] = []) async {
        if running { return }
        running = true
        stopAsked = false
        run.done = false
        UIApplication.shared.isIdleTimerDisabled = true
        let list = Catalogue.tests.filter { info in
            if info.byRunner || skip.contains(info.id) || skip.contains(info.group) { return false }
            return only.isEmpty || only.contains(info.id) || only.contains(info.group)
        }
        for info in list {
            if stopAsked { break }
            if info.kind == "hand" {
                if statuses[info.id] == nil {
                    keep([TestResult(id: info.id, status: "skip", how: "none", ms: 0, reason: "needs a person", notes: "",
                                     metrics: [:], samples: [:], frames: [:], frame_source: nil)])
                }
                continue
            }
            now = info.title
            UserDefaults.standard.set(info.id, forKey: "lab.inside")
            let results = await perform(info)
            keep(results)
            await send()
        }
        UserDefaults.standard.removeObject(forKey: "lab.inside")
        now = ""
        run.done = !stopAsked
        await send()
        UIApplication.shared.isIdleTimerDisabled = false
        running = false
    }

    private func perform(_ info: TestInfo) async -> [TestResult] {
        guard let host = topController() else {
            return [failed(info, "no window to show the test in")]
        }
        let page = TestPage(info: info)
        page.onBack = { [weak self, weak page] in
            self?.stopAsked = true
            page?.close()
        }
        await present(page, on: host)
        await Collector.shared.mark(run: run.run, test: info.id, what: "start")
        let ctx = Ctx(info: info, page: page, run: run.run, byHand: false)
        let results = await race(ctx, seconds: 180)
        await Collector.shared.mark(run: run.run, test: info.id, what: "end")
        page.close()
        page.clear()
        await dismiss(host)
        await pause(0.15)
        return results
    }

    /// The test, or a failure when it hangs.
    private func race(_ ctx: Ctx, seconds: Double) async -> [TestResult] {
        let gate = Gate<Bool>()
        let work = Task { @MainActor in
            if let body = Registry.body(ctx.info.id) {
                await ctx.perform(body)
            } else {
                await ctx.perform { _ in throw Stop.unsupported("not written") }
            }
            gate.open(true)
        }
        let finished = await gate.wait(seconds: seconds, otherwise: false)
        if finished { return [ctx.result] + ctx.extras.map { $0.result } }
        work.cancel()
        return [failed(ctx.info, "it did not finish within \(Int(seconds)) s")] + ctx.extras.map { $0.result }
    }

    private func failed(_ info: TestInfo, _ reason: String) -> TestResult {
        TestResult(id: info.id, status: "fail", how: "none", ms: 0, reason: reason, notes: "",
                   metrics: [:], samples: [:], frames: [:], frame_source: nil)
    }

    // MARK: One test, by hand

    func open(_ info: TestInfo) {
        guard !running, let host = topController() else { return }
        running = true
        let page = TestPage(info: info)
        var work: Task<Void, Never>?
        let start: @MainActor () -> Void = { [weak self, weak page] in
            guard let self, let page else { return }
            work = Task { @MainActor in await self.byHand(info, page) }
        }
        page.onAgain = { [weak page] in
            page?.reset()
            start()
        }
        page.onBack = { [weak self, weak page] in
            page?.close()
            host.dismiss(animated: true)
            Task { @MainActor in
                await work?.value
                page?.clear()
                self?.running = false
            }
        }
        host.present(page, animated: true) { start() }
    }

    private func byHand(_ info: TestInfo, _ page: TestPage) async {
        let ctx = Ctx(info: info, page: page, run: run.run, byHand: true)
        guard let body = Registry.body(info.id) else { return }
        await ctx.perform(body)
        if info.kind == "hand" {
            // Nothing is claimed unless the person did something.
            guard ctx.status != nil else { return }
        } else if page.closed {
            return
        }
        let results = [ctx.result] + ctx.extras.map { $0.result }
        keep(results)
        if !page.closed { page.present(results: results) }
        await send()
    }

    // MARK: Keeping

    private func keep(_ results: [TestResult]) {
        for result in results {
            if let index = run.tests.firstIndex(where: { $0.id == result.id }) {
                run.tests[index] = result
            } else {
                run.tests.append(result)
                saved += 1
            }
            statuses[result.id] = result.status
        }
    }

    private func send() async {
        let snapshot = run
        let data: Data? = await Task.detached(priority: .userInitiated) { () -> Data? in
            guard let data = RunStore.encode(snapshot) else { return nil }
            RunStore.write(data, run: snapshot.run)
            return data
        }.value
        guard let data else {
            await Collector.shared.log("the results could not be written as JSON")
            return
        }
        await Collector.shared.results(data)
    }

    func share() {
        guard let host = topController() else { return }
        let own = RunStore.file(run.run)
        let file: URL? = FileManager.default.fileExists(atPath: own.path) ? own : RunStore.newestFile()
        guard let file else { return }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = host.view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: host.view.bounds.midX, y: 80, width: 1, height: 1)
        host.present(sheet, animated: true)
    }

    // MARK: Presenting

    private func topController() -> UIViewController? {
        var top = DeviceFacts.window?.rootViewController
        while let next = top?.presentedViewController, !next.isBeingDismissed { top = next }
        return top
    }

    private func present(_ page: UIViewController, on host: UIViewController) async {
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
            host.present(page, animated: false) { c.resume() }
        }
        page.view.layoutIfNeeded()
        await nextFrame()
    }

    private func dismiss(_ host: UIViewController) async {
        guard host.presentedViewController != nil else { return }
        let gate = Gate<Bool>()
        host.dismiss(animated: false) { gate.open(true) }
        _ = await gate.wait(seconds: 3, otherwise: false)
    }
}
