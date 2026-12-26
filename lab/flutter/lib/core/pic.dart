import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';

import 'model.dart';
import 'run.dart';

const palette = [
  Color(0xFF5B3DF5), Color(0xFFFF5A2A), Color(0xFF1B8CF8), Color(0xFFC2EF45),
  Color(0xFFA3123A), Color(0xFF14B8A6), Color(0xFFF5B83D), Color(0xFFE85DB8), //
];

/// Picture number [n]: a thumbnail from the collector, or a drawn one when it isn't there.
class Pic extends StatelessWidget {
  const Pic(this.n, {super.key, this.width, this.height});
  final int n;
  final double? width, height;

  static String url(int n) => Run.instance.collector.at('/img/thumb/${n % 100}.jpg');

  static Future<void> warm(BuildContext context, int count) async {
    if (!Run.instance.collector.there) return;
    await Future.wait([for (var i = 0; i < count && i < 100; i++) precacheImage(NetworkImage(url(i)), context)]);
  }

  static String get what =>
      Run.instance.collector.there ? '' : 'No collector, so the pictures are drawn instead of loaded.';

  @override
  Widget build(BuildContext context) => SizedBox(
    width: width,
    height: height,
    child: Run.instance.collector.there
        ? Image.network(url(n), fit: BoxFit.cover, gaplessPlayback: true)
        : CustomPaint(painter: _Drawn(n), child: const SizedBox.expand()),
  );
}

class _Drawn extends CustomPainter {
  _Drawn(this.n);
  final int n;

  @override
  void paint(Canvas canvas, Size size) {
    final a = palette[n % palette.length], b = palette[(n * 3 + 1) % palette.length];
    canvas.drawRect(
      Offset.zero & size,
      Paint()..shader = LinearGradient(colors: [a, b]).createShader(Offset.zero & size),
    );
    canvas.drawCircle(
      Offset(size.width * (0.3 + (n % 5) * 0.1), size.height * 0.45),
      size.shortestSide * 0.25,
      Paint()..color = palette[(n + 4) % palette.length],
    );
  }

  @override
  bool shouldRepaint(_Drawn old) => old.n != n;
}

/// A tall picture that scrolls behind things, repeating every [step] points.
class MovingPicture extends StatelessWidget {
  const MovingPicture(this.t, {super.key, this.speed = 120});
  final ValueNotifier<double> t;
  final double speed;
  static const step = 130.0;

  @override
  Widget build(BuildContext context) => ClipRect(
    child: OverflowBox(
      alignment: Alignment.topCenter,
      maxHeight: double.infinity,
      child: ListenableBuilder(
        listenable: t,
        builder: (context, child) =>
            Transform.translate(offset: Offset(0, -((t.value * speed) % (step * 4))), child: child),
        child: RepaintBoundary(
          child: Column(
            children: [
              for (var row = 0; row < 14; row++)
                Row(
                  children: [for (var i = 0; i < 3; i++) Expanded(child: Pic((row % 4) * 3 + i, height: step))],
                ),
            ],
          ),
        ),
      ),
    ),
  );
}

typedef Place = void Function(int i, double t, Size size, Matrix4 m);

/// Real widgets, each moved by its own matrix, without building or laying out again. This is what
/// Flutter's `Flow` is for. [apart] gives every child its own layer, for children that are dear to draw.
class Swarm extends StatelessWidget {
  const Swarm({super.key, required this.t, required this.children, required this.place, this.apart = true});
  final Listenable t;
  final List<Widget> children;
  final Place place;
  final bool apart;

  @override
  Widget build(BuildContext context) {
    final delegate = _Swarm(t as ValueNotifier<double>, place);
    return apart
        ? Flow(delegate: delegate, children: children)
        : Flow.unwrapped(delegate: delegate, children: children);
  }
}

class _Swarm extends FlowDelegate {
  _Swarm(this.t, this.place) : super(repaint: t);
  final ValueNotifier<double> t;
  final Place place;
  final _m = Matrix4.identity();

  @override
  BoxConstraints getConstraintsForChild(int i, BoxConstraints constraints) => constraints.loosen();

  @override
  void paintChildren(FlowPaintingContext context) {
    for (var i = 0; i < context.childCount; i++) {
      _m.setIdentity();
      place(i, t.value, context.size, _m);
      context.paintChild(i, transform: _m);
    }
  }

  @override
  bool shouldRepaint(_Swarm old) => old.t != t || old.place != place;
}

/// The circle each square of `motion.views` and `motion.canvas` runs on.
class Orbits {
  Orbits(int count, Size size) {
    final gen = Gen();
    for (var i = 0; i < count; i++) {
      final r = 16 + gen.unit() * 40;
      orbits.add((
        x: r + gen.unit() * max(1, size.width - 2 * r - 12),
        y: r + gen.unit() * max(1, size.height - 2 * r - 12),
        r: r,
        speed: (1 + gen.unit() * 2) * (gen.next().isEven ? 1 : -1),
        phase: gen.unit() * 2 * pi,
      ));
    }
  }
  final orbits = <({double x, double y, double r, double speed, double phase})>[];

  Offset at(int i, double t) {
    final o = orbits[i], a = o.phase + o.speed * t;
    return Offset(o.x + o.r * cos(a), o.y + o.r * sin(a));
  }
}

/// Draws many copies of one small picture in a single call.
class Sprites extends CustomPainter {
  Sprites(this.t, this.image, this.count, this.fill, {this.blend = BlendMode.modulate})
    : _transforms = Float32List(count * 4),
      _rects = Float32List(count * 4),
      _colors = Int32List(count),
      super(repaint: t) {
    for (var i = 0; i < count; i++) {
      _rects[i * 4 + 2] = image.width.toDouble();
      _rects[i * 4 + 3] = image.height.toDouble();
    }
  }
  final ValueNotifier<double> t;
  final ui.Image image;
  final int count;
  final BlendMode blend;

  /// Writes scale·cos, scale·sin, x, y and the color of every sprite.
  final void Function(double t, Size size, Float32List transforms, Int32List colors) fill;
  final Float32List _transforms, _rects;
  final Int32List _colors;

  @override
  void paint(Canvas canvas, Size size) {
    fill(t.value, size, _transforms, _colors);
    canvas.drawRawAtlas(image, _transforms, _rects, _colors, blend, null, Paint()..filterQuality = FilterQuality.low);
  }

  @override
  bool shouldRepaint(Sprites old) => true;

  /// A white shape of [side] points to be tinted, drawn at [dpr].
  static Future<ui.Image> shape(double side, double dpr, void Function(Canvas canvas, Paint white) draw) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..scale(dpr);
    draw(canvas, Paint()..color = const Color(0xFFFFFFFF));
    final picture = recorder.endRecording();
    final px = (side * dpr).ceil();
    return picture.toImage(px, px);
  }
}
