import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// The tests a person does. A result is kept only when something was done.
@MainActor
enum UIByHand {
    static func share(_ c: Ctx) async throws {
        c.note("SwiftUI ShareLink")
        c.show(ShareView { c.status = "look" })
        await c.page.untilClosed()
    }

    static func photos(_ c: Ctx) async throws {
        c.note("SwiftUI PhotosPicker")
        c.show(PhotosView { ok in c.status = ok ? "pass" : "fail" })
        await c.page.untilClosed()
    }

    static func files(_ c: Ctx) async throws {
        c.note("SwiftUI fileImporter")
        c.show(FilesView { ok in c.status = ok ? "pass" : "fail" })
        await c.page.untilClosed()
    }

    static func haptics(_ c: Ctx) async throws {
        c.note("UIImpactFeedbackGenerator, UINotificationFeedbackGenerator, UISelectionFeedbackGenerator")
        c.show(HapticsView { c.status = "look" })
        await c.page.untilClosed()
    }
}

private struct ShareView: View {
    let used: () -> Void

    var body: some View {
        ShareLink("Share a text", item: "Sent from the lab")
            .buttonStyle(.borderedProminent)
            .simultaneousGesture(TapGesture().onEnded { used() })
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

private struct PhotosView: View {
    let used: (Bool) -> Void
    @State private var item: PhotosPickerItem?
    @State private var picture: UIImage?
    @State private var message = ""

    var body: some View {
        VStack(spacing: 24) {
            PhotosPicker("Choose a photo", selection: $item, matching: .images)
                .buttonStyle(.borderedProminent)
            if let picture {
                Image(uiImage: picture).resizable().scaledToFit().frame(maxHeight: 400).clipShape(RoundedRectangle(cornerRadius: 16))
            }
            Text(message)
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onChange(of: item) { _, new in
            guard let new else { return }
            Task { @MainActor in
                let data = try? await new.loadTransferable(type: Data.self)
                picture = data.flatMap { UIImage(data: $0) }
                message = picture == nil ? "The photo could not be read." : ""
                used(picture != nil)
            }
        }
    }
}

private struct FilesView: View {
    let used: (Bool) -> Void
    @State private var open = false
    @State private var message = "No file chosen"

    var body: some View {
        VStack(spacing: 24) {
            Button("Choose a file") { open = true }.buttonStyle(.borderedProminent)
            Text(message)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .fileImporter(isPresented: $open, allowedContentTypes: [UTType.item]) { result in
            switch result {
            case .success(let url):
                message = url.lastPathComponent
                used(true)
            case .failure(let error):
                message = error.localizedDescription
                used(false)
            }
        }
    }
}

private struct HapticsView: View {
    let used: () -> Void

    var body: some View {
        VStack(spacing: 14) {
            button("Light") { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
            button("Medium") { UIImpactFeedbackGenerator(style: .medium).impactOccurred() }
            button("Heavy") { UIImpactFeedbackGenerator(style: .heavy).impactOccurred() }
            button("Success") { UINotificationFeedbackGenerator().notificationOccurred(.success) }
            button("Warning") { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
            button("Error") { UINotificationFeedbackGenerator().notificationOccurred(.error) }
            button("Selection") { UISelectionFeedbackGenerator().selectionChanged() }
        }
        .buttonStyle(.bordered)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func button(_ title: String, _ play: @escaping @MainActor () -> Void) -> some View {
        Button(title) {
            play()
            used()
        }
    }
}
