import SwiftUI

struct HomeView: View {
    @ObservedObject private var runner = Runner.shared
    @ObservedObject private var collector = Collector.shared
    @State private var address = Collector.shared.address

    var body: some View {
        NavigationStack {
            List {
                actions
                groups
            }
            .navigationTitle("Lab Swift")
            .navigationDestination(for: TestGroup.self) { group in GroupView(group: group) }
        }
    }

    private var actions: some View {
        Section {
            Button("Run all") { Task { await runner.runAll() } }
                .disabled(runner.running)
            Menu("Run a group") {
                ForEach(Catalogue.groups.filter { $0.id != "life" }) { group in
                    Button(group.title) { Task { await runner.runAll(only: [group.id]) } }
                }
            }
            .disabled(runner.running)
            Button("Share data") { runner.share() }
                .disabled(runner.saved == 0)
            HStack {
                Text("Collector")
                TextField("http://192.168.1.20:8790", text: $address)
                    .multilineTextAlignment(.trailing)
                    .foregroundStyle(.secondary)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.done)
                    .onSubmit {
                        collector.use(address)
                        address = collector.address
                        Task { await runner.greet() }
                    }
            }
            LabeledContent("Connected", value: collector.alive ? "Yes" : "No")
            LabeledContent("Results saved", value: "\(runner.saved)")
        }
    }

    private var groups: some View {
        Section("Tests") {
            ForEach(Catalogue.groups) { group in
                NavigationLink(value: group) {
                    LabeledContent(group.title, value: count(group))
                }
            }
        }
    }

    private func count(_ group: TestGroup) -> String {
        let all = Catalogue.inGroup(group.id)
        let done = all.filter { runner.statuses[$0.id] != nil }.count
        return "\(done) of \(all.count)"
    }
}

struct GroupView: View {
    let group: TestGroup
    @ObservedObject private var runner = Runner.shared

    var body: some View {
        List(Catalogue.inGroup(group.id)) { info in
            Button {
                runner.open(info)
            } label: {
                TestRow(info: info, status: runner.statuses[info.id])
            }
            .buttonStyle(.plain)
            .disabled(info.byRunner || runner.running)
        }
        .navigationTitle(group.title)
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct TestRow: View {
    let info: TestInfo
    let status: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(info.title).font(.headline)
                Spacer()
                Text(info.byRunner ? "Measured from outside" : Look.word(status))
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Color(uiColor: Look.color(status)))
            }
            Text(info.does)
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
        .padding(.vertical, 2)
        .contentShape(Rectangle())
    }
}
