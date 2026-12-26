import 'dart:async';
import 'dart:convert';
import 'dart:ui';

import 'package:http/http.dart' as http;

class Plan {
  Plan(Map<String, dynamic> json)
    : auto = json['auto'] == true,
      relaunch = json['relaunch'] == true,
      only = [...(json['only'] as List? ?? const []).cast<String>()],
      skip = [...(json['skip'] as List? ?? const []).cast<String>()];
  final bool auto, relaunch;
  final List<String> only, skip;
}

/// Speaks to lab/collector. Every call gives up by itself, so a missing collector never stops a test.
class Collector {
  Collector(this.run);
  static const app = 'flutter';

  final String run;
  final _client = http.Client();
  String? address;
  bool there = false;

  String at(String path) => '$address$path';

  Uri socket(String path) {
    final uri = Uri.parse(at(path));
    return uri.replace(scheme: uri.scheme == 'https' ? 'wss' : 'ws');
  }

  Future<Map<String, dynamic>?> _post(String path, Map<String, Object?> body, Duration limit) async {
    if (address == null) return null;
    try {
      final answer = await _client
          .post(
            Uri.parse(at(path)),
            headers: {'Content-Type': 'application/json'},
            body: utf8.encode(jsonEncode({'app': app, ...body})),
          )
          .timeout(limit);
      return jsonDecode(answer.body) as Map<String, dynamic>?;
    } catch (_) {
      return null;
    }
  }

  Future<bool> hello() async => there = await _post('/hello', {'run': run}, const Duration(milliseconds: 1500)) != null;

  Future<Plan?> plan() async {
    if (!there) return null;
    try {
      final answer = await _client.get(Uri.parse(at('/plan?app=$app'))).timeout(const Duration(seconds: 3));
      return Plan(jsonDecode(answer.body) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<void> shot(String test, String phase, Rect r, double dpr) async {
    if (!there) return;
    await _post('/shot', {
      'run': run,
      'test': test,
      'phase': phase,
      'rect': [r.left, r.top, r.width, r.height],
      'dpr': dpr,
    }, const Duration(seconds: 5));
  }

  Future<void> mark(String test, String what) async {
    if (!there) return;
    await _post('/mark', {'run': run, 'test': test, 'what': what}, const Duration(milliseconds: 300));
  }

  Future<void> results(Map<String, Object?> run) async {
    if (!there) return;
    await _post('/results', run, const Duration(seconds: 10));
  }

  void log(String text) {
    if (there) unawaited(_post('/log', {'text': text}, const Duration(seconds: 3)));
  }
}
