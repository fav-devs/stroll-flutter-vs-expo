import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

import 'package:lab_flutter/core/catalogue.dart';
import 'package:lab_flutter/core/glass.dart';
import 'package:lab_flutter/core/lab.dart';
import 'package:lab_flutter/core/model.dart';
import 'package:lab_flutter/core/page.dart';
import 'package:lab_flutter/core/run.dart';
import 'package:lab_flutter/main.dart';
import 'package:lab_flutter/tests/all.dart';
// ignore: implementation_imports, the only way to switch veneer on in a test
import 'package:veneer/src/core/veneer_bridge.dart';

void main() {
  final mine = [
    for (final e in catalogue)
      if (!e.byRunner) e,
  ];

  test('every test of the catalogue is there, and no other', () {
    expect(allTests.keys.toSet(), {for (final e in mine) e.id});
  });

  setUp(() {
    SharedPreferencesAsyncPlatform.instance = InMemorySharedPreferencesAsync.empty();
    Glass.standIn = true;
  });

  testWidgets('the home page lists every group', (tester) async {
    tester.view
      ..physicalSize = const Size(402 * 3, 1600 * 3)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(const LabApp());
    await tester.pump(const Duration(seconds: 1));
    for (final g in {for (final e in mine) e.group}) {
      expect(find.text(groups[g]!, skipOffstage: false), findsWidgets);
    }
  });

  for (final e in mine) {
    testWidgets('${e.id} opens', (tester) async {
      tester.view
        ..physicalSize = const Size(402 * 3, 874 * 3)
        ..devicePixelRatio = 3;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(const LabApp());
      final navigator = tester.state<NavigatorState>(find.byType(Navigator).first);
      navigator.push(PageRouteBuilder<void>(pageBuilder: (_, _, _) => TestPage(e)));
      for (var i = 0; i < 12; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
      expect(find.text(e.title, skipOffstage: false), findsWidgets);
      expect(tester.takeException(), isNull);
      navigator.popUntil((r) => r.isFirst);
      for (var i = 0; i < 12; i++) {
        await tester.pump(const Duration(seconds: 1));
      }
      await tester.pumpWidget(const SizedBox());
      await tester.pump(const Duration(seconds: 11));
    });
  }

  /// Runs on a made-up iPhone: the packages' real widgets are built, and what they ask iOS for is written down.
  group('on an iPhone with iOS 26', () {
    for (final e in mine.where(
      (e) => e.kind != Kind.hand && const ['ui', 'glass', 'camera', 'share'].contains(e.group),
    )) {
      testWidgets('${e.id} builds, and leaves nothing behind', (tester) async {
        debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
        onGlassPhone = true;
        tester.view
          ..physicalSize = const Size(402 * 3, 874 * 3)
          ..devicePixelRatio = 3;
        addTearDown(tester.view.reset);
        final shown = <String>{};
        final messenger = tester.binding.defaultBinaryMessenger;
        messenger.setMockMethodCallHandler(SystemChannels.platform_views, (call) async {
          if (call.method == 'create') {
            final id = (call.arguments as Map)['id'];
            shown.add('view $id');
            messenger.setMockMethodCallHandler(MethodChannel('lab/glass/$id'), (_) async => null);
          }
          if (call.method == 'dispose') shown.remove('view ${call.arguments}');
          return null;
        });
        messenger.setMockMethodCallHandler(const MethodChannel('veneer'), (call) async {
          if (call.method == 'attach') return <String, Object?>{};
          if (call.method == 'configureShape') shown.add('shape ${(call.arguments as Map)['id']}');
          if (call.method == 'removeShape') shown.remove('shape ${(call.arguments as Map)['id']}');
          return null;
        });
        VeneerBridge.instance
          ..debugReset()
          ..debugIsSupportedOverride = true;
        Run.instance.results.clear();
        TestPage.broken.clear();
        final errors = <String>[], show = FlutterError.onError;
        FlutterError.onError = (d) {
          TestPage.broken.add(d);
          errors.add('${d.library}: ${d.exceptionAsString().split('\n').first}');
        };
        try {
          await tester.pumpWidget(const LabApp());
          var done = false;
          unawaited(
            Runner.start(tester.state<NavigatorState>(find.byType(Navigator).first), [
              e,
            ]).whenComplete(() => done = true),
          );
          for (var i = 0; !done && i < 40000; i++) {
            await tester.pump(const Duration(milliseconds: 16));
            if (i % 40 == 0) await tester.runAsync(() => Future<void>.delayed(Duration.zero));
          }
          expect(done, isTrue, reason: 'It did not end.');
        } finally {
          FlutterError.onError = show;
          onGlassPhone = false;
          debugDefaultTargetPlatformOverride = null;
        }
        // The test font is much wider than the phone's.
        expect(errors.where((t) => !t.contains('overflowed') && !allTests[e.id]!.known.keys.any(t.contains)), isEmpty);
        expect(shown, isEmpty, reason: 'These native views stayed after the page closed.');
        await tester.pumpWidget(const SizedBox());
        await tester.pump(const Duration(seconds: 11));
      });
    }
  });
}
