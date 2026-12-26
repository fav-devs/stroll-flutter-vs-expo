import 'dart:ui' as ui;

import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../core/host.dart' as host;
import '../core/lab.dart';
import '../core/model.dart';
import '../core/style.dart';

/// Shows 100 thumbnails and gives the milliseconds until the last one is on screen.
Future<double> _grid(Lab lab, String query) async {
  var shown = 0;
  Object? error;
  final seen = <int>{};
  final start = host.now();
  lab.scene.value = KeyedSubtree(
    key: UniqueKey(),
    child: LayoutBuilder(
      builder: (context, box) => GridView.count(
        crossAxisCount: 10,
        childAspectRatio: (box.maxWidth / 10) / (box.maxHeight / 10),
        physics: const NeverScrollableScrollPhysics(),
        padding: EdgeInsets.zero,
        children: [
          for (var i = 0; i < 100; i++)
            Image.network(
              lab.collector.at('/img/thumb/$i.jpg$query'),
              fit: BoxFit.cover,
              frameBuilder: (_, child, frame, _) {
                if (frame != null && seen.add(i)) shown++;
                return child;
              },
              errorBuilder: (_, e, _) {
                error ??= e;
                return const SizedBox();
              },
            ),
        ],
      ),
    ),
  );
  await lab.until(() => shown == 100 || error != null, limit: 30000, otherwise: 'Only $shown of 100 pictures came.');
  if (error != null) throw Failure('A picture failed: $error');
  return await lab.painted() - start;
}

/// Loads one picture and gives the milliseconds until it is on screen.
Future<double> _one(Lab lab, String url) async {
  var there = false;
  Object? error;
  final start = host.now();
  lab.scene.value = KeyedSubtree(
    key: UniqueKey(),
    child: SizedBox.expand(
      child: Image.network(
        url,
        fit: BoxFit.contain,
        frameBuilder: (_, child, frame, _) {
          if (frame != null) there = true;
          return child;
        },
        errorBuilder: (_, e, _) {
          error ??= e;
          return const SizedBox();
        },
      ),
    ),
  );
  await lab.until(() => there || error != null, limit: 30000, otherwise: 'The picture did not come.');
  if (error != null) throw Failure('The picture failed: $error');
  return await lab.painted() - start;
}

final Tests imageTests = {
  'image.decode': LabTest('drawn', (lab) async {
    lab.needCollector();
    for (var i = 0; i < 5; i++) {
      final url = lab.collector.at('/img/big.jpg?n=${DateTime.now().microsecondsSinceEpoch}');
      lab.sample('show_ms', await _one(lab, url));
      if (i == 4) await lab.shot('show');
      await lab.show(const SizedBox(), settle: 100);
      await NetworkImage(url).evict();
    }
  }, notes: 'Image.network, decoded at full size. Loading over the network is in the time.'),
  'image.grid': LabTest('drawn', (lab) async {
    lab.needCollector();
    final ms = await _grid(lab, '?n=${DateTime.now().microsecondsSinceEpoch}');
    lab.metric('all_ms', ms);
    await lab.shot('show');
  }, notes: 'Image.network in a GridView, with addresses not seen before.'),
  'image.cache': LabTest('drawn', (lab) async {
    lab.needCollector();
    final query = '?n=${DateTime.now().microsecondsSinceEpoch}';
    await _grid(lab, query);
    await lab.show(const SizedBox(), settle: 300);
    lab.metric('all_ms', await _grid(lab, query));
  }, notes: 'Flutter’s ImageCache in memory. It keeps nothing on disk between launches.'),
  'image.formats': LabTest('drawn', (lab) async {
    lab.needCollector();
    const formats = ['jpg', 'png', 'webp', 'avif', 'heic', 'gif', 'svg'];
    final answers = <String, bool>{};
    void answer(String f, bool ok) => answers.putIfAbsent(f, () => ok);
    await lab.show(
      GridView.count(
        crossAxisCount: 2,
        padding: const EdgeInsets.all(16),
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
        childAspectRatio: 1.35,
        children: [
          for (final f in formats)
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Container(
                    width: double.infinity,
                    color: line(lab.context),
                    child: f == 'svg'
                        ? SvgPicture.network(
                            lab.collector.at('/img/sample.svg'),
                            fit: BoxFit.contain,
                            errorBuilder: (_, _, _) {
                              answer(f, false);
                              return const Center(child: Text('Not drawn'));
                            },
                          )
                        : Image.network(
                            lab.collector.at('/img/sample.$f'),
                            fit: BoxFit.contain,
                            frameBuilder: (_, child, frame, _) {
                              if (frame != null) answer(f, true);
                              return child;
                            },
                            errorBuilder: (_, _, _) {
                              answer(f, false);
                              return const Center(child: Text('Not drawn'));
                            },
                          ),
                  ),
                ),
                const SizedBox(height: 4),
                Text(f, style: small),
              ],
            ),
        ],
      ),
    );
    try {
      await SvgNetworkLoader(lab.collector.at('/img/sample.svg')).loadBytes(null).timeout(const Duration(seconds: 8));
      answer('svg', true);
    } catch (_) {
      answer('svg', false);
    }
    final clock = Stopwatch()..start();
    while (answers.length < formats.length && clock.elapsedMilliseconds < 10000) {
      await lab.wait(50);
    }
    final good = [
          for (final f in formats)
            if (answers[f] == true) f,
        ],
        bad = [
          for (final f in formats)
            if (answers[f] != true) f,
        ];
    lab
      ..metric('ok', good.length)
      ..note('Drawn: ${good.join(', ')}.${bad.isEmpty ? '' : ' Not drawn: ${bad.join(', ')}.'}');
    await lab.shot('show', settle: 400);
  }, notes: 'Image.network for all but SVG, which needs flutter_svg. HEIC and AVIF depend on the system’s decoders.'),
  'image.shrink': LabTest('drawn', (lab) async {
    lab.needCollector();
    await _one(lab, lab.collector.at('/img/rings.png'));
    await lab.show(
      Center(child: Image.network(lab.collector.at('/img/rings.png'), width: 180, height: 180)),
      settle: 300,
    );
    await lab.shot('show');
  }, notes: 'Image with its default filterQuality, medium, which uses mipmaps.'),
  'image.bands': LabTest('drawn', (lab) async {
    lab.needCollector();
    await _one(lab, lab.collector.at('/img/ramp.png'));
    await lab.show(
      Column(
        children: [
          Expanded(
            child: SizedBox(
              width: double.infinity,
              child: Image.network(lab.collector.at('/img/ramp.png'), fit: BoxFit.fill),
            ),
          ),
          const Expanded(
            child: DecoratedBox(
              decoration: BoxDecoration(gradient: LinearGradient(colors: [Color(0xFF0B1026), Color(0xFF5B3DF5)])),
              child: SizedBox.expand(),
            ),
          ),
        ],
      ),
      settle: 300,
    );
    await lab.shot('show');
  }, notes: 'Above the picture, below a LinearGradient.'),
  'image.color': LabTest(
    'drawn',
    (lab) async {
      lab.needCollector();
      await _one(lab, lab.collector.at('/img/p3.png'));
      await lab.show(
        Column16(
          children: [
            Part('The picture. A logo shows only in Display P3', child: Image.network(lab.collector.at('/img/p3.png'))),
            const Part(
              'Drawn: sRGB red, Display P3 red',
              child: SizedBox(
                height: 140,
                child: Row(
                  children: [
                    Expanded(
                      child: ColoredBox(color: Color(0xFFFF0000), child: SizedBox.expand()),
                    ),
                    Expanded(
                      child: ColoredBox(
                        color: Color.from(alpha: 1, red: 1, green: 0, blue: 0, colorSpace: ui.ColorSpace.displayP3),
                        child: SizedBox.expand(),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        settle: 300,
      );
      await lab.shot('show');
    },
    notes: 'Color.from with ColorSpace.displayP3. Flutter draws wide color on iPhones; the simulator and browsers may not.',
  ),
  'image.text': LabTest('drawn', (lab) async {
    if (kIsWeb) {
      lab.note(
        'A browser gives Flutter no system fonts. Missing scripts and emoji are fetched from Google’s font server the first time.',
      );
    }
    const text = 'Office affine flow: fi fl ffi 👩🏽‍🚀 مرحبا بالعالم नमस्ते दुनिया สวัสดีชาวโลก';
    await lab.show(
      Column16(
        children: [
          for (final s in const [9.0, 12.0, 17.0, 34.0])
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Text(text, style: TextStyle(fontSize: s, height: 1.35)),
            ),
        ],
      ),
    );
    await lab.shot('show', settle: kIsWeb ? 2500 : 500);
  }, notes: 'Flutter’s own text engine with the system’s fonts.'),
  'image.fade': LabTest('drawn', (lab) async {
    lab.needCollector();
    final picture = NetworkImage(lab.collector.at('/img/sample.jpg')), tiny = ResizeImage(picture, width: 24);
    await Future.wait([precacheImage(picture, lab.context), precacheImage(tiny, lab.context)]);
    await lab.show(
      Center(
        child: AspectRatio(
          aspectRatio: 1.5,
          child: ClipRect(
            child: Stack(
              fit: StackFit.expand,
              children: [
                ImageFiltered(
                  imageFilter: ui.ImageFilter.blur(sigmaX: 12, sigmaY: 12),
                  child: Image(image: tiny, fit: BoxFit.cover),
                ),
                ListenableBuilder(
                  listenable: lab.t,
                  builder: (context, child) => Opacity(opacity: lab.t.value.clamp(0.0, 1.0), child: child),
                  child: Image(image: picture, fit: BoxFit.cover),
                ),
              ],
            ),
          ),
        ),
      ),
      settle: 300,
    );
    await lab.play(0.5);
    await lab.shot('middle');
    await lab.play(0.5, from: 0.5);
  }, notes: 'A 24 pixel wide copy, blurred, with the picture fading in over it.'),
};
