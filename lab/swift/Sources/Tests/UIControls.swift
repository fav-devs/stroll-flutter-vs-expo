import SwiftUI
import UIKit

private let festive: Date = {
    var parts = DateComponents()
    parts.year = 2026
    parts.month = 12
    parts.day = 24
    parts.hour = 12
    return Calendar(identifier: .gregorian).date(from: parts) ?? Date()
}()

struct ButtonsView: View {
    var body: some View {
        VStack(spacing: 14) {
            Button("Plain") {}.buttonStyle(.plain)
            Button("Borderless") {}.buttonStyle(.borderless)
            Button("Bordered") {}.buttonStyle(.bordered)
            Button("Bordered prominent") {}.buttonStyle(.borderedProminent)
            if #available(iOS 26, *) {
                Button("Glass") {}.buttonStyle(.glass)
                Button("Glass prominent") {}.buttonStyle(.glassProminent)
            }
            Button("Destructive", role: .destructive) {}.buttonStyle(.bordered)
            Button("Disabled") {}.buttonStyle(.bordered).disabled(true)
            Button {} label: { Label("With a symbol", systemImage: "paperplane.fill") }.buttonStyle(.borderedProminent)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct TogglesView: View {
    @State private var on = true
    @State private var off = false
    @State private var level = 0.6
    @State private var steps = 3

    var body: some View {
        Form {
            Toggle("On", isOn: $on)
            Toggle("Off", isOn: $off)
            Slider(value: $level) { Text("Level") }
            Stepper("Steps: \(steps)", value: $steps, in: 0...10)
        }
    }
}

struct SegmentedView: View {
    @State private var choice = 1

    var body: some View {
        Picker("Range", selection: $choice) {
            Text("Day").tag(0)
            Text("Week").tag(1)
            Text("Month").tag(2)
        }
        .pickerStyle(.segmented)
        .padding(24)
    }
}

struct ProgressViewTest: View {
    var body: some View {
        VStack(spacing: 40) {
            ProgressView(value: 0.4) { Text("40 %") }
            ProgressView().controlSize(.large)
            Gauge(value: 0.7) { Text("Full") } currentValueLabel: { Text("70") }
                .gaugeStyle(.accessoryCircularCapacity)
                .scaleEffect(1.5)
        }
        .padding(32)
    }
}

struct FieldsView: View {
    @State private var empty = ""
    @State private var name = "Ada Lovelace"
    @State private var secret = ""
    @State private var password = "correct horse"
    @State private var long = "A field with several lines. It grows with the text until it is five lines high, and then it scrolls."

    var body: some View {
        Form {
            TextField("Name", text: $empty)
            TextField("Name", text: $name)
            SecureField("Password", text: $secret)
            SecureField("Password", text: $password)
            TextField("Tell us more", text: $long, axis: .vertical).lineLimit(2...5)
        }
    }
}

struct DatesView: View {
    @State private var date = festive

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                DatePicker("Compact", selection: $date, displayedComponents: .date).datePickerStyle(.compact)
                DatePicker("Calendar", selection: $date, displayedComponents: .date).datePickerStyle(.graphical)
                DatePicker("Wheels", selection: $date, displayedComponents: .date).datePickerStyle(.wheel).labelsHidden()
            }
            .padding(.horizontal, 20)
        }
    }
}

struct WheelView: View {
    private let words = ["Apple", "Bridge", "Candle", "Desert", "Engine"]
    @State private var choice = "Candle"

    var body: some View {
        Picker("Word", selection: $choice) {
            ForEach(words, id: \.self) { Text($0) }
        }
        .pickerStyle(.wheel)
    }
}

struct SymbolsView: View {
    @State private var bounced = 0

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 2), spacing: 32) {
            Image(systemName: "heart.fill").font(.system(size: 48, weight: .ultraLight))
            Image(systemName: "bolt.fill").font(.system(size: 48, weight: .regular)).foregroundStyle(.orange)
            Image(systemName: "paperplane").font(.system(size: 48, weight: .black))
            Image(systemName: "speaker.wave.3.fill").font(.system(size: 48)).symbolRenderingMode(.hierarchical)
            Image(systemName: "cloud.sun.rain.fill").font(.system(size: 48)).symbolRenderingMode(.multicolor)
            Image(systemName: "person.crop.circle.badge.plus").font(.system(size: 48)).symbolRenderingMode(.palette).foregroundStyle(.blue, .purple)
            Image(systemName: "bell.fill").font(.system(size: 48)).symbolEffect(.bounce, value: bounced)
            Image(systemName: "wifi").font(.system(size: 48)).symbolEffect(.variableColor.iterative)
        }
        .padding(24)
        .onAppear { bounced += 1 }
    }
}

struct SystemColorsView: View {
    var body: some View {
        List {
            Section("System colors") {
                Label("Label on the grouped background", systemImage: "textformat")
                Text("Secondary text").foregroundStyle(.secondary)
                Toggle("Switch", isOn: .constant(true))
            }
            Section {
                HStack {
                    ForEach([Color.red, .orange, .yellow, .green, .blue, .purple], id: \.self) { color in
                        Circle().fill(color).frame(height: 36)
                    }
                }
            }
        }
    }
}

struct TextSizesView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Title").font(.title)
            Text("This text follows the size chosen in Settings. It gets bigger for people who need it.").font(.body)
            Text("A footnote").font(.footnote)
        }
        .padding(24)
    }
}

struct ColorWellView: View {
    @State private var color = Color(uiColor: Look.accent)

    var body: some View {
        VStack(spacing: 24) {
            RoundedRectangle(cornerRadius: 24).fill(color).frame(width: 160, height: 160)
            ColorPicker("Color", selection: $color)
        }
        .padding(32)
    }
}

struct PagesView: View {
    @State private var page = 1

    var body: some View {
        TabView(selection: $page) {
            ForEach(0..<3, id: \.self) { index in
                RoundedRectangle(cornerRadius: 32)
                    .fill(Color(uiColor: Look.palette[index]))
                    .overlay(Text("Page \(index + 1)").font(.largeTitle.bold()).foregroundStyle(.white))
                    .padding(24)
                    .padding(.bottom, 32)
                    .tag(index)
            }
        }
        .tabViewStyle(.page)
        .indexViewStyle(.page(backgroundDisplayMode: .always))
    }
}
