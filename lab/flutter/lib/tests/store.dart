import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common/sqlite_api.dart';

import '../core/host.dart' as host;
import '../core/lab.dart';
import '../core/model.dart';
import '../core/run.dart';

final Tests storeTests = {
  'store.keys': LabTest('library', (lab) async {
    final prefs = SharedPreferencesAsync();
    for (var round = 0; round < 5; round++) {
      final a = host.now();
      for (var i = 0; i < 500; i++) {
        await prefs.setString('lab.key.$i', 'value $i of round $round');
      }
      final b = host.now();
      var good = 0;
      for (var i = 0; i < 500; i++) {
        if (await prefs.getString('lab.key.$i') == 'value $i of round $round') good++;
      }
      final c = host.now();
      lab
        ..check(good == 500, 'Only $good of 500 values were right.')
        ..sample('write_ms', b - a)
        ..sample('read_ms', c - b);
    }
    await prefs.clear(allowList: {for (var i = 0; i < 500; i++) 'lab.key.$i'});
  }, notes: 'shared_preferences, SharedPreferencesAsync: one call to the system per value, waited for one by one.'),
  'store.file': LabTest('system', (lab) async {
    final bytes = Uint8List(10 * 1024 * 1024), gen = Gen();
    for (var i = 0; i < bytes.length; i++) {
      bytes[i] = gen.next() & 0xFF;
    }
    for (var round = 0; round < 5; round++) {
      final r = await host.fileRound(bytes);
      lab
        ..check(r.same, 'The file came back different.')
        ..sample('write_ms', r.write)
        ..sample('read_ms', r.read);
      await lab.wait(20);
    }
  }, notes: '${host.fileHow}.'),
  'store.sql': LabTest('library', (lab) async {
    const rows = 5000;
    final db = await host.openLabDatabase(
      OpenDatabaseOptions(
        version: 1,
        onCreate: (db, _) async {
          await db.execute('CREATE TABLE walk (id INTEGER PRIMARY KEY, name TEXT, steps INTEGER)');
          await db.execute('CREATE INDEX walk_name ON walk (name)');
        },
      ),
    );
    try {
      final gen = Gen(), steps = [for (var i = 0; i < rows; i++) gen.next() % 20000];
      final a = host.now();
      await db.transaction((t) async {
        final batch = t.batch();
        for (var i = 0; i < rows; i++) {
          batch.rawInsert('INSERT INTO walk (id, name, steps) VALUES (?, ?, ?)', [i, 'walk $i', steps[i]]);
        }
        await batch.commit(noResult: true);
      });
      final b = host.now();
      for (var i = 0; i < 200; i++) {
        final n = (i * 7919) % rows;
        final found = await db.rawQuery('SELECT id, steps FROM walk WHERE name = ?', ['walk $n']);
        lab.check(found.length == 1 && found.first['steps'] == steps[n], 'Look-up $i was wrong.');
      }
      final c = host.now();
      final sum = (await db.rawQuery('SELECT SUM(steps) AS sum FROM walk')).first['sum'];
      final d = host.now();
      lab
        ..check(sum == steps.fold<int>(0, (x, y) => x + y), 'The sum was wrong.')
        ..metric('insert_ms', b - a)
        ..metric('find_ms', c - b)
        ..metric('sum_ms', d - c);
    } finally {
      await db.close();
    }
  }, notes: '${host.sqlHow}.'),
  'store.secret': LabTest(
    'library',
    (lab) async {
      const secrets = FlutterSecureStorage();
      for (var i = 0; i < 20; i++) {
        final start = host.now();
        await secrets.write(key: 'lab.secret', value: 'secret $i');
        final back = await secrets.read(key: 'lab.secret');
        await secrets.delete(key: 'lab.secret');
        lab.sample('round_ms', host.now() - start);
        lab.check(back == 'secret $i', 'The secret came back as $back.');
      }
      lab.check(await secrets.read(key: 'lab.secret') == null, 'The secret was not deleted.');
    },
    notes: kIsWeb
        ? 'flutter_secure_storage: encrypted in localStorage, a browser has no keychain for this.'
        : 'flutter_secure_storage, the keychain.',
  ),
  'store.keep': LabTest('library', (lab) async {
    const key = 'lab.keep';
    final prefs = SharedPreferencesAsync();
    final last = await prefs.getString(key), mine = Run.instance.name;
    if (last != mine) await prefs.setString(key, mine);
    lab.check(await prefs.getString(key) == mine, 'The new value was not kept.');
    if (last == null) {
      throw const Skip('nothing was saved before: open the app again and run this once more');
    }
    lab.metric('kept', last == mine ? 0 : 1);
    lab.note(last == mine ? 'Written by this launch.' : 'Found $last.');
  }, notes: 'shared_preferences.'),
};
