import SwiftUI
import UIKit

/// Things a test switches from outside.
@MainActor
final class Switchboard: ObservableObject {
    @Published var open = false
    @Published var large = false
    @Published var path: [Int] = []
}

struct GroupedList: View {
    var arabic = false
    @State private var on = true
    @State private var expanded = true

    var body: some View {
        List {
            Section(arabic ? "عام" : "General") {
                Label(arabic ? "الإشعارات" : "Notifications", systemImage: "bell.badge.fill")
                NavigationLink(value: 7) {
                    Label(arabic ? "الخصوصية" : "Privacy", systemImage: "hand.raised.fill")
                }
                Toggle(isOn: $on) {
                    Label(arabic ? "وضع الطيران" : "Airplane mode", systemImage: "airplane")
                }
            }
            Section(arabic ? "المزيد" : "More") {
                DisclosureGroup(arabic ? "التفاصيل" : "Details", isExpanded: $expanded) {
                    Text(arabic ? "سطر داخل المجموعة" : "A row inside the group")
                }
                Text(arabic ? "اسحب هذا الصف" : "Swipe this row")
                    .swipeActions(edge: .trailing) {
                        Button(role: .destructive) {} label: { Label("Delete", systemImage: "trash") }
                        Button {} label: { Label("Flag", systemImage: "flag") }.tint(.orange)
                    }
                    .swipeActions(edge: .leading) {
                        Button {} label: { Label("Pin", systemImage: "pin") }.tint(.yellow)
                    }
            }
        }
        .listStyle(.insetGrouped)
    }
}

struct ListPage: View {
    var arabic = false

    var body: some View {
        NavigationStack {
            GroupedList(arabic: arabic)
                .navigationTitle(arabic ? "الإعدادات" : "Settings")
                .navigationBarTitleDisplayMode(.inline)
        }
        .environment(\.layoutDirection, arabic ? .rightToLeft : .leftToRight)
        .environment(\.locale, Locale(identifier: arabic ? "ar" : "en"))
    }
}

struct SearchPage: View {
    @State private var text = ""

    var body: some View {
        NavigationStack {
            List(0..<20, id: \.self) { Text("Result \($0 + 1)") }
                .navigationTitle("Search")
                .searchable(text: $text, placement: .navigationBarDrawer(displayMode: .always), prompt: Text("Places and people"))
        }
    }
}

struct TabsPage: View {
    var body: some View {
        TabView {
            rows.tabItem { Label("Home", systemImage: "house.fill") }
            Text("Second").tabItem { Label("Inbox", systemImage: "tray.fill") }.badge(3)
            Text("Third").tabItem { Label("You", systemImage: "person.fill") }
        }
    }

    private var rows: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                ForEach(0..<60, id: \.self) { index in
                    Text("Row \(index + 1)")
                        .frame(maxWidth: .infinity, minHeight: 56)
                        .background(Color(uiColor: Look.palette[index % Look.palette.count]).opacity(0.35))
                }
            }
        }
    }
}

struct NavPage: View {
    @ObservedObject var board: Switchboard

    var body: some View {
        NavigationStack(path: $board.path) {
            List(0..<60, id: \.self) { index in
                NavigationLink(value: index) { Text("Row \(index + 1)") }
            }
            .navigationTitle("Large title")
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button {} label: { Image(systemName: "square.and.arrow.up") }
                    Button {} label: { Image(systemName: "plus") }
                }
            }
            .navigationDestination(for: Int.self) { index in
                Text("Page of row \(index + 1)")
                    .navigationTitle("Row \(index + 1)")
                    .navigationBarTitleDisplayMode(.inline)
            }
        }
    }
}

struct AlertPage: View {
    @ObservedObject var board: Switchboard

    var body: some View {
        Text("The alert is opened by code.")
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .alert("Delete this photo?", isPresented: $board.open) {
                Button("Delete", role: .destructive) {}
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("This can't be undone.")
            }
    }
}

struct ActionsPage: View {
    @ObservedObject var board: Switchboard

    var body: some View {
        Text("The action sheet is opened by code.")
            .confirmationDialog("Choose what to do", isPresented: $board.open, titleVisibility: .visible) {
                Button("Share") {}
                Button("Duplicate") {}
                Button("Delete", role: .destructive) {}
                Button("Cancel", role: .cancel) {}
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct SheetPage: View {
    @ObservedObject var board: Switchboard

    var body: some View {
        List(0..<30, id: \.self) { Text("Behind the sheet, row \($0 + 1)") }
            .sheet(isPresented: $board.open) {
                VStack(spacing: 16) {
                    Text("A sheet").font(.title2.bold())
                    Text("With a medium and a large stop.")
                    Spacer()
                }
                .padding(.top, 40)
                .presentationDetents([.medium, .large], selection: Binding(
                    get: { board.large ? PresentationDetent.large : PresentationDetent.medium },
                    set: { board.large = $0 == .large }))
                .presentationDragIndicator(.visible)
                .presentationBackgroundInteraction(.enabled(upThrough: .medium))
            }
    }
}

struct PopoverPage: View {
    @ObservedObject var board: Switchboard

    var body: some View {
        Button("The popover points here") { board.open = true }
            .buttonStyle(.bordered)
            .popover(isPresented: $board.open, arrowEdge: .top) {
                Text("A small popover")
                    .padding(20)
                    .presentationCompactAdaptation(.popover)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct MenusPage: View {
    var body: some View {
        VStack(spacing: 40) {
            Menu("SwiftUI menu") {
                Button {} label: { Label("Copy", systemImage: "doc.on.doc") }
                Menu("Move to") {
                    Button("Work") {}
                    Button("Home") {}
                }
                Button(role: .destructive) {} label: { Label("Delete", systemImage: "trash") }
            }
            .buttonStyle(.bordered)
            RoundedRectangle(cornerRadius: 20)
                .fill(Color(uiColor: Look.accent))
                .frame(width: 180, height: 110)
                .overlay(Text("Press and hold").font(.headline).foregroundStyle(.white))
                .contextMenu {
                    Button {} label: { Label("Open", systemImage: "arrow.up.forward.app") }
                    Button(role: .destructive) {} label: { Label("Delete", systemImage: "trash") }
                } preview: {
                    Color(uiColor: Look.accent)
                        .frame(width: 300, height: 220)
                        .overlay(Text("Preview").font(.title).foregroundStyle(.white))
                }
            Spacer()
        }
        .padding(.top, 24)
        .frame(maxWidth: .infinity)
    }
}

struct KeyboardPage: View {
    @ObservedObject var board: Switchboard
    let place: (CGRect) -> Void
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        VStack {
            Text("The field at the bottom must stay visible.")
            Spacer()
            TextField("Message", text: $text)
                .textFieldStyle(.roundedBorder)
                .focused($focused)
                .background(GeometryReader { proxy in
                    Color.clear
                        .onAppear { place(proxy.frame(in: .global)) }
                        .onChange(of: proxy.frame(in: .global)) { _, new in place(new) }
                })
        }
        .padding(16)
        .onChange(of: board.open) { _, new in focused = new }
    }
}
