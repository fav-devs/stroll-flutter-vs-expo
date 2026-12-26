import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';
import 'dart:typed_data';
import 'dart:ui_web' as ui_web;

import 'package:flutter/widgets.dart';
import 'package:sqflite_common_ffi_web/sqflite_ffi_web.dart';
import 'package:sqflite_common/sqlite_api.dart';
import 'package:web/web.dart' as web;

const frameSource = 'raf';

double now() => web.window.performance.now();

const isPhone = false;
const isIOS = false;
const iosMajor = 0;

/// `?server=`, or the page's own origin when the collector serves the app itself.
String? addressFromPage() {
  final page = Uri.parse(web.window.location.href);
  final given = page.queryParameters['server'];
  if (given != null && given.isNotEmpty) return given;
  return page.path.startsWith('/app/') ? page.origin : null;
}

Future<Map<String, Object>> deviceFacts() async {
  final agent = web.window.navigator.userAgent;
  final browser = RegExp(r'(Edg|OPR|Firefox|HeadlessChrome|Chrome|Version)/([\d.]+)').firstMatch(agent);
  final name = switch (browser?.group(1)) {
    'Edg' => 'Edge',
    'OPR' => 'Opera',
    'Version' => 'Safari',
    null => agent,
    final other => other,
  };
  return {
    'platform': 'web',
    'os': '$name ${browser?.group(2) ?? ''}'.trim(),
    'device': RegExp(r'\(([^)]*)\)').firstMatch(agent)?.group(1) ?? agent,
    'simulator': false,
  };
}

/// Browsers don't tell the screen's rate, so this counts frames for a third of a second.
Future<double?> measureHz() async {
  final gaps = <double>[];
  var last = await _nextFrame();
  for (var i = 0; i < 20; i++) {
    final t = await _nextFrame();
    gaps.add(t - last);
    last = t;
  }
  gaps.sort();
  return (1000 / gaps[gaps.length ~/ 2]).roundToDouble();
}

Future<double> _nextFrame() {
  final done = Completer<double>();
  web.window.requestAnimationFrame(((JSNumber t) => done.complete(t.toDartDouble)).toJS);
  return done.future;
}

const _key = 'lab:flutter';

Future<List<String>> savedRuns() async {
  final text = web.window.localStorage.getItem(_key);
  if (text == null) return [];
  return [for (final run in jsonDecode(text) as List) jsonEncode(run)].reversed.toList();
}

Future<void> saveRun(String run, String json) async {
  final all = [
    for (final old in (await savedRuns()).reversed)
      if ((jsonDecode(old) as Map)['run'] != run) old,
    json,
  ];
  var keep = all.length > 5 ? all.sublist(all.length - 5) : all;
  while (true) {
    try {
      web.window.localStorage.setItem(_key, '[${keep.join(',')}]');
      return;
    } catch (_) {
      if (keep.length == 1) rethrow;
      keep = keep.sublist(1);
    }
  }
}

Future<void> shareRun(String run, Rect origin) async {
  for (final json in await savedRuns()) {
    if ((jsonDecode(json) as Map)['run'] != run) continue;
    final url = web.URL.createObjectURL(web.Blob([json.toJS].toJS, web.BlobPropertyBag(type: 'application/json')));
    web.HTMLAnchorElement()
      ..href = url
      ..download = '$run.json'
      ..click();
    web.URL.revokeObjectURL(url);
    return;
  }
}

/// Release builds for browsers never report that the first frame was drawn.
Future<void> firstFrame() => FrameWatch.instance.painted();

/// Frame times from requestAnimationFrame.
class FrameWatch {
  FrameWatch._();
  static final instance = FrameWatch._();

  final _times = <double>[];
  bool _on = false;

  void begin() {
    _times.clear();
    if (_on) return;
    _on = true;
    void tick(JSNumber t) {
      if (!_on) return;
      _times.add(t.toDartDouble);
      web.window.requestAnimationFrame(tick.toJS);
    }

    web.window.requestAnimationFrame(tick.toJS);
  }

  int mark() => _times.length;

  Future<FrameSet> between(int from, int to) async {
    _on = false;
    final times = _times.sublist(from, to.clamp(from, _times.length));
    return FrameSet([for (var i = 1; i < times.length; i++) times[i] - times[i - 1]], const [], const {});
  }

  /// Flutter draws inside the browser's frame, so the next one is the first after the picture is out.
  Future<double> painted() async {
    await WidgetsBinding.instance.endOfFrame;
    await _nextFrame();
    return now();
  }
}

class FrameSet {
  const FrameSet(this.gaps, this.js, this.extra);
  final List<double> gaps, js;
  final Map<String, List<double>> extra;
}

Future<({double write, double read, bool same})> fileRound(Uint8List bytes) async {
  final root = await web.window.navigator.storage.getDirectory().toDart;
  final handle = await root.getFileHandle('lab-10mb.bin', web.FileSystemGetFileOptions(create: true)).toDart;
  final a = now();
  final writer = await handle.createWritable().toDart;
  await writer.write(bytes.toJS).toDart;
  await writer.close().toDart;
  final b = now();
  final back = (await (await handle.getFile().toDart).arrayBuffer().toDart).toDart.asUint8List();
  final c = now();
  await root.removeEntry('lab-10mb.bin').toDart;
  var same = back.length == bytes.length;
  for (var i = 0; same && i < back.length; i++) {
    same = back[i] == bytes[i];
  }
  return (write: b - a, read: c - b, same: same);
}

const fileHow = "The browser's private files (OPFS) through package:web";
const sqlHow = 'sqflite_common_ffi_web: SQLite as WebAssembly, saved in IndexedDB';

Future<Database> openLabDatabase(OpenDatabaseOptions options) async {
  await databaseFactoryFfiWeb.deleteDatabase('lab.db');
  return databaseFactoryFfiWeb.openDatabase('lab.db', options: options);
}

void Function()? directCall() => null;
const directHow = '';

int _views = 0;

Widget _element(web.HTMLElement element) {
  final type = 'lab-element-${_views++}';
  element.style
    ..width = '100%'
    ..height = '100%'
    ..border = '0';
  ui_web.platformViewRegistry.registerViewFactory(type, (int id) => element);
  return HtmlElementView(viewType: type);
}

Widget? webPage(String url, VoidCallback ready) => _element(
  web.HTMLIFrameElement()
    ..src = url
    ..onload = ((web.Event _) => ready()).toJS,
);

Widget? webVideo(String url, VoidCallback ready) => _element(
  web.HTMLVideoElement()
    ..controls = true
    ..muted = true
    ..playsInline = true
    ..src = url
    ..onloadeddata = ((web.Event _) => ready()).toJS,
);
