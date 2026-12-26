import 'dart:async';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:camera/camera.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter/foundation.dart';
import 'package:mobile_scanner/mobile_scanner.dart' as scan;

import '../core/glass.dart';
import '../core/host.dart' as host;
import '../core/lab.dart';
import '../core/model.dart';
import '../core/style.dart';

const _package = 'The camera package.';

Future<CameraController> _open(Lab lab) async {
  List<CameraDescription> cameras;
  try {
    cameras = await availableCameras().timeout(const Duration(seconds: 20));
  } on CameraException catch (e) {
    throw _no(e);
  }
  if (cameras.isEmpty) throw const Skip('no camera');
  final back = cameras.where((c) => c.lensDirection == CameraLensDirection.back);
  final controller = CameraController(
    back.isEmpty ? cameras.first : back.first,
    ResolutionPreset.high,
    enableAudio: false,
  );
  try {
    await controller.initialize().timeout(const Duration(seconds: 30));
  } on CameraException catch (e) {
    await controller.dispose().catchError((_) {});
    throw _no(e);
  }
  return controller;
}

Exception _no(CameraException e) => switch (e.code) {
  'cameraNotFound' || 'cameraMissing' => const Skip('no camera'),
  'CameraAccessDenied' ||
  'CameraAccessDeniedWithoutPrompt' ||
  'CameraAccessRestricted' ||
  'cameraPermission' => const Skip('the camera was not allowed'),
  _ => Failure('${e.code}: ${e.description}'),
};

Widget _filled(CameraController c) => SizedBox.expand(
  child: FittedBox(
    fit: BoxFit.cover,
    clipBehavior: Clip.hardEdge,
    child: SizedBox(
      width: 300,
      height: 300 * (kIsWeb ? 1 / c.value.aspectRatio : c.value.aspectRatio),
      child: CameraPreview(c),
    ),
  ),
);

final Tests cameraTests = {
  'camera.start': LabTest('system', (lab) async {
    lab.note(
      kIsWeb
          ? 'A video element. ready_ms ends when it plays.'
          : 'ready_ms ends when the package says the camera runs and Flutter has drawn the next frame.',
    );
    final first = await _open(lab);
    await first.dispose();
    await lab.wait(500);
    final start = host.now();
    final camera = await _open(lab);
    lab.onClose(camera.dispose);
    lab.scene.value = _filled(camera);
    lab.metric('ready_ms', await lab.painted() - start);
    await lab.shot('show', settle: 1200);
  }, notes: _package),
  'camera.over': LabTest('system', (lab) async {
    final camera = await _open(lab);
    lab.onClose(camera.dispose);
    lab.note(
      kIsWeb
          ? 'In a browser the live picture is an element of the page behind Flutter’s canvas, so BackdropFilter doesn’t '
                'blur it, and it can be shown only once: the round preview is left out.'
          : onGlassPhone
          ? 'The panel is real glass, a platform view. The live picture is a Flutter texture, so it can be shown twice.'
          : 'The panel is a BackdropFilter. The live picture is a Flutter texture, so it can be shown twice.',
    );
    await lab.show(
      Stack(
        alignment: Alignment.center,
        children: [
          Positioned.fill(child: _filled(camera)),
          Positioned(
            top: 60,
            child: ListenableBuilder(
              listenable: lab.t,
              builder: (context, child) =>
                  Transform.translate(offset: Offset(50 * sin(lab.t.value * 2), 0), child: child),
              child: onGlassPhone
                  ? const Glass()
                  : ClipRRect(
                      borderRadius: BorderRadius.circular(32),
                      child: BackdropFilter(
                        filter: ui.ImageFilter.blur(sigmaX: 20, sigmaY: 20),
                        child: Container(width: 240, height: 120, color: const Color(0x40FFFFFF)),
                      ),
                    ),
            ),
          ),
          if (!kIsWeb)
            Positioned(
              bottom: 40,
              child: ClipOval(child: SizedBox.square(dimension: 140, child: _filled(camera))),
            ),
        ],
      ),
      settle: 1200,
    );
    await lab.measure(3);
    await lab.hold(0.8);
    await lab.shot('middle');
  }, notes: _package),
  'camera.effect': LabTest('system', (lab) async {
    if (kIsWeb) {
      throw const Impossible(
        'In a browser the camera package shows a video element outside Flutter’s canvas, where shaders and color '
        'filters can’t reach it.',
      );
    }
    if (!ui.ImageFilter.isShaderFilterSupported) {
      throw const Impossible('ImageFilter.shader needs Impeller, which is off here.');
    }
    final camera = await _open(lab);
    lab.onClose(camera.dispose);
    final shader = (await ui.FragmentProgram.fromAsset('shaders/live.frag')).fragmentShader();
    lab.onClose(shader.dispose);
    await lab.show(
      ListenableBuilder(
        listenable: lab.t,
        builder: (context, child) {
          shader.setFloat(2, lab.t.value);
          return ImageFiltered(imageFilter: ui.ImageFilter.shader(shader), child: child);
        },
        child: _filled(camera),
      ),
      settle: 1200,
    );
    await lab.measure(3);
    await lab.hold(1.5);
    await lab.shot('middle');
  }, notes: '$_package ImageFiltered with a fragment shader that recolors and ripples the live texture.'),
  'camera.photo': LabTest('system', (lab) async {
    final camera = await _open(lab);
    lab.onClose(camera.dispose);
    await lab.show(_filled(camera), settle: 1500);
    XFile? photo;
    final sizes = <int>[];
    for (var i = 0; i < 3; i++) {
      final start = host.now();
      photo = await camera.takePicture();
      lab.sample('photo_ms', host.now() - start);
      sizes.add(await photo.length());
      await lab.wait(400);
    }
    final codec = await ui.instantiateImageCodec(await photo!.readAsBytes());
    final image = (await codec.getNextFrame()).image;
    lab
      ..metric('megapixels', image.width * image.height / 1e6)
      ..note(
        '${image.width} × ${image.height} pixels, ${sizes.map((s) => '${(s / 1024).round()} KB').join(', ')}, with ResolutionPreset.high.',
      );
    lab.sample('photo_kb', sizes.last / 1024);
    await lab.show(
      Center(
        child: RawImage(image: image, fit: BoxFit.contain),
      ),
    );
    await lab.wait(300);
  }, notes: _package),
  'camera.scan': LabTest(
    'system',
    (lab) => lab.stay(const _Scanner()),
    notes: 'mobile_scanner, which uses Apple’s Vision on iOS.',
  ),
};

class _Scanner extends StatefulWidget {
  const _Scanner();

  @override
  State<_Scanner> createState() => _ScannerState();
}

class _ScannerState extends State<_Scanner> {
  String _text = 'Point the camera at a QR code.';

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Expanded(
        child: scan.MobileScanner(
          onDetect: (found) {
            final text = found.barcodes.firstOrNull?.rawValue;
            if (text != null && text != _text) setState(() => _text = text);
          },
          errorBuilder: (_, e) => Center(child: Text('No camera: ${e.errorCode.name}')),
        ),
      ),
      Padding(
        padding: const EdgeInsets.all(16),
        child: Text(_text, style: body.copyWith(fontWeight: FontWeight.w600)),
      ),
    ],
  );
}
