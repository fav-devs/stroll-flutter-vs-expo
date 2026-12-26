import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'catalogue.dart';
import 'collector.dart';
import 'host.dart' as host;
import 'model.dart';

const nativeChannel = MethodChannel('lab/native');

/// Everything about this launch of the app: its results so far, where they are kept and sent.
class Run extends ChangeNotifier {
  Run._() {
    final t = _started;
    String two(int n) => '$n'.padLeft(2, '0');
    final tail = Random().nextInt(0x10000).toRadixString(16).padLeft(4, '0');
    name = 'flutter-${t.year}${two(t.month)}${two(t.day)}-${two(t.hour)}${two(t.minute)}${two(t.second)}-$tail';
    collector = Collector(name);
  }
  static final instance = Run._();

  final _started = DateTime.now().toUtc();
  late final String name;
  late final Collector collector;
  final results = <String, Result>{};

  /// Badges of the last saved run, until a test runs again.
  final earlier = <String, Result>{};
  int saved = 0;
  bool busy = false;
  String address = '';
  double _hz = 0;
  Map<String, Object> _device = const {};
  final facts = <String, Object?>{};

  static const _addressKey = 'lab.address';

  Result? badge(String id) => results[id] ?? earlier[id];

  Future<void> open() async {
    final prefs = SharedPreferencesAsync();
    final typed = await prefs.getString(_addressKey).catchError((_) => null);
    address = typed ?? host.addressFromPage() ?? (kIsWeb ? '' : 'http://127.0.0.1:8790');
    collector.address = _clean(address);
    await collector.hello();
    _device = await host.deviceFacts();
    if (host.isIOS) {
      try {
        facts.addAll(await nativeChannel.invokeMapMethod<String, Object?>('facts') ?? const {});
      } catch (e) {
        collector.log('lab/native facts: $e');
      }
    }
    final display = PlatformDispatcher.instance.views.first.display;
    _hz = (facts['hz'] as num?)?.toDouble() ?? await host.measureHz() ?? display.refreshRate;
    await _readEarlier();
    notifyListeners();
  }

  Future<void> _readEarlier() async {
    try {
      final runs = await host.savedRuns();
      if (runs.isEmpty) return;
      for (final t in (jsonDecode(runs.first) as Map)['tests'] as List) {
        final r = Result.fromJson((t as Map).cast<String, dynamic>());
        earlier[r.id] = r;
      }
      saved = earlier.keys.where((id) => !id.contains('@')).length;
    } catch (e) {
      collector.log('reading the last run: $e');
    }
  }

  String? _clean(String text) {
    var t = text.trim();
    while (t.endsWith('/')) {
      t = t.substring(0, t.length - 1);
    }
    if (t.isEmpty) return null;
    return t.contains('://') ? t : 'http://$t';
  }

  /// A new address from the home page. It is remembered.
  Future<bool> moveTo(String text) async {
    address = text.trim();
    final prefs = SharedPreferencesAsync();
    address.isEmpty ? await prefs.remove(_addressKey) : await prefs.setString(_addressKey, address);
    if (address.isEmpty) address = host.addressFromPage() ?? (kIsWeb ? '' : 'http://127.0.0.1:8790');
    collector.address = _clean(address);
    final there = await collector.hello();
    notifyListeners();
    return there;
  }

  Map<String, Object?> toJson({bool done = false}) {
    final view = PlatformDispatcher.instance.views.first;
    final size = view.physicalSize / view.devicePixelRatio;
    return {
      'schema': 1,
      'app': Collector.app,
      'run': name,
      'framework': 'Flutter ${FlutterVersion.version ?? ''}'.trim(),
      'mode': kReleaseMode ? 'release' : (kProfileMode ? 'profile' : 'debug'),
      ..._device,
      'screen': {
        'width': size.width.round(),
        'height': size.height.round(),
        'dpr': view.devicePixelRatio,
        'hz': _hz.round(),
      },
      'started': '${_started.toIso8601String().split('.').first}Z',
      'done': done,
      'tests': [
        for (final e in catalogue)
          for (final r in results.values)
            if (r.id.split('@').first == e.id) r.toJson(),
      ],
    };
  }

  Future<void> add(Result result) async {
    results[result.id] = result;
    saved = results.keys.where((id) => !id.contains('@')).length;
    notifyListeners();
    await keep();
  }

  Future<void> keep({bool done = false}) async {
    final json = toJson(done: done);
    try {
      await host.saveRun(name, jsonEncode(json));
    } catch (e) {
      collector.log('saving the run: $e');
    }
    await collector.results(json);
  }

  Future<void> share(Rect origin) async {
    await keep();
    await host.shareRun(name, origin);
  }

  void setBusy(bool value) {
    busy = value;
    notifyListeners();
  }
}
