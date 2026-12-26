import SwiftUI

@available(iOS 26, *)
struct SheetGlass: View {
    @ObservedObject var model: GlassModel

    var body: some View {
        ZStack(alignment: .top) {
            StripesPicture()
            ZStack(alignment: .top) {
                UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28)
                    .fill(Color.white.opacity(0.25))
                Color.clear
                    .frame(width: 240, height: 120)
                    .glassEffect(.regular, in: RoundedRectangle(cornerRadius: GlassStage.radius))
                    .padding(.top, 30)
            }
            .frame(width: 360, height: 300)
            .padding(.top, 120)
            .offset(y: model.parentOffset.y)
        }
        .frame(width: 360, height: 420)
        .clipped()
    }
}

@available(iOS 26, *)
struct ListGlass: View {
    var body: some View {
        ZStack {
            StripesPicture()
            ScrollView {
                LazyVStack(spacing: 0) {
                    ForEach(0..<40, id: \.self) { row in
                        HStack {
                            Text("Row \(row + 1)").font(.headline)
                            Spacer()
                        }
                        .padding(.horizontal, 24)
                        .frame(width: 312, height: 64)
                        .glassEffect(.regular, in: Capsule())
                        .frame(height: 88)
                    }
                }
            }
        }
        .frame(width: 360, height: 420)
        .clipped()
    }
}

@available(iOS 26, *)
struct ClipGlass: View {
    var body: some View {
        ZStack {
            StripesPicture()
            Color.clear
                .frame(width: 240, height: 120)
                .glassEffect(.regular, in: RoundedRectangle(cornerRadius: GlassStage.radius))
                .frame(width: 280, height: 160)
                .clipShape(RoundedRectangle(cornerRadius: 48))
                .overlay(RoundedRectangle(cornerRadius: 48).strokeBorder(Color.white, lineWidth: 2))
        }
        .frame(width: 360, height: 420)
    }
}

@available(iOS 26, *)
struct MergeGlass: View {
    @ObservedObject var model: GlassModel

    var body: some View {
        ZStack {
            StripesPicture()
            GlassEffectContainer(spacing: 40) {
                ZStack {
                    circle.offset(x: -model.glassOffset / 2)
                    circle.offset(x: model.glassOffset / 2)
                }
                .frame(width: 360, height: 420)
            }
        }
        .frame(width: 360, height: 420)
    }

    private var circle: some View {
        Color.clear
            .frame(width: 100, height: 100)
            .glassEffect(.regular, in: Circle())
    }
}

/// `effectOn` is true while the glass is small.
@available(iOS 26, *)
struct MorphGlass: View {
    @ObservedObject var model: GlassModel
    @Namespace private var space

    var body: some View {
        ZStack {
            StripesPicture()
            GlassEffectContainer(spacing: 20) {
                if model.effectOn {
                    Image(systemName: "plus")
                        .frame(width: 80, height: 80)
                        .glassEffect(.regular, in: Capsule())
                        .glassEffectID("morph", in: space)
                } else {
                    HStack(spacing: 0) {
                        ForEach(["heart.fill", "bookmark.fill", "square.and.arrow.up"], id: \.self) { name in
                            Button {} label: { Image(systemName: name).frame(maxWidth: .infinity, maxHeight: .infinity) }
                                .buttonStyle(.plain)
                        }
                    }
                    .frame(width: 280, height: 80)
                    .glassEffect(.regular, in: Capsule())
                    .glassEffectID("morph", in: space)
                }
            }
        }
        .frame(width: 360, height: 420)
    }
}

@available(iOS 26, *)
struct ManyGlass: View {
    @MainActor
    final class Counter: ObservableObject {
        @Published var count = 0
    }

    @ObservedObject var model: GlassModel
    @ObservedObject var counter: Counter

    /// The tiles fill the 360 × 420 stage evenly.
    static func frame(_ index: Int, of count: Int) -> CGRect {
        let across = Int(Double(count).squareRoot().rounded())
        let cell = CGSize(width: 360 / CGFloat(across), height: 420 / CGFloat(across))
        let side = min(cell.width, cell.height) - 8
        let column = CGFloat(index % across)
        let row = CGFloat(index / across)
        return CGRect(x: column * cell.width + (cell.width - side) / 2, y: row * cell.height + (cell.height - side) / 2,
                      width: side, height: side)
    }

    var body: some View {
        ZStack {
            StripesPicture(shift: model.backdropShift)
            ForEach(0..<counter.count, id: \.self) { index in
                tile(ManyGlass.frame(index, of: counter.count))
            }
        }
        .frame(width: 360, height: 420)
    }

    private func tile(_ frame: CGRect) -> some View {
        Color.clear
            .frame(width: frame.width, height: frame.height)
            .glassEffect(.regular, in: RoundedRectangle(cornerRadius: 14))
            .position(x: frame.midX, y: frame.midY)
    }
}

/// `effectOn` is true over the dark backdrop.
@available(iOS 26, *)
struct DarkGlass: View {
    @ObservedObject var model: GlassModel

    var body: some View {
        ZStack {
            Color(uiColor: model.effectOn ? Look.hex(0x111114) : .white)
            Text("Readable?")
                .font(.title2)
                .frame(width: 240, height: 120)
                .glassEffect(.regular, in: RoundedRectangle(cornerRadius: GlassStage.radius))
        }
        .frame(width: 360, height: 420)
    }
}

@available(iOS 26, *)
struct TouchGlass: View {
    let touched: () -> Void

    var body: some View {
        Text("Press me")
            .font(.headline)
            .frame(width: 240, height: 120)
            .glassEffect(.regular.interactive(), in: RoundedRectangle(cornerRadius: GlassStage.radius))
            .onTapGesture(perform: touched)
            .frame(width: 360, height: 210)
    }
}
