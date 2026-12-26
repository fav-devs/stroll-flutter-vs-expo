import 'dart:async';
import 'dart:math';

import 'package:cupertino_ui/cupertino_ui.dart';

import '../tests/all.dart';
import 'catalogue.dart';
import 'glass.dart';
import 'host.dart' as host;
import 'lab.dart';
import 'model.dart';
import 'run.dart';
import 'style.dart';

/// Shows one test, runs it, and shows its numbers. In an automatic run it closes itself.
class TestPage extends StatefulWidget {
  const TestPage(this.entry, {super.key, this.auto = false});
  final Entry entry;
  final bool auto;

  /// Errors the framework reports while a test is on screen.
  static final broken = <FlutterErrorDetails>[];

  /// Turns [broken] into a failure of [result]. [when] says that the test itself was already over.
  static void judge(Result result, {String when = '', Map<String, String> known = const {}}) {
    for (final e in broken.take(3)) {
      Run.instance.collector.log(
        '${result.id}: $when${e.library}: ${e.exceptionAsString().split('\n').first}\n${e.stack}',
      );
    }
    final notes = <String>{};
    for (final e in broken) {
      final all = e.exceptionAsString(), text = all.split('\n').first;
      final note = known.entries.where((k) => all.contains(k.key)).map((k) => k.value).firstOrNull;
      if (note != null) {
        notes.add(note);
      } else if (e.library == 'image resource service') {
        notes.add('A picture failed: $text.');
      } else if (result.status == 'pass' || result.status == 'look') {
        result
          ..status = 'fail'
          ..reason = '$when${e.library}: $text';
      }
    }
    broken.clear();
    if (result.status != 'unsupported') result.notes = [result.notes, ...notes].where((n) => n.isNotEmpty).join(' ');
  }

  @override
  State<TestPage> createState() => _TestPageState();
}

class _TestPageState extends State<TestPage> with TickerProviderStateMixin {
  final _area = GlobalKey();
  final _result = ValueNotifier<Result?>(null);
  Lab? _lab;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _go());
  }

  @override
  void dispose() {
    _lab?.close();
    super.dispose();
  }

  late final _test = allTests[widget.entry.id]!;
  late final _variants = ['', if (onGlassPhone || Glass.standIn) ..._test.variants.keys];
  String _variant = '';

  Future<void> _go() async {
    if (!widget.auto) return _one(_variant);
    for (final v in _variants) {
      await _one(v);
      if (!mounted) return;
      final mine = ModalRoute.of(context);
      Navigator.of(context).popUntil((r) => r == mine);
    }
    Navigator.of(context).pop();
  }

  /// Runs the test, or a [variant] of it, and saves the result.
  Future<void> _one(String variant) async {
    if (!mounted) return;
    _result.value = null;
    final entry = widget.entry, test = variant.isEmpty ? _test : _test.variants[variant]!;
    final lab = Lab(entry, auto: widget.auto, vsync: this, context: context, areaKey: _area, variant: variant);
    _lab?.close();
    setState(() {
      _lab = lab;
      _variant = variant;
    });
    final result = lab.result..how = test.how, id = result.id;
    if (test.notes.isNotEmpty) lab.note(test.notes);
    result.status = entry.kind == Kind.look ? 'look' : 'pass';
    TestPage.broken.clear();
    await lab.collector.mark(id, 'start');
    final from = host.now();
    try {
      final running = test.run(lab);
      await (widget.auto ? running.timeout(const Duration(seconds: 120)) : running);
    } on Closed {
      return;
    } on Skip catch (e) {
      result
        ..status = 'skip'
        ..reason = e.reason;
    } on Impossible catch (e) {
      result
        ..status = 'unsupported'
        ..how = 'none'
        ..reason = e.reason;
    } on Failure catch (e) {
      result
        ..status = 'fail'
        ..reason = e.reason;
    } on TimeoutException {
      result
        ..status = 'fail'
        ..reason = 'It did not end within 120 seconds.';
    } catch (e, trace) {
      result
        ..status = 'fail'
        ..reason = '$e';
      lab.collector.log('$id: $e\n$trace');
    }
    result.ms = host.now() - from;
    result.notes = result.status == 'unsupported' ? '' : lab.notes;
    TestPage.judge(result, known: test.known);
    await lab.collector.mark(id, 'end');
    if (!mounted) return;
    _result.value = result;
    await Run.instance.add(result);
  }

  @override
  Widget build(BuildContext context) => CupertinoPageScaffold(
    backgroundColor: page(context),
    resizeToAvoidBottomInset: false,
    child: SafeArea(
      bottom: false,
      child: Column(
        children: [
          _Header(widget.entry.title),
          if (!widget.auto && _variants.length > 1)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: SizedBox(
                width: double.infinity,
                child: CupertinoSlidingSegmentedControl<String>(
                  groupValue: _variant,
                  children: {for (final v in _variants) v: Text(v.isEmpty ? 'usual' : v, style: small)},
                  onValueChanged: (v) => _one(v!),
                ),
              ),
            ),
          Expanded(
            child: ClipRect(
              key: _area,
              child: MediaQuery.removeViewPadding(
                context: context,
                removeBottom: true,
                child: Semantics(
                  // Keeps a test's own pages from hiding the header from VoiceOver.
                  container: true,
                  child: SizedBox.expand(
                    child: _lab == null
                        ? null
                        : DefaultTextStyle(
                            style: DefaultTextStyle.of(context).style.merge(body),
                            child: ValueListenableBuilder(
                              valueListenable: _lab!.scene,
                              builder: (context, child, _) => child,
                            ),
                          ),
                  ),
                ),
              ),
            ),
          ),
          RepaintBoundary(
            child: ValueListenableBuilder(
              valueListenable: _result,
              builder: (context, result, _) => _Numbers(widget.entry, result, _go),
            ),
          ),
        ],
      ),
    ),
  );
}

class _Header extends StatelessWidget {
  const _Header(this.title);
  final String title;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 44,
    child: Row(
      children: [
        Semantics(
          label: 'Back',
          child: CupertinoButton(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            onPressed: () => Navigator.of(context).maybePop(),
            child: const Icon(CupertinoIcons.back, color: accent, size: 26),
          ),
        ),
        Expanded(
          child: Text(
            title,
            textAlign: TextAlign.center,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: label(context)),
          ),
        ),
        const SizedBox(width: 50),
      ],
    ),
  );
}

const statusNames = {
  'pass': 'Passed',
  'fail': 'Failed',
  'look': 'Looked at',
  'unsupported': 'Not possible',
  'skip': 'Not run',
};

Color statusColor(BuildContext context, String? status) => switch (status) {
  'pass' => CupertinoColors.systemGreen,
  'fail' => CupertinoColors.systemRed,
  'look' => accent,
  'unsupported' => CupertinoColors.systemOrange,
  _ => CupertinoColors.secondaryLabel.resolveFrom(context),
};

class _Numbers extends StatelessWidget {
  const _Numbers(this.entry, this.result, this.again);
  final Entry entry;
  final Result? result;
  final VoidCallback again;

  @override
  Widget build(BuildContext context) {
    final r = result;
    final lines = r == null ? const <String>[] : _lines(r);
    return Container(
      width: double.infinity,
      constraints: const BoxConstraints(maxHeight: 220),
      padding: EdgeInsets.fromLTRB(16, 10, 8, 10 + MediaQuery.viewPaddingOf(context).bottom),
      decoration: BoxDecoration(
        color: page(context),
        border: Border(top: BorderSide(color: line(context), width: 0.5)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    r == null ? 'Running' : statusNames[r.status]!,
                    style: small.copyWith(fontWeight: FontWeight.w600, color: statusColor(context, r?.status)),
                  ),
                  Text(
                    r == null || lines.isEmpty ? entry.does : lines.join('\n'),
                    style: small.copyWith(color: soft(context)),
                  ),
                ],
              ),
            ),
          ),
          if (r != null)
            CupertinoButton(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              minimumSize: const Size(44, 32),
              onPressed: again,
              child: const Text('Again', style: TextStyle(fontSize: 15, color: accent)),
            ),
        ],
      ),
    );
  }

  List<String> _lines(Result r) {
    String f(num v) => v is int || v == v.roundToDouble() ? '${v.round()}' : v.toStringAsFixed(v.abs() < 10 ? 2 : 1);
    return [
      if (r.reason.isNotEmpty) r.reason,
      for (final m in r.metrics.entries) '${m.key}: ${f(m.value)} ${entry.units[m.key] ?? ''}'.trim(),
      for (final s in r.samples.entries)
        if (entry.units.containsKey(s.key))
          '${s.key}: ${f(_middle(s.value))} ${entry.units[s.key]} in the middle of ${s.value.length}',
      for (final s in r.frames.entries)
        if (s.value.isNotEmpty)
          '${s.key == 'all' ? '' : '${s.key}: '}'
              '${f(1000 * s.value.length / s.value.fold(0.0, (a, b) => a + b))} frames a second, longest ${f(s.value.reduce(max))} ms',
      if (r.notes.isNotEmpty) r.notes,
    ];
  }

  static num _middle(List<num> v) => ([...v]..sort())[v.length ~/ 2];
}

/// Runs tests one after the other, each on its own page.
abstract final class Runner {
  static Future<void> start(NavigatorState navigator, List<Entry> entries) async {
    final run = Run.instance;
    if (run.busy) return;
    run.setBusy(true);
    try {
      for (final e in entries) {
        if (e.kind == Kind.hand) {
          await run.add(
            Result(e.id)
              ..status = 'skip'
              ..reason = 'needs a person',
          );
          continue;
        }
        var closed = false;
        final route = PageRouteBuilder<void>(
          transitionDuration: Duration.zero,
          reverseTransitionDuration: Duration.zero,
          pageBuilder: (_, _, _) => TestPage(e, auto: true),
        );
        unawaited(route.popped.then((_) => closed = true));
        unawaited(navigator.push(route));
        await route.popped;
        for (var i = 0; i < 3; i++) {
          WidgetsBinding.instance.scheduleFrame();
          await WidgetsBinding.instance.endOfFrame;
        }
        final last = run.results.values.where((r) => r.id.split('@').first == e.id).lastOrNull;
        if (last != null && TestPage.broken.isNotEmpty) {
          TestPage.judge(last, when: 'while its page closed: ', known: allTests[e.id]!.known);
          await run.add(last);
        }
        if (closed && !run.results.containsKey(e.id)) break;
      }
    } finally {
      await run.keep(done: true);
      run.setBusy(false);
    }
  }

  static List<Entry> chosen({List<String> only = const [], List<String> skip = const []}) => [
    for (final e in catalogue)
      if (!e.byRunner &&
          (only.isEmpty || only.contains(e.id) || only.contains(e.group)) &&
          !skip.contains(e.id) &&
          !skip.contains(e.group))
        e,
  ];
}
