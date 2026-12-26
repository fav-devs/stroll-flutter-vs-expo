import 'dart:async';
import 'dart:math';

import 'package:battery_plus/battery_plus.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:geolocator/geolocator.dart';
import 'package:local_auth/local_auth.dart';
import 'package:sensors_plus/sensors_plus.dart';

import '../core/host.dart' as host;
import '../core/lab.dart';
import '../core/run.dart';
import '../core/style.dart';

final Tests systemTests = {
  'system.clip': LabTest('system', (lab) async {
    final text = 'Lab ${Run.instance.name}';
    try {
      await Clipboard.setData(ClipboardData(text: text)).timeout(const Duration(seconds: 5));
      final back = (await Clipboard.getData(Clipboard.kTextPlain).timeout(const Duration(seconds: 10)))?.text;
      lab
        ..metric('ok', back == text ? 1 : 0)
        ..check(back == text, 'The clipboard gave back: $back');
    } on PlatformException catch (e) {
      lab.metric('ok', 0);
      lab.check(false, 'The clipboard said no: ${e.message}');
    }
  }, notes: 'Clipboard of Flutter itself.'),
  'system.info': LabTest(
    'system',
    (lab) async {
      final device = await host.deviceFacts(), media = MediaQuery.of(lab.context), facts = Run.instance.facts;
      final hz = (facts['hz'] as num?)?.toDouble() ?? (kIsWeb ? await host.measureHz() : null);
      Object? low = facts['lowPower'];
      if (low == null && !kIsWeb) {
        low = await Battery().isInBatterySaveMode.then<Object?>((v) => v, onError: (_) => null);
      }
      final reduce = kIsWeb
          ? PlatformDispatcher.instance.accessibilityFeatures.reduceMotion
          : facts['reduceMotion'] ?? media.disableAnimations;
      final safe = media.viewPadding;
      final known = <String, String?>{
        'Model': '${device['device']}',
        'System': '${device['platform']} ${device['os']}',
        'Screen': '${media.size.width.round()} × ${media.size.height.round()}',
        'Scale': '${media.devicePixelRatio}',
        'Refresh rate': hz == null || hz == 0 ? null : '${hz.round()} Hz',
        'Safe areas': 'top ${safe.top.round()}, bottom ${safe.bottom.round()}',
        'Low power mode': low == null ? null : (low == true ? 'on' : 'off'),
        'Reduce motion': reduce == true ? 'on' : 'off',
      };
      final n = known.values.where((v) => v != null).length;
      lab
        ..metric('known', n)
        ..note([for (final k in known.entries) '${k.key}: ${k.value ?? 'unknown'}'].join('. '));
      await lab.show(
        Column16(
          children: [
            for (final k in known.entries)
              Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 130,
                      child: Text(k.key, style: TextStyle(color: soft(lab.context))),
                    ),
                    Expanded(child: Text(k.value ?? 'Unknown')),
                  ],
                ),
              ),
          ],
        ),
      );
      await lab.wait(200);
    },
    notes: kIsWeb ? 'device facts from the browser; refresh rate counted from frames.' : 'device_info_plus and MediaQuery. The highest refresh rate, low power mode and reduce motion come from 6 lines of Swift.',
  ),
  'system.notify': LabTest(
    'system',
    (lab) => lab.stay(_Ask('Notify me in 3 seconds', _notify)),
    notes: 'flutter_local_notifications.',
  ),
  'system.face': LabTest(
    'system',
    (lab) => lab.stay(
      _Ask('Ask for Face ID', () async {
        final auth = LocalAuthentication();
        if (!await auth.isDeviceSupported()) return 'This device can’t ask.';
        final yes = await auth.authenticate(localizedReason: 'The lab wants to see that it works.');
        return yes ? 'It is you.' : 'Not recognised.';
      }),
    ),
    notes: 'local_auth.',
  ),
  'system.place': LabTest(
    'system',
    (lab) => lab.stay(
      _Ask('Where am I?', () async {
        var allowed = await Geolocator.checkPermission();
        if (allowed == LocationPermission.denied) allowed = await Geolocator.requestPermission();
        if (allowed == LocationPermission.denied || allowed == LocationPermission.deniedForever) return 'Not allowed.';
        final p = await Geolocator.getCurrentPosition();
        return '${p.latitude.toStringAsFixed(5)}, ${p.longitude.toStringAsFixed(5)}, within ${p.accuracy.round()} m';
      }),
    ),
    notes: 'geolocator, which uses Core Location.',
  ),
  'system.away': LabTest(
    'system',
    (lab) => lab.stay(const _Away()),
    notes: 'AppLifecycleListener and didHaveMemoryPressure of Flutter itself.',
  ),
  'system.sensor': LabTest('system', (lab) async {
    if (kIsWeb) lab.note('In a browser the sensor may need a permission this page doesn’t ask for.');
    await lab.stay(const _Ball());
  }, notes: 'sensors_plus, the accelerometer.'),
  'system.voice': LabTest(
    'drawn',
    (lab) => lab.stay(const _Voice()),
    notes: 'Semantics: Flutter gives VoiceOver its own tree of elements.',
  ),
};

Future<String> _notify() async {
  final notes = FlutterLocalNotificationsPlugin();
  await notes.initialize(
    settings: const InitializationSettings(
      iOS: DarwinInitializationSettings(),
      android: AndroidInitializationSettings('@mipmap/ic_launcher'),
    ),
  );
  final ios = notes.resolvePlatformSpecificImplementation<IOSFlutterLocalNotificationsPlugin>();
  final allowed = await ios?.requestPermissions(alert: true, sound: true) ?? true;
  if (!allowed) return 'Not allowed.';
  await Future<void>.delayed(const Duration(seconds: 3));
  await notes.show(
    id: 1,
    title: 'Lab Flutter',
    body: 'Three seconds are over.',
    notificationDetails: const NotificationDetails(
      iOS: DarwinNotificationDetails(presentBanner: true, presentSound: true),
      android: AndroidNotificationDetails('lab', 'Lab'),
    ),
  );
  return 'Sent.';
}

class _Ask extends StatefulWidget {
  const _Ask(this.text, this.act);
  final String text;
  final Future<String> Function() act;

  @override
  State<_Ask> createState() => _AskState();
}

class _AskState extends State<_Ask> {
  String _answer = '';

  Future<void> _go() async {
    setState(() => _answer = 'Asking');
    String answer;
    try {
      answer = await widget.act();
    } catch (e) {
      answer = '$e';
    }
    if (mounted) setState(() => _answer = answer);
  }

  @override
  Widget build(BuildContext context) => Column16(
    children: [
      CupertinoButton.filled(onPressed: _go, child: Text(widget.text)),
      const SizedBox(height: 24),
      Text(_answer, textAlign: TextAlign.center),
    ],
  );
}

class _Away extends StatefulWidget {
  const _Away();

  @override
  State<_Away> createState() => _AwayState();
}

class _AwayState extends State<_Away> with WidgetsBindingObserver {
  final _counts = {'Left': 0, 'Came back': 0, 'Memory warnings': 0};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  void _add(String what) => setState(() => _counts[what] = _counts[what]! + 1);

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused || (kIsWeb && state == AppLifecycleState.hidden)) _add('Left');
    if (state == AppLifecycleState.resumed) _add('Came back');
  }

  @override
  void didHaveMemoryPressure() => _add('Memory warnings');

  @override
  Widget build(BuildContext context) => Column16(
    children: [
      for (final c in _counts.entries)
        Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: Row(
            children: [
              Expanded(child: Text(c.key)),
              Text('${c.value}'),
            ],
          ),
        ),
    ],
  );
}

class _Ball extends StatefulWidget {
  const _Ball();

  @override
  State<_Ball> createState() => _BallState();
}

class _BallState extends State<_Ball> with SingleTickerProviderStateMixin {
  StreamSubscription<AccelerometerEvent>? _sensor;
  late final _ticker = createTicker(_move)..start();
  final _place = ValueNotifier(Offset.zero);
  Offset _tilt = Offset.zero, _speed = Offset.zero;
  Duration _last = Duration.zero;
  Size _room = Size.zero;
  String _problem = '';

  @override
  void initState() {
    super.initState();
    _ticker;
    _sensor = accelerometerEventStream(samplingPeriod: SensorInterval.gameInterval).listen(
      (e) => _tilt = kIsWeb || !host.isIOS ? Offset(-e.x, e.y) : Offset(e.x, -e.y),
      onError: (Object e) => setState(() => _problem = 'No motion sensor here.'),
    );
  }

  @override
  void dispose() {
    _sensor?.cancel();
    _ticker.dispose();
    _place.dispose();
    super.dispose();
  }

  void _move(Duration now) {
    final dt = min(0.05, (now - _last).inMicroseconds / 1e6);
    _last = now;
    _speed = (_speed + _tilt * 160 * dt) * 0.99;
    var p = _place.value + _speed * dt;
    final w = max(0.0, _room.width / 2 - 28), h = max(0.0, _room.height / 2 - 28);
    if (p.dx.abs() > w) _speed = Offset(-_speed.dx * 0.6, _speed.dy);
    if (p.dy.abs() > h) _speed = Offset(_speed.dx, -_speed.dy * 0.6);
    p = Offset(p.dx.clamp(-w, w), p.dy.clamp(-h, h));
    _place.value = p;
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      _room = box.biggest;
      return Stack(
        alignment: Alignment.center,
        children: [
          Positioned(top: 16, child: Text(_problem.isEmpty ? 'Tilt the phone' : _problem)),
          ValueListenableBuilder(
            valueListenable: _place,
            builder: (_, p, child) => Transform.translate(offset: p, child: child),
            child: Container(
              width: 56,
              height: 56,
              decoration: const BoxDecoration(color: accent, shape: BoxShape.circle),
            ),
          ),
        ],
      );
    },
  );
}

class _Voice extends StatefulWidget {
  const _Voice();

  @override
  State<_Voice> createState() => _VoiceState();
}

class _VoiceState extends State<_Voice> {
  double _value = 0.4;
  int _taps = 0;

  @override
  Widget build(BuildContext context) => Column16(
    children: [
      Semantics(
        header: true,
        child: const Text('A heading', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w600)),
      ),
      const SizedBox(height: 16),
      Semantics(
        label: 'Add one walk',
        button: true,
        excludeSemantics: true,
        onTap: () => setState(() => _taps++),
        child: CupertinoButton.filled(onPressed: () => setState(() => _taps++), child: const Icon(CupertinoIcons.add)),
      ),
      const SizedBox(height: 16),
      Semantics(
        label: 'Volume',
        child: SizedBox(
          width: double.infinity,
          child: CupertinoSlider(value: _value, onChanged: (v) => setState(() => _value = v)),
        ),
      ),
      const SizedBox(height: 16),
      Semantics(liveRegion: true, child: Text('$_taps walks added')),
    ],
  );
}
