import 'dart:async';
import 'dart:developer';
import 'dart:ffi' as ffi;
import 'dart:io';
import 'dart:typed_data';
import 'dart:ui';

import 'package:device_info_plus/device_info_plus.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:sqflite/sqflite.dart';

import 'model.dart';

const frameSource = 'ui';

/// Milliseconds on the clock that also stamps Flutter's frame timings.
double now() => Timeline.now / 1000;

final bool isPhone = Platform.isIOS || Platform.isAndroid;
final bool isIOS = Platform.isIOS;
final int iosMajor = Platform.isIOS
    ? int.tryParse(RegExp(r'\d+').firstMatch(Platform.operatingSystemVersion)?.group(0) ?? '') ?? 0
    : 0;

String? addressFromPage() => null;

Future<Map<String, Object>> deviceFacts() async {
  if (Platform.isIOS) {
    final info = await DeviceInfoPlugin().iosInfo;
    return {
      'platform': 'ios',
      'os': info.systemVersion,
      'device': info.isPhysicalDevice ? info.utsname.machine : info.modelName,
      'simulator': !info.isPhysicalDevice,
    };
  }
  if (Platform.isAndroid) {
    final info = await DeviceInfoPlugin().androidInfo;
    return {
      'platform': 'android',
      'os': info.version.release,
      'device': info.model,
      'simulator': !info.isPhysicalDevice,
    };
  }
  return {
    'platform': Platform.operatingSystem,
    'os': Platform.operatingSystemVersion,
    'device': Platform.localHostname,
    'simulator': false,
  };
}

Future<double?> measureHz() async => null;

Future<Directory> _folder() async =>
    Directory('${(await getApplicationDocumentsDirectory()).path}/lab').create(recursive: true);

Future<void> saveRun(String run, String json) async {
  final folder = await _folder();
  final part = File('${folder.path}/$run.part');
  await part.writeAsString(json, flush: true);
  await part.rename('${folder.path}/$run.json');
}

Future<List<String>> savedRuns() async {
  final files = [
    await for (final f in (await _folder()).list())
      if (f is File && f.path.endsWith('.json')) f,
  ]..sort((a, b) => a.path.compareTo(b.path));
  return [for (final f in files.reversed.take(5)) await f.readAsString()];
}

Future<void> shareRun(String run, Rect origin) async {
  final file = File('${(await _folder()).path}/$run.json');
  await SharePlus.instance.share(
    ShareParams(
      files: [XFile(file.path, mimeType: 'application/json')],
      sharePositionOrigin: origin,
    ),
  );
}

Future<void> firstFrame() => WidgetsBinding.instance.waitUntilFirstFrameRasterized;

/// Frame times as the engine reports them. A frame's number ties a moment in Dart to its timing.
class FrameWatch {
  FrameWatch._() {
    SchedulerBinding.instance.addTimingsCallback((timings) {
      _seen.addAll(timings);
      if (_seen.length > 20000) _seen.removeRange(0, 10000);
      final waiting = _waiting;
      _waiting = Completer<void>();
      waiting.complete();
    });
  }
  static final instance = FrameWatch._();

  final _seen = <FrameTiming>[];
  Completer<void> _waiting = Completer<void>();

  int mark() => PlatformDispatcher.instance.frameData.frameNumber;

  void begin() {}

  Future<void> _until(int number) async {
    var silent = 0;
    while ((_seen.isEmpty || _seen.last.frameNumber < number) && silent < 6) {
      await _waiting.future.timeout(const Duration(milliseconds: 500), onTimeout: () => silent++);
    }
  }

  Future<FrameSet> between(int from, int to) async {
    await _until(to);
    final frames = _seen.where((f) => f.frameNumber >= from && f.frameNumber <= to).toList()
      ..sort((a, b) => a.frameNumber.compareTo(b.frameNumber));
    List<double> gaps(FramePhase phase) => [
      for (var i = 1; i < frames.length; i++)
        (frames[i].timestampInMicroseconds(phase) - frames[i - 1].timestampInMicroseconds(phase)) / 1000,
    ];
    return FrameSet(gaps(FramePhase.vsyncStart), gaps(FramePhase.buildStart), {
      'drawn_gap_ms': gaps(FramePhase.rasterFinish),
      'build_ms': [for (final f in frames) f.buildDuration.inMicroseconds / 1000],
      'raster_ms': [for (final f in frames) f.rasterDuration.inMicroseconds / 1000],
    });
  }

  /// Waits for the next frame and gives the moment its drawing was finished.
  Future<double> painted() async {
    await WidgetsBinding.instance.endOfFrame;
    final number = mark();
    await _until(number);
    for (final f in _seen.reversed) {
      if (f.frameNumber == number) return f.timestampInMicroseconds(FramePhase.rasterFinish) / 1000;
    }
    throw const Failure('Flutter did not tell when the frame was drawn.');
  }
}

class FrameSet {
  const FrameSet(this.gaps, this.js, this.extra);
  final List<double> gaps, js;
  final Map<String, List<double>> extra;
}

Future<({double write, double read, bool same})> fileRound(Uint8List bytes) async {
  final file = File('${(await getApplicationSupportDirectory()).path}/lab-10mb.bin');
  final a = now();
  await file.writeAsBytes(bytes, flush: true);
  final b = now();
  final back = await file.readAsBytes();
  final c = now();
  await file.delete();
  return (write: b - a, read: c - b, same: _same(bytes, back));
}

bool _same(Uint8List a, Uint8List b) {
  if (a.length != b.length) return false;
  for (var i = 0; i < a.length; i++) {
    if (a[i] != b[i]) return false;
  }
  return true;
}

const fileHow = 'dart:io File in the app support folder, flushed to disk';
const sqlHow = 'sqflite, one batch per transaction';

Future<Database> openLabDatabase(OpenDatabaseOptions options) async {
  await databaseFactory.deleteDatabase('lab.db');
  return databaseFactory.openDatabase('lab.db', options: options);
}

/// The cheapest call that leaves Dart: a C function of the system through dart:ffi.
void Function()? directCall() {
  final f = ffi.DynamicLibrary.process().lookupFunction<ffi.Int32 Function(), int Function()>('getpid');
  return f.call;
}

const directHow = 'getpid() through dart:ffi';

Widget? webPage(String url, VoidCallback ready) => null;
Widget? webVideo(String url, VoidCallback ready) => null;
