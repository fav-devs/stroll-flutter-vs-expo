import 'dart:async';
import 'dart:convert';
import 'dart:isolate';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:web_socket_channel/web_socket_channel.dart';

import '../core/host.dart' as host;
import '../core/lab.dart';
import '../core/model.dart';
import 'motion.dart' show Turning;

class Person {
  Person.fromJson(Map<String, dynamic> j)
    : id = j['id'] as int,
      name = j['name'] as String,
      email = j['email'] as String,
      active = j['active'] as bool,
      score = (j['score'] as num).toDouble(),
      age = j['age'] as int,
      created = DateTime.parse(j['created'] as String),
      tags = (j['tags'] as List).cast<String>().toList(growable: false),
      city = (j['place'] as Map<String, dynamic>)['city'] as String,
      lat = ((j['place'] as Map<String, dynamic>)['lat'] as num).toDouble(),
      lng = ((j['place'] as Map<String, dynamic>)['lng'] as num).toDouble();
  final int id, age;
  final String name, email, city;
  final bool active;
  final double score, lat, lng;
  final DateTime created;
  final List<String> tags;
}

List<Person> _people(String text) => [
  for (final p in (jsonDecode(text) as Map<String, dynamic>)['items'] as List)
    Person.fromJson(p as Map<String, dynamic>),
];

int _count(String text) => _people(text).length;

const _http = 'package:http';

Future<http.Client> _client(Lab lab) async {
  lab.needCollector();
  final client = http.Client();
  lab.onClose(client.close);
  await client.get(_at(lab, '/net/json?n=1'));
  return client;
}

Uri _at(Lab lab, String path) => Uri.parse(lab.collector.at(path));

final Tests netTests = {
  'net.small': LabTest('library', (lab) async {
    final client = await _client(lab);
    for (var i = 0; i < 50; i++) {
      final start = host.now();
      final r = await client.get(_at(lab, '/net/json?n=1'));
      lab.sample('each_ms', host.now() - start);
      lab.check(r.statusCode == 200 && _count(r.body) == 1, 'Request ${i + 1} was wrong.');
    }
  }, notes: _http),
  'net.many': LabTest('library', (lab) async {
    final client = await _client(lab);
    final start = host.now();
    final all = await Future.wait([for (var i = 0; i < 40; i++) client.get(_at(lab, '/net/json?n=20'))]);
    lab
      ..metric('all_ms', host.now() - start)
      ..check(all.every((r) => _count(r.body) == 20), 'An answer was wrong.');
  }, notes: '$_http, all at once with Future.wait.'),
  'net.big': LabTest('library', (lab) async {
    final client = await _client(lab);
    for (var i = 0; i < 5; i++) {
      final a = host.now();
      final text = (await client.get(_at(lab, '/net/json?n=20000'))).body;
      final b = host.now();
      final people = _people(text);
      final c = host.now();
      lab
        ..check(people.length == 20000 && people.last.id >= 0, '${people.length} people came.')
        ..sample('text_ms', b - a)
        ..sample('parse_ms', c - b);
      await lab.wait(50);
    }
  }, notes: '$_http. dart:convert into typed classes, on the main isolate.'),
  'net.smooth': LabTest(
    'library',
    (lab) async {
      final client = await _client(lab);
      await lab.show(Turning(lab.t), settle: 200);
      await lab.measureWhile(() async {
        await lab.wait(300);
        final clock = Stopwatch()..start();
        for (var i = 0; i < 2 || clock.elapsedMilliseconds < 1500; i++) {
          final text = (await client.get(_at(lab, '/net/json?n=20000'))).body;
          final n = kIsWeb ? _count(text) : await _away(text);
          lab.check(n == 20000, '$n people came.');
        }
        await lab.wait(200);
      });
    },
    notes: kIsWeb
        ? '$_http. A browser gives Dart no isolates, so the text is parsed on the main thread.'
        : '$_http. The text is parsed in another isolate with Isolate.run, as Flutter’s guide advises for big answers. net.big parses on the main one.',
  ),
  'net.up': LabTest('library', (lab) async {
    final client = await _client(lab);
    final bytes = Uint8List(5 * 1024 * 1024), gen = Gen();
    for (var i = 0; i < bytes.length; i++) {
      bytes[i] = gen.next() & 0xFF;
    }
    for (var i = 0; i < 3; i++) {
      final start = host.now();
      final r = await client.post(
        _at(lab, '/net/upload'),
        headers: {'Content-Type': 'application/octet-stream'},
        body: bytes,
      );
      lab.sample('up_ms', host.now() - start);
      final got = (jsonDecode(r.body) as Map)['bytes'];
      lab.check(got == bytes.length, 'The collector got $got of ${bytes.length} bytes.');
    }
  }, notes: _http),
  'net.stop': LabTest('library', (lab) async {
    final client = await _client(lab);
    Future<int> count() async => (jsonDecode((await client.get(_at(lab, '/net/aborted'))).body) as Map)['count'] as int;
    final before = await count();
    final stop = Completer<void>();
    var heard = false, stopped = false;
    final request = http.AbortableRequest('GET', _at(lab, '/net/delay?ms=5000'), abortTrigger: stop.future);
    unawaited(
      client
          .send(request)
          .then((_) => heard = true, onError: (Object e) => stopped = e is http.RequestAbortedException),
    );
    await lab.wait(100);
    stop.complete();
    await lab.wait(700);
    final after = await count();
    final ok = !heard && stopped && after > before;
    lab.metric('stopped', ok ? 1 : 0);
    lab.check(ok, heard ? 'The answer came anyway.' : 'The collector counted ${after - before} stopped requests.');
  }, notes: '$_http, AbortableRequest.'),
  'net.errors': LabTest('library', (lab) async {
    final client = await _client(lab);
    final ways = <String, bool>{};
    for (final code in [404, 500]) {
      ways['$code'] = (await client.get(_at(lab, '/net/status?code=$code'))).statusCode == code;
    }
    try {
      await client.get(Uri.parse('http://127.0.0.1:59999/')).timeout(const Duration(seconds: 5));
      ways['dead port'] = false;
    } on http.ClientException {
      ways['dead port'] = true;
    }
    try {
      await client.get(_at(lab, '/net/delay?ms=4000')).timeout(const Duration(seconds: 1));
      ways['timeout'] = false;
    } on TimeoutException {
      ways['timeout'] = true;
    }
    try {
      jsonDecode((await client.get(_at(lab, '/net/broken'))).body);
      ways['broken JSON'] = false;
    } on FormatException {
      ways['broken JSON'] = true;
    }
    final good = ways.values.where((v) => v).length;
    lab.metric('handled', good);
    lab.check(
      good == 5,
      'Not an ordinary error: ${[for (final w in ways.entries)
        if (!w.value) w.key].join(', ')}.',
    );
  }, notes: '$_http: status codes, ClientException, TimeoutException, FormatException.'),
  'net.socket': LabTest('library', (lab) async {
    lab.needCollector();
    final socket = WebSocketChannel.connect(lab.collector.socket('/net/ws'));
    await socket.ready.timeout(const Duration(seconds: 5));
    final answers = StreamIterator(socket.stream);
    for (var i = 0; i < 200; i++) {
      final start = host.now();
      socket.sink.add('echo $i');
      final more = await answers.moveNext();
      lab.sample('echo_ms', host.now() - start);
      lab.check(more && answers.current == 'echo $i', 'Echo $i was wrong.');
    }
    await socket.sink.close();
  }, notes: 'web_socket_channel'),
  'net.stream': LabTest('library', (lab) async {
    final client = await _client(lab);
    final start = host.now();
    final answer = await client.send(http.Request('GET', _at(lab, '/net/stream')));
    var parts = 0, bytes = 0;
    await for (final part in answer.stream) {
      if (parts++ == 0) lab.metric('first_ms', host.now() - start);
      bytes += part.length;
    }
    lab
      ..metric('parts', parts > 20 ? 20 : parts)
      ..note('$parts pieces, $bytes bytes.')
      ..check(parts > 1, 'The answer came in one piece.');
  }, notes: '$_http, Client.send.'),
};

Future<int> _away(String text) => Isolate.run(() => _count(text));
