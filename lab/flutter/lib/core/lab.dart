import 'dart:async';
import 'dart:math';

import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import 'collector.dart';
import 'host.dart' as host;
import 'model.dart';
import 'run.dart';

/// Whether Apple's iOS 26 controls and glass can be there. Only the app's own widget tests set it.
bool onGlassPhone = host.isIOS && host.iosMajor >= 26;

class LabTest {
  const LabTest(this.how, this.run, {this.notes = '', this.variants = const {}, this.known = const {}});

  final String how, notes;
  final Future<void> Function(Lab lab) run;

  /// Other ways to do the same on an iPhone with iOS 26. Each is saved as `<id>@<name>`, see lab/SPEC.md.
  final Map<String, LabTest> variants;

  /// Framework errors that aren't this test's fault: a part of the error's text, and the note that takes its place.
  final Map<String, String> known;
}

typedef Tests = Map<String, LabTest>;

/// What a running test can do: put widgets on its page, move time, take pictures, keep numbers.
class Lab {
  Lab(
    this.entry, {
    required this.auto,
    required this.vsync,
    required this.context,
    required this.areaKey,
    this.variant = '',
  }) : result = Result(variant.isEmpty ? entry.id : '${entry.id}@$variant');

  final Entry entry;
  final String variant;
  final bool auto;
  final TickerProvider vsync;

  /// The page's context, for tests that push whole screens.
  final BuildContext context;
  final GlobalKey areaKey;
  final Result result;

  final scene = ValueNotifier<Widget>(const SizedBox());

  /// Seconds since the current motion began. Widgets listen to it.
  final t = ValueNotifier<double>(0);

  final _tickers = <Ticker>[];
  final _cleanups = <VoidCallback>[];
  final _notes = <String>[];
  bool _closed = false;

  Collector get collector => Run.instance.collector;
  bool get closed => _closed;

  set how(String value) => result.how = value;

  /// Call it when the system runs the motion by itself. Otherwise Dart works out every frame.
  void systemMoves() => result.animatedBy = 'system';

  void note(String text) {
    if (text.isNotEmpty) _notes.add(text);
  }

  String get notes => _notes.join(' ');

  void onClose(VoidCallback f) => _cleanups.add(f);

  void close() {
    if (_closed) return;
    _closed = true;
    for (final ticker in _tickers) {
      ticker.dispose();
    }
    for (final f in _cleanups.reversed) {
      try {
        f();
      } catch (e) {
        collector.log('${entry.id} cleaning up: $e');
      }
    }
  }

  void alive() {
    if (_closed) throw const Closed();
  }

  void check(bool ok, String otherwise) {
    if (!ok) throw Failure(otherwise);
  }

  void needCollector() {
    if (!collector.there) throw const Skip('no collector');
  }

  Rect get area {
    final box = areaKey.currentContext?.findRenderObject() as RenderBox?;
    if (box == null || !box.hasSize) return Rect.zero;
    return box.localToGlobal(Offset.zero) & box.size;
  }

  Size get size => area.size;

  Rect get screen => Offset.zero & MediaQuery.sizeOf(context);

  NavigatorState get navigator => Navigator.of(context);

  Future<void> show(Widget widget, {int settle = 0}) async {
    alive();
    scene.value = KeyedSubtree(key: UniqueKey(), child: widget);
    await frames(2);
    if (settle > 0) await wait(settle);
  }

  Future<void> frames([int n = 1]) async {
    for (var i = 0; i < n; i++) {
      WidgetsBinding.instance.scheduleFrame();
      await WidgetsBinding.instance.endOfFrame;
    }
    alive();
  }

  Future<void> wait(int ms) async {
    await Future<void>.delayed(Duration(milliseconds: ms));
    alive();
  }

  Future<double> painted() async {
    WidgetsBinding.instance.scheduleFrame();
    final at = await host.FrameWatch.instance.painted();
    alive();
    return at;
  }

  /// Waits until [ready], looking after every frame.
  Future<void> until(bool Function() ready, {int limit = 10000, required String otherwise}) async {
    final clock = Stopwatch()..start();
    while (!ready()) {
      if (clock.elapsedMilliseconds > limit) throw Failure(otherwise);
      await frames();
    }
  }

  /// Asks the collector for a picture and waits for its answer.
  Future<void> shot(String phase, {Rect? rect, GlobalKey? of, int settle = 150}) async {
    await wait(settle);
    if (!auto) return wait(500);
    final box = of?.currentContext?.findRenderObject() as RenderBox?;
    final r = rect ?? (box != null ? box.localToGlobal(Offset.zero) & box.size : area);
    await collector.shot(entry.id, variant.isEmpty ? phase : '$phase@$variant', r, View.of(context).devicePixelRatio);
    alive();
  }

  void metric(String name, num value) => result.metrics[name] = value;
  void sample(String name, num value) => (result.samples[name] ??= []).add(value);

  /// Moves [t] on from [from] by [seconds] and stops there. Nothing is measured.
  Future<void> play(double seconds, {double from = 0, void Function(double t)? tick}) =>
      _move(seconds, start: from, tick: tick);

  /// Stands still at [seconds], for a picture of a motion.
  Future<void> hold(double seconds) async {
    t.value = seconds;
    await frames(2);
  }

  /// Moves [t] and saves the time between drawn frames, without the first 0.3 s.
  Future<void> measure(double seconds, {String key = 'all', void Function(double t)? tick}) =>
      _move(seconds, key: key, tick: tick);

  /// Lets [t] run while [body] works, and measures the frames meanwhile.
  Future<void> measureWhile(Future<void> Function() body, {String key = 'all'}) =>
      _move(double.infinity, key: key, body: body);

  Future<void> _move(
    double seconds, {
    double start = 0,
    String? key,
    void Function(double t)? tick,
    Future<void> Function()? body,
  }) async {
    alive();
    final watch = host.FrameWatch.instance;
    final done = Completer<void>();
    int? from;
    var to = 0;
    Object? error;
    StackTrace? trace;
    if (key != null) watch.begin();
    final ticker = vsync.createTicker((elapsed) {
      final s = elapsed.inMicroseconds / 1e6;
      if (from == null && s >= 0.3) from = watch.mark();
      t.value = start + min(s, seconds);
      tick?.call(t.value);
      if (s >= seconds && !done.isCompleted) done.complete();
    });
    _tickers.add(ticker);
    unawaited(ticker.start().orCancel.catchError((_) {}));
    if (body != null) {
      unawaited(
        body()
            .catchError((Object e, StackTrace s) {
              error = e;
              trace = s;
            })
            .whenComplete(() {
              if (!done.isCompleted) done.complete();
            }),
      );
    }
    onClose(() {
      if (!done.isCompleted) done.complete();
    });
    await done.future;
    if (_closed) throw const Closed();
    to = watch.mark();
    await WidgetsBinding.instance.endOfFrame;
    ticker.stop();
    if (error != null) Error.throwWithStackTrace(error!, trace!);
    if (key != null) {
      final set = await watch.between(from ?? to, to);
      check(set.gaps.isNotEmpty, 'No frame was drawn while measuring.');
      result.frameSource = host.frameSource;
      result.frames[key] = set.gaps;
      if (set.js.isNotEmpty) result.framesJs[key] = set.js;
      for (final e in set.extra.entries) {
        if (e.value.isNotEmpty) result.samples[key == 'all' ? e.key : '${e.key}_$key'] = e.value;
      }
    }
    alive();
  }

  /// Keeps a page that needs a person open until it is closed.
  Future<void> stay(Widget widget) async {
    await show(widget);
    result.status = 'look';
    if (auto) return;
    final done = Completer<void>();
    onClose(done.complete);
    await done.future;
  }

  /// Runs [f] and gives the milliseconds it took.
  static double timed(VoidCallback f) {
    final a = host.now();
    f();
    return host.now() - a;
  }
}
