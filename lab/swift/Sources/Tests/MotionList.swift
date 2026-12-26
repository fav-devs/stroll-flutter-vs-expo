import SwiftUI
import UIKit

final class PhotoCell: UITableViewCell {
    let photo = UIImageView()
    let title = UILabel()
    let detail = UILabel()
    let like = UIButton(type: .system)

    override init(style: UITableViewCell.CellStyle, reuseIdentifier: String?) {
        super.init(style: style, reuseIdentifier: reuseIdentifier)
        selectionStyle = .none
        photo.layer.cornerRadius = 10
        photo.clipsToBounds = true
        title.font = .preferredFont(forTextStyle: .headline)
        detail.font = .preferredFont(forTextStyle: .subheadline)
        detail.textColor = .secondaryLabel
        like.setImage(UIImage(systemName: "heart"), for: .normal)
        for view in [photo, title, detail, like] as [UIView] { contentView.addSubview(view) }
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override func layoutSubviews() {
        super.layoutSubviews()
        let wide = contentView.bounds.width
        photo.frame = CGRect(x: 16, y: 8, width: 56, height: 56)
        title.frame = CGRect(x: 84, y: 12, width: wide - 140, height: 24)
        detail.frame = CGRect(x: 84, y: 38, width: wide - 140, height: 20)
        like.frame = CGRect(x: wide - 56, y: 14, width: 44, height: 44)
    }
}

@MainActor
final class PhotoRows: NSObject, UITableViewDataSource {
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { 2000 }

    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "photo", for: indexPath)
        if let row = cell as? PhotoCell {
            row.photo.image = Pictures.tiles[indexPath.row % Pictures.tiles.count]
            row.title.text = "Picture \(indexPath.row + 1)"
            row.detail.text = "Row \(indexPath.row + 1) of 2000"
        }
        return cell
    }
}

private struct PhotoList: View {
    var body: some View {
        List(0..<2000, id: \.self) { index in
            HStack(spacing: 12) {
                Image(uiImage: Pictures.tiles[index % Pictures.tiles.count])
                    .resizable()
                    .frame(width: 56, height: 56)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Picture \(index + 1)").font(.headline)
                    Text("Row \(index + 1) of 2000").font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer()
                Button {} label: { Image(systemName: "heart") }.buttonStyle(.borderless)
            }
            .frame(height: 56)
            .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
        }
        .listStyle(.plain)
    }
}

@MainActor
enum MotionLists {
    static func list(_ c: Ctx) async throws {
        c.note("UITableView with reused cells and pictures made by the app; blank compares the rows in view with the cells that exist, on every sixth frame")
        let table = UITableView(frame: c.stage.bounds, style: .plain)
        let rows = PhotoRows()
        table.register(PhotoCell.self, forCellReuseIdentifier: "photo")
        table.dataSource = rows
        table.rowHeight = 72
        c.stage.addSubview(table)
        await c.settle(0.6)
        var frame = 0
        var looked = 0
        var blank = 0
        await c.scroll(table, by: 20_000, seconds: 4, halts: [c.hold(2, "middle")]) { _ in
            frame += 1
            if frame % 6 != 0 { return }
            looked += 1
            // The scroll view lays its cells out before the frame is drawn; do it here to see the same state.
            table.layoutIfNeeded()
            let top = Int(max(0, table.contentOffset.y) / 72)
            let last = Int((table.contentOffset.y + table.bounds.height - 1) / 72)
            let there = Set(table.visibleCells.compactMap { cell -> Int? in
                guard let row = cell as? PhotoCell, row.photo.image != nil else { return nil }
                return table.indexPath(for: cell)?.row
            })
            for row in top...max(top, last) where !there.contains(row) {
                blank += 1
                break
            }
        }
        if looked > 0 { c.metric("blank", Double(blank) / Double(looked) * 100) }
        withExtendedLifetime(rows) {}

        await c.variant("swiftui") { c in
            c.clear()
            c.note("SwiftUI List, scrolled through the scroll view under it; blank can't be seen from outside")
            let host = c.show(PhotoList())
            await c.settle(0.8)
            guard let scroll = findScrollView(in: host.view) else { throw Stop.fail("the scroll view was not found") }
            await c.scroll(scroll, by: 20_000, seconds: 4, halts: [c.hold(2, "middle")])
        }
    }

    // MARK: Cards that change places

    static func layout(_ c: Ctx) async throws {
        c.note("30 UIViews placed in rows, moved by UIView.animate(springDuration:); the motion runs in the render server")
        var random = Generator()
        var cards: [(view: UIView, wide: CGFloat)] = []
        for index in 0..<30 {
            let wide = CGFloat(48 + random.next() % 72)
            let view = UIView(frame: CGRect(x: 0, y: 0, width: wide, height: 56))
            view.backgroundColor = Look.palette[index % 8]
            view.layer.cornerRadius = 14
            c.stage.addSubview(view)
            cards.append((view, wide))
        }
        let width = c.size.width
        func place() {
            let frames = FlowLayout.frames(cards.map { CGSize(width: $0.wide, height: 56) }, width: width - 32)
            for (index, frame) in frames.enumerated() { cards[index].view.frame = frame.offsetBy(dx: 16, dy: 24) }
        }
        place()
        await c.settle()
        for round in 0..<4 {
            if c.dead { return }
            shuffle(&cards, &random)
            let gone = cards.removeLast().view
            UIView.animate(springDuration: 0.6, bounce: 0.2) {
                place()
                gone.alpha = 0
                gone.transform = CGAffineTransform(scaleX: 0.4, y: 0.4)
            } completion: { _ in
                gone.removeFromSuperview()
            }
            let layer = c.stage.layer
            let halts = round == 0 ? [FrameClock.Halt(at: 0.15) {
                LayerHold.freeze(layer)
                await c.shot("middle")
                LayerHold.thaw(layer)
            }] : []
            await c.motion(0.9, halts: halts) { _, _ in }
        }

        await c.variant("swiftui") { c in
            c.clear()
            c.note("SwiftUI Layout and withAnimation; the middle picture is taken while it moves")
            var random = Generator()
            let model = CardModel()
            for index in 0..<30 { model.cards.append(CardModel.Card(id: index, wide: CGFloat(48 + random.next() % 72))) }
            c.show(CardFlow(model: model))
            await c.settle()
            for round in 0..<4 {
                if c.dead { return }
                var next = model.cards
                shuffle(&next, &random)
                next.removeLast()
                withAnimation(.spring(duration: 0.6, bounce: 0.2)) { model.cards = next }
                if round == 0 {
                    await pause(0.1)
                    await c.shot("middle")
                    await pause(0.7)
                } else {
                    await c.watch(0.9)
                }
            }
        }
    }

    private static func shuffle<T>(_ list: inout [T], _ random: inout Generator) {
        for i in stride(from: list.count - 1, to: 0, by: -1) { list.swapAt(i, random.next() % (i + 1)) }
    }
}

/// Rows from left to right, like words in a text.
struct FlowLayout: Layout {
    static func frames(_ sizes: [CGSize], width: CGFloat, gap: CGFloat = 10) -> [CGRect] {
        var result: [CGRect] = []
        var x: CGFloat = 0
        var y: CGFloat = 0
        var tall: CGFloat = 0
        for size in sizes {
            if x > 0, x + size.width > width {
                x = 0
                y += tall + gap
                tall = 0
            }
            result.append(CGRect(x: x, y: y, width: size.width, height: size.height))
            x += size.width + gap
            tall = max(tall, size.height)
        }
        return result
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 360
        let frames = FlowLayout.frames(subviews.map { $0.sizeThatFits(.unspecified) }, width: width)
        return CGSize(width: width, height: frames.map { $0.maxY }.max() ?? 0)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let frames = FlowLayout.frames(subviews.map { $0.sizeThatFits(.unspecified) }, width: bounds.width)
        for (index, frame) in frames.enumerated() {
            subviews[index].place(at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                                  proposal: ProposedViewSize(frame.size))
        }
    }
}

@MainActor
final class CardModel: ObservableObject {
    struct Card: Identifiable {
        let id: Int
        let wide: CGFloat
    }

    @Published var cards: [Card] = []
}

private struct CardFlow: View {
    @ObservedObject var model: CardModel

    var body: some View {
        FlowLayout {
            ForEach(model.cards) { card in
                RoundedRectangle(cornerRadius: 14)
                    .fill(Color(uiColor: Look.palette[card.id % 8]))
                    .frame(width: card.wide, height: 56)
                    .transition(.scale(scale: 0.4).combined(with: .opacity))
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }
}
