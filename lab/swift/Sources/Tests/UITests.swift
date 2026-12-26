import SwiftUI
import UIKit

@MainActor
enum UITests {
    /// Most components only need to be shown.
    static func plain<V: View>(_ make: @escaping @MainActor () -> V, note: String = "SwiftUI", full: Bool = false, wait: Double = 0.6) -> TestBody {
        return { c in
            c.note(note)
            if full { c.page.fullScreen(true) }
            c.show(make())
            await c.settle(wait)
            await c.shot("show", whole: full)
        }
    }

    static func keyboard(_ c: Ctx) async throws {
        c.note("SwiftUI TextField, moved by SwiftUI's own keyboard avoidance. focus_ms runs from the focus to keyboardDidShow")
        let board = Switchboard()
        var field = CGRect.zero
        c.show(KeyboardPage(board: board) { field = $0 })
        await c.settle(0.6)
        await c.shot("before", whole: true)
        let shown = Gate<CGRect?>()
        let center = NotificationCenter.default
        let token = center.addObserver(forName: UIResponder.keyboardDidShowNotification, object: nil, queue: .main) { note in
            let frame = (note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
            Task { @MainActor in shown.open(frame) }
        }
        let start = clockNow()
        board.open = true
        let keyboard = await shown.wait(seconds: 5, otherwise: nil)
        let time = milliseconds(since: start)
        center.removeObserver(token)
        await c.settle(0.4)
        let lifted = field
        await c.shot("open", whole: true)
        await c.linger()
        board.open = false
        await c.settle(0.4)
        guard let keyboard else { throw Stop.fail("no keyboard came within 5 s; a hardware keyboard may be connected") }
        c.metric("focus_ms", time)
        if keyboard.height < 100 { c.note("only a \(Int(keyboard.height)) point bar came; a hardware keyboard may be connected") }
        if lifted.maxY > keyboard.minY + 1 { throw Stop.fail("the keyboard covers the field") }
    }

    static func menu(_ c: Ctx) async throws {
        c.note("SwiftUI Menu and contextMenu; the open one is a UIButton menu, since only that can be opened by code")
        c.show(MenusPage())
        let flag = UIAction(title: "Flag", image: UIImage(systemName: "flag")) { _ in }
        let work = UIAction(title: "Work") { _ in }
        let home = UIAction(title: "Home") { _ in }
        let sub = UIMenu(title: "Move to", image: UIImage(systemName: "folder"), children: [work, home])
        let delete = UIAction(title: "Delete", image: UIImage(systemName: "trash"), attributes: .destructive) { _ in }
        var style = UIButton.Configuration.bordered()
        style.title = "UIKit menu"
        let button = UIButton(configuration: style)
        button.menu = UIMenu(children: [flag, sub, delete])
        button.showsMenuAsPrimaryAction = true
        button.frame = CGRect(x: c.size.width / 2 - 80, y: 290, width: 160, height: 44)
        c.stage.addSubview(button)
        await c.settle(0.5)
        if #available(iOS 17.4, *) {
            button.performPrimaryAction()
            await c.settle(0.8)
            await c.shot("show", whole: true)
            await c.linger()
            button.contextMenuInteraction?.dismissMenu()
            await c.settle(0.5)
        } else {
            c.note("opening by code needs iOS 17.4")
            await c.shot("show", whole: true)
        }
    }

    /// Opens something by code, takes its picture and closes it.
    private static func opened<V: View>(_ c: Ctx, _ page: (Switchboard) -> V) async {
        let board = Switchboard()
        c.show(page(board))
        await c.settle(0.5)
        board.open = true
        await c.settle(0.9)
        await c.shot("open", whole: true)
        await c.linger(3)
        board.open = false
        await c.settle(0.6)
    }

    static func alert(_ c: Ctx) async throws {
        c.note("SwiftUI alert")
        await opened(c) { AlertPage(board: $0) }
    }

    static func actions(_ c: Ctx) async throws {
        c.note("SwiftUI confirmationDialog")
        await opened(c) { ActionsPage(board: $0) }
    }

    static func popover(_ c: Ctx) async throws {
        c.note("SwiftUI popover with presentationCompactAdaptation")
        await opened(c) { PopoverPage(board: $0) }
    }

    static func sheet(_ c: Ctx) async throws {
        c.note("SwiftUI sheet with presentationDetents")
        let board = Switchboard()
        c.show(SheetPage(board: board))
        await c.settle(0.5)
        board.open = true
        await c.settle(1)
        await c.shot("medium", whole: true)
        await c.linger()
        board.large = true
        await c.settle(1)
        await c.shot("large", whole: true)
        await c.linger()
        board.open = false
        await c.settle(0.7)
    }

    static func tabs(_ c: Ctx) async throws {
        c.note("SwiftUI TabView")
        c.page.fullScreen(true)
        let host = c.show(TabsPage())
        await c.settle(0.8)
        await c.shot("top", whole: true)
        guard let list = findScrollView(in: host.view) else { throw Stop.fail("the list was not found") }
        await c.scroll(list, by: 600, seconds: 0.8, key: nil)
        await c.settle(0.5)
        await c.shot("scrolled", whole: true)
        await c.linger()
    }

    static func nav(_ c: Ctx) async throws {
        c.note("SwiftUI NavigationStack")
        c.page.fullScreen(true)
        let board = Switchboard()
        let host = c.show(NavPage(board: board))
        await c.settle(0.8)
        await c.shot("top", whole: true)
        guard let list = findScrollView(in: host.view) else { throw Stop.fail("the list was not found") }
        await c.scroll(list, by: 300, seconds: 0.6, key: nil)
        await c.settle(0.5)
        await c.shot("scrolled", whole: true)
        await c.linger(1)
        board.path = [3]
        await c.settle(1)
        await c.shot("pushed", whole: true)
        await c.linger(1)
    }

    static func refresh(_ c: Ctx) async throws {
        c.note("UIRefreshControl in a UITableView, since SwiftUI's refreshable can't be started by code")
        let table = UITableView(frame: c.stage.bounds, style: .insetGrouped)
        let source = PlainRows()
        table.dataSource = source
        let control = UIRefreshControl()
        table.refreshControl = control
        c.stage.addSubview(table)
        await c.settle(0.5)
        control.beginRefreshing()
        table.setContentOffset(CGPoint(x: 0, y: table.contentOffset.y - control.frame.height), animated: true)
        await c.settle(0.7)
        await c.shot("open")
        await pause(0.8)
        control.endRefreshing()
        await c.settle(0.5)
        withExtendedLifetime(source) {}
    }

    static func dark(_ c: Ctx) async throws {
        c.note("overrideUserInterfaceStyle on the page, SwiftUI inside")
        c.show(SystemColorsView())
        c.page.overrideUserInterfaceStyle = .dark
        await c.settle(0.6)
        await c.shot("dark")
        await c.linger()
        c.page.overrideUserInterfaceStyle = .light
        await c.settle(0.6)
        await c.shot("light")
        await c.linger()
        c.page.overrideUserInterfaceStyle = .unspecified
    }

    static func textSize(_ c: Ctx) async throws {
        c.show(TextSizesView())
        await c.settle()
        c.metric("scale", Double(UIFont.preferredFont(forTextStyle: .body).pointSize / 17))
        c.note("SwiftUI text styles; size category \(UIApplication.shared.preferredContentSizeCategory.rawValue)")
        await c.shot("show")
    }

    static func mount(_ c: Ctx) async throws {
        c.note("UISwitch, shown means the first screen refresh after the commit")
        let places = (0..<50).map { CGRect(x: 12 + CGFloat($0 % 5) * 72, y: 24 + CGFloat($0 / 5) * 48, width: 51, height: 31) }
        for _ in 0..<10 {
            if c.dead { return }
            let start = clockNow()
            let holder = UIView(frame: c.stage.bounds)
            for (index, place) in places.enumerated() {
                let control = UISwitch(frame: place)
                control.isOn = index % 2 == 0
                holder.addSubview(control)
            }
            c.stage.addSubview(holder)
            holder.layoutIfNeeded()
            await nextFrame()
            c.sample("mount_ms", milliseconds(since: start))
            holder.removeFromSuperview()
            await c.settle(0.1)
        }
        await c.variant("swiftui") { c in
            c.note("SwiftUI Toggle in a new UIHostingController")
            for _ in 0..<10 {
                if c.dead { return }
                let start = clockNow()
                let host = c.show(ManyToggles())
                await nextFrame()
                c.sample("mount_ms", milliseconds(since: start))
                c.page.remove(host)
                await c.settle(0.1)
            }
        }
    }
}

struct ManyToggles: View {
    var body: some View {
        VStack(spacing: 14) {
            ForEach(0..<10, id: \.self) { row in
                HStack(spacing: 16) {
                    ForEach(0..<5, id: \.self) { column in
                        Toggle("", isOn: .constant((row * 5 + column) % 2 == 0)).labelsHidden()
                    }
                }
            }
        }
    }
}

final class PlainRows: NSObject, UITableViewDataSource {
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { 30 }

    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "row") ?? UITableViewCell(style: .default, reuseIdentifier: "row")
        var content = cell.defaultContentConfiguration()
        content.text = "Row \(indexPath.row + 1)"
        cell.contentConfiguration = content
        return cell
    }
}
