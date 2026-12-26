import 'dart:async';

import 'package:cupertino_native_better/cupertino_native_better.dart' show CNTabBarRouteObserver;
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter/foundation.dart';

import 'core/home.dart';
import 'core/host.dart' as host;
import 'core/over.dart';
import 'core/page.dart';
import 'core/run.dart';
import 'core/style.dart';

final _navigator = GlobalKey<NavigatorState>();

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final show = FlutterError.onError;
  FlutterError.onError = (details) {
    TestPage.broken.add(details);
    show?.call(details);
  };
  PlatformDispatcher.instance.onError = (error, trace) {
    Run.instance.collector.log('$error\n$trace');
    return true;
  };
  runApp(const LabApp());
  unawaited(_begin());
}

Future<void> _begin() async {
  await host.firstFrame();
  final run = Run.instance;
  await run.open();
  final plan = await run.collector.plan();
  if (plan == null || !(plan.auto || plan.relaunch)) return;
  await Runner.start(_navigator.currentState!, Runner.chosen(only: plan.only, skip: plan.skip));
}

class LabApp extends StatelessWidget {
  const LabApp({super.key});

  @override
  Widget build(BuildContext context) => CupertinoApp(
    title: 'Lab Flutter',
    debugShowCheckedModeBanner: false,
    navigatorKey: _navigator,
    navigatorObservers: [CNTabBarRouteObserver(), ...overObservers()],
    theme: const CupertinoThemeData(primaryColor: accent, applyThemeToAll: true),
    home: const Home(),
  );
}
