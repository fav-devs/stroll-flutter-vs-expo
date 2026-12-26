import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

import 'package:lab_flutter/core/catalogue.dart';
import 'package:lab_flutter/core/glass.dart';
import 'package:lab_flutter/core/page.dart';
import 'package:lab_flutter/main.dart';
import 'package:lab_flutter/tests/all.dart';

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
}
