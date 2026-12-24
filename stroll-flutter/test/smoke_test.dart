import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:stroll/art.dart';
import 'package:stroll/main.dart';

/// Walks every screen and transition; any layout or paint exception fails it.
void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await loadArt();
  });
  testWidgets('every screen and transition renders', (t) async {
    t.view.physicalSize = const Size(402, 874);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);

    await t.pumpWidget(const App());
    Future<void> run(int frames) async {
      for (var i = 0; i < frames; i++) {
        await t.pump(const Duration(milliseconds: 16));
      }
    }

    Future<void> tap(double x, double y, [int frames = 80]) async {
      await t.tapAt(Offset(x, y));
      await run(frames);
    }

    await run(80);
    await tap(157, 815); // leaderboard
    expect(find.text('Leaderboard'), findsWidgets);
    await tap(133, 157); // month
    await tap(56, 157); // week
    await tap(276, 722); // open the caterpillar badge
    expect(find.text('First steps'), findsOneWidget);
    await tap(307, 151);
    await tap(307, 151);
    await tap(307, 151);
    await tap(201, 745, 130); // wear it
    await t.dragFrom(const Offset(300, 520), const Offset(-240, 0)); // flick along the podium
    await run(80);
    await tap(201, 722);
    expect(find.text('Take it off'), findsOneWidget);
    await tap(201, 811); // show a friend
    await tap(201, 811); // → Callum
    expect(find.text('Morning! I’m out already.'), findsOneWidget);
    await run(330);
    expect(find.text('Get in! That deserves a snack.'), findsOneWidget);
    await tap(200, 808); // keyboard
    await tap(357, 151); // close
    await tap(245, 815);
    expect(find.text('Free near you'), findsWidgets);
    await tap(333, 815);
    await tap(133, 372);
    expect(find.text('8.6'), findsOneWidget); // 11.6 − 3 km shades
    await tap(69, 815);
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(seconds: 10));
  });
}
