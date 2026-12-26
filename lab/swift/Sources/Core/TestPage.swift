import UIKit

/// One test, full screen: a plain header, the stage, and its numbers when it is done.
@MainActor
final class TestPage: UIViewController {
    let info: TestInfo
    let stage = UIView()
    private(set) var closed = false
    var onBack: (() -> Void)?
    var onAgain: (() -> Void)?

    private let header = UIView()
    private let line = UIView()
    private let numbers = UITextView()
    private let again = UIButton(type: .system)
    private var headerHidden = false
    private var closers: [CheckedContinuation<Void, Never>] = []

    init(info: TestInfo) {
        self.info = info
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        view.tintColor = Look.accent
        view.addSubview(stage)
        view.addSubview(header)
        header.backgroundColor = .systemBackground
        line.backgroundColor = .separator
        header.addSubview(line)

        var backStyle = UIButton.Configuration.plain()
        backStyle.title = "Back"
        backStyle.image = UIImage(systemName: "chevron.backward")
        backStyle.imagePadding = 4
        backStyle.contentInsets = NSDirectionalEdgeInsets(top: 0, leading: 12, bottom: 0, trailing: 8)
        let back = UIButton(configuration: backStyle)
        back.addAction(UIAction { [weak self] _ in self?.onBack?() }, for: .touchUpInside)
        back.translatesAutoresizingMaskIntoConstraints = false

        let title = UILabel()
        title.text = info.title
        title.font = .preferredFont(forTextStyle: .headline)
        title.textAlignment = .center
        title.lineBreakMode = .byTruncatingTail
        title.translatesAutoresizingMaskIntoConstraints = false

        again.setTitle("Again", for: .normal)
        again.titleLabel?.font = .preferredFont(forTextStyle: .body)
        again.addAction(UIAction { [weak self] _ in self?.onAgain?() }, for: .touchUpInside)
        again.isHidden = true
        again.translatesAutoresizingMaskIntoConstraints = false

        header.addSubview(back)
        header.addSubview(title)
        header.addSubview(again)
        NSLayoutConstraint.activate([
            back.leadingAnchor.constraint(equalTo: header.leadingAnchor),
            back.bottomAnchor.constraint(equalTo: header.bottomAnchor),
            back.heightAnchor.constraint(equalToConstant: 44),
            back.widthAnchor.constraint(greaterThanOrEqualToConstant: 80),
            again.trailingAnchor.constraint(equalTo: header.trailingAnchor, constant: -16),
            again.centerYAnchor.constraint(equalTo: back.centerYAnchor),
            title.centerXAnchor.constraint(equalTo: header.centerXAnchor),
            title.centerYAnchor.constraint(equalTo: back.centerYAnchor),
            title.widthAnchor.constraint(lessThanOrEqualTo: header.widthAnchor, constant: -190),
        ])

        numbers.isEditable = false
        numbers.isHidden = true
        numbers.backgroundColor = .secondarySystemBackground
        numbers.textColor = .label
        numbers.font = .monospacedDigitSystemFont(ofSize: 13, weight: .regular)
        numbers.textContainerInset = UIEdgeInsets(top: 12, left: 12, bottom: 12, right: 12)
        view.addSubview(numbers)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let bounds = view.bounds
        let top = view.safeAreaInsets.top
        header.isHidden = headerHidden
        header.frame = CGRect(x: 0, y: 0, width: bounds.width, height: top + 44)
        line.frame = CGRect(x: 0, y: top + 44 - 0.5, width: bounds.width, height: 0.5)
        let start: CGFloat = headerHidden ? 0 : top + 44
        stage.frame = CGRect(x: 0, y: start, width: bounds.width, height: bounds.height - start)
        let tall: CGFloat = 150 + view.safeAreaInsets.bottom
        numbers.frame = CGRect(x: 0, y: bounds.height - tall, width: bounds.width, height: tall)
        numbers.textContainerInset.bottom = 12 + view.safeAreaInsets.bottom
    }

    /// For the system's own bars, which want the whole screen.
    func fullScreen(_ on: Bool) {
        headerHidden = on
        view.setNeedsLayout()
        view.layoutIfNeeded()
    }

    func embed(_ child: UIViewController, frame: CGRect? = nil) {
        addChild(child)
        child.view.frame = frame ?? stage.bounds
        if frame == nil { child.view.autoresizingMask = [.flexibleWidth, .flexibleHeight] }
        stage.addSubview(child.view)
        child.didMove(toParent: self)
        child.view.layoutIfNeeded()
    }

    func remove(_ child: UIViewController) {
        child.willMove(toParent: nil)
        child.view.removeFromSuperview()
        child.removeFromParent()
    }

    func clear() {
        for child in children { remove(child) }
        for view in stage.subviews { view.removeFromSuperview() }
        stage.layer.removeAllAnimations()
    }

    /// Starts over, without an old header state or old content.
    func reset() {
        clear()
        numbers.isHidden = true
        again.isHidden = true
        overrideUserInterfaceStyle = .unspecified
        fullScreen(false)
    }

    func present(results: [TestResult]) {
        fullScreen(false)
        again.isHidden = false
        guard !results.isEmpty else { return }
        numbers.text = results.map { Look.describe($0, info) }.joined(separator: "\n\n")
        numbers.isHidden = false
        view.bringSubviewToFront(numbers)
    }

    // MARK: Closing

    func close() {
        closed = true
        let all = closers
        closers = []
        for c in all { c.resume() }
    }

    /// For the tests a person does: waits until the page is left.
    func untilClosed() async {
        if closed { return }
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in closers.append(c) }
    }
}
