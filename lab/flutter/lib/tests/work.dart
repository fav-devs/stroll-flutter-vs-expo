import 'dart:isolate';

import 'package:flutter/foundation.dart';

import '../core/host.dart' as host;
import '../core/lab.dart';
import '../core/model.dart';
import '../core/run.dart';
import 'motion.dart' show Turning;

int _primes() {
  const n = 2000000;
  final out = Uint8List(n);
  for (var i = 2; i * i < n; i++) {
    if (out[i] == 0) {
      for (var j = i * i; j < n; j += i) {
        out[j] = 1;
      }
    }
  }
  var count = 0;
  for (var i = 2; i < n; i++) {
    count += 1 - out[i];
  }
  return count;
}

List<int> _numbers() {
  final gen = Gen();
  return List.generate(200000, (_) => gen.next(), growable: false);
}

bool _sorted(List<int> a) {
  for (var i = 1; i < a.length; i++) {
    if (a[i - 1] > a[i]) return false;
  }
  return true;
}

const _n = 160;

Float64List _matrix(int seed) {
  final m = Float64List(_n * _n);
  for (var i = 0; i < m.length; i++) {
    m[i] = ((i * 7 + seed) % 100) / 10;
  }
  return m;
}

Float64List _multiply(Float64List a, Float64List b) {
  final c = Float64List(_n * _n);
  for (var i = 0; i < _n; i++) {
    for (var j = 0; j < _n; j++) {
      var sum = 0.0;
      for (var k = 0; k < _n; k++) {
        sum += a[i * _n + k] * b[k * _n + j];
      }
      c[i * _n + j] = sum;
    }
  }
  return c;
}

/// One warm-up, then 10 rounds. [prepare] is not timed.
Future<void> _rounds<T, R>(Lab lab, T Function() prepare, R Function(T) work, bool Function(R) right) async {
  for (var i = 0; i < 11; i++) {
    final input = prepare();
    late R answer;
    final ms = Lab.timed(() => answer = work(input));
    lab.check(right(answer), 'The answer was wrong.');
    if (i > 0) lab.sample('ms', ms);
    await lab.wait(16);
  }
}

List<double> _primesAway() {
  final clock = Stopwatch(), all = Stopwatch()..start();
  final out = <double>[];
  for (var i = 0; i < 11 || all.elapsedMilliseconds < 1500; i++) {
    clock
      ..reset()
      ..start();
    final n = _primes();
    clock.stop();
    if (n != 148933) throw const Failure('The answer was wrong.');
    if (i > 0) out.add(clock.elapsedMicroseconds / 1000);
  }
  return out;
}

Future<List<double>> _inIsolate() => Isolate.run(_primesAway);

const _dart = kIsWeb
    ? 'Dart compiled to JavaScript.'
    : 'Dart, compiled ahead of time in release builds, just in time in debug ones.';

final Tests workTests = {
  'work.primes': LabTest(
    'drawn',
    (lab) => _rounds(lab, () => 0, (_) => _primes(), (n) => n == 148933),
    notes: '$_dart Uint8List.',
  ),
  'work.sort': LabTest('drawn', (lab) {
    final numbers = _numbers();
    return _rounds(lab, () => List.of(numbers, growable: false), (a) => a..sort(), _sorted);
  }, notes: '$_dart List<int>.sort().'),
  'work.matrix': LabTest('drawn', (lab) {
    final a = _matrix(1), b = _matrix(3);
    var expected = 0.0;
    for (var k = 0; k < _n; k++) {
      expected += a[5 * _n + k] * b[k * _n + 7];
    }
    return _rounds(lab, () => 0, (_) => _multiply(a, b), (c) => c[5 * _n + 7] == expected);
  }, notes: '$_dart Flat Float64Lists.'),
  'work.text': LabTest('drawn', (lab) async {
    final gen = Gen(), words = [for (var i = 0; i < 50000; i++) 'w${gen.next() % 5000}'];
    var distinct = 0;
    await _rounds(
      lab,
      () => words,
      (w) {
        final seen = <String, int>{};
        for (final part in w.join(' ').split(' ')) {
          seen[part] = (seen[part] ?? 0) + 1;
        }
        return seen;
      },
      (seen) {
        distinct = seen.length;
        return seen.values.fold(0, (a, b) => a + b) == 50000;
      },
    );
    lab.note('$distinct distinct words.');
  }, notes: _dart),
  'work.bridge': LabTest(
    'system',
    (lab) async {
      if (!host.isIOS) {
        throw const Impossible(
          'There is no native side here: in a browser Dart is the page’s own JavaScript and calls it directly.',
        );
      }
      for (var round = 0; round < 11; round++) {
        final start = host.now();
        for (var i = 0; i < 1000; i++) {
          await nativeChannel.invokeMethod<void>('ping');
        }
        if (round > 0) lab.sample('each_us', host.now() - start);
        await lab.wait(16);
      }
      final direct = host.directCall();
      if (direct != null) {
        for (var round = 0; round < 11; round++) {
          final ms = Lab.timed(() {
            for (var i = 0; i < 1000; i++) {
              direct();
            }
          });
          if (round > 0) lab.sample('direct_us', ms);
        }
      }
    },
    notes:
        'each_us is an empty Swift method through a MethodChannel, waited for each time. direct_us is ${host.directHow}, a call without waiting, for C functions.',
  ),
  'work.away': LabTest('drawn', (lab) async {
    if (kIsWeb) {
      throw const Impossible(
        'A browser gives Dart no isolates. A web worker would have to be a second program in JavaScript.',
      );
    }
    await lab.show(Turning(lab.t), settle: 200);
    late List<double> times;
    await lab.measureWhile(() async {
      times = await _inIsolate();
      await lab.wait(400);
    });
    for (final ms in times) {
      lab.sample('ms', ms);
    }
  }, notes: '$_dart Isolate.run, one more thread with its own memory. ms is measured inside it.'),
};
