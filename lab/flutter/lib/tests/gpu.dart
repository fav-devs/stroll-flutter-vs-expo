import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';

import '../core/lab.dart';
import '../core/model.dart';
import '../core/pic.dart';

/// Puts child [i] of a grid at its place, drifting a little.
void _drift(int i, double t, Size size, Matrix4 m, {required int columns, required int rows, required Size child}) {
  final cell = Size(size.width / columns, size.height / rows);
  m.setTranslationRaw(
    (i % columns + 0.5) * cell.width - child.width / 2 + 14 * sin(t * 2.4 + i),
    (i ~/ columns + 0.5) * cell.height - child.height / 2 + 14 * cos(t * 2.1 + i * 1.7),
    0,
  );
}

/// Turns child [i] of a grid around its own middle.
void _turn(int i, double t, Size size, Matrix4 m, {required int columns, required int rows, required Size child}) {
  final cell = Size(size.width / columns, size.height / rows);
  m
    ..setTranslationRaw((i % columns + 0.5) * cell.width, (i ~/ columns + 0.5) * cell.height, 0)
    ..rotateZ(t * 1.5 * (i.isEven ? 1 : -1) + i)
    ..translateByDouble(-child.width / 2, -child.height / 2, 0, 1);
}

final Tests gpuTests = {
  'gpu.blur': LabTest(
    'drawn',
    (lab) async {
      lab.note(Pic.what);
      await Pic.warm(lab.context, 12);
      for (final n in lab.entry.steps) {
        await lab.show(
          Stack(
            children: [
              Positioned.fill(child: MovingPicture(lab.t)),
              for (var i = 0; i < n; i++)
                Positioned(
                  left: 0,
                  right: 0,
                  top: 20.0 + i * 44,
                  height: 160,
                  child: ClipRect(
                    child: BackdropFilter(
                      filter: ui.ImageFilter.blur(sigmaX: 20, sigmaY: 20),
                      child: const ColoredBox(color: Color(0x14FFFFFF)),
                    ),
                  ),
                ),
            ],
          ),
          settle: 200,
        );
        await lab.measure(2, key: '$n');
        if (n == 4) {
          await lab.hold(1);
          await lab.shot('4');
        }
      }
    },
    notes: 'BackdropFilter with a blur of 20, 160 points high, 44 points apart, so each one also blurs those under it.',
  ),
  'gpu.shadow': LabTest('drawn', (lab) async {
    const child = Size(54, 54);
    await lab.show(
      ColoredBox(
        color: const Color(0xFFF2F2F7),
        child: Swarm(
          t: lab.t,
          place: (i, t, size, m) => _drift(i, t, size, m, columns: 6, rows: 10, child: child),
          children: [
            for (var i = 0; i < 60; i++)
              SizedBox.fromSize(
                size: child,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFFFFF),
                    borderRadius: BorderRadius.circular(14),
                    boxShadow: const [BoxShadow(color: Color(0x59000000), blurRadius: 24, offset: Offset(0, 8))],
                  ),
                ),
              ),
          ],
        ),
      ),
      settle: 200,
    );
    await lab.measure(3);
    await lab.hold(1.5);
    await lab.shot('middle');
  }, notes: 'BoxShadow with blurRadius 24.'),
  'gpu.mask': LabTest('drawn', (lab) async {
    lab.note(Pic.what);
    await Pic.warm(lab.context, 20);
    const child = Size(80, 80);
    await lab.show(
      Swarm(
        t: lab.t,
        place: (i, t, size, m) => _turn(i, t, size, m, columns: 4, rows: 5, child: child),
        children: [
          for (var i = 0; i < 20; i++)
            SizedBox.fromSize(
              size: child,
              child: i.isEven
                  ? ClipRRect(borderRadius: BorderRadius.circular(24), child: Pic(i))
                  : ClipPath(clipper: const _StarClip(), child: Pic(i)),
            ),
        ],
      ),
      settle: 200,
    );
    await lab.measure(3);
    await lab.hold(1.5);
    await lab.shot('middle');
  }, notes: 'ClipRRect and ClipPath.'),
  'gpu.gradient': LabTest('drawn', (lab) async {
    await lab.show(
      Padding(
        padding: const EdgeInsets.all(8),
        child: Column(
          children: [
            for (var row = 0; row < 6; row++)
              Expanded(
                child: Row(
                  children: [
                    for (var i = row * 5; i < row * 5 + 5; i++)
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.all(4),
                          child: CustomPaint(size: Size.infinite, painter: _Gradient(lab.t, i)),
                        ),
                      ),
                  ],
                ),
              ),
          ],
        ),
      ),
      settle: 200,
    );
    await lab.measure(3);
    await lab.hold(1.5);
    await lab.shot('middle');
  }, notes: 'LinearGradient with a new angle every frame.'),
  'gpu.overdraw': LabTest('drawn', (lab) async {
    for (final n in lab.entry.steps) {
      await lab.show(
        ClipRect(
          child: Swarm(
            t: lab.t,
            place: (i, t, size, m) => m.setTranslationRaw(24 * sin(t * 2 + i), 24 * cos(t * 1.7 + i * 2), 0),
            children: [
              for (var i = 0; i < n; i++)
                SizedBox.expand(child: ColoredBox(color: palette[i % palette.length].withValues(alpha: 0.04))),
            ],
          ),
        ),
        settle: 200,
      );
      await lab.measure(2, key: '$n');
    }
  }, notes: 'The 4 % is in the color, so no layer has to be blended twice.'),
  'gpu.shader': LabTest('drawn', (lab) async {
    final shader = (await ui.FragmentProgram.fromAsset('shaders/plasma.frag')).fragmentShader();
    lab.onClose(shader.dispose);
    await lab.show(CustomPaint(size: Size.infinite, painter: _Plasma(lab.t, shader)), settle: 200);
    await lab.measure(3);
    await lab.hold(1.5);
    await lab.shot('middle');
  }, notes: 'A FragmentProgram written in GLSL.'),
  'gpu.flip': LabTest('drawn', (lab) async {
    lab.note(Pic.what);
    await Pic.warm(lab.context, 20);
    await lab.show(
      Column(
        children: [
          for (var row = 0; row < 5; row++)
            Expanded(
              child: Row(
                children: [
                  for (var i = row * 4; i < row * 4 + 4; i++)
                    Expanded(
                      child: Padding(padding: const EdgeInsets.all(8), child: _Flip(lab.t, i)),
                    ),
                ],
              ),
            ),
        ],
      ),
      settle: 200,
    );
    await lab.measure(3);
    await lab.hold(1.35);
    await lab.shot('middle');
  }, notes: 'Matrix4 with perspective 1/600, a front and a back widget per card.'),
  'gpu.particles': LabTest('drawn', (lab) async {
    const n = 3000;
    final dpr = View.of(lab.context).devicePixelRatio;
    final dot = await Sprites.shape(6, dpr, (c, p) => c.drawCircle(const Offset(3, 3), 3, p));
    lab.onClose(dot.dispose);
    final gen = Gen();
    final parts = [
      for (var i = 0; i < n; i++)
        (
          x: gen.unit(),
          phase: gen.unit(),
          speed: 0.25 + gen.unit() * 0.5,
          size: 0.4 + gen.unit() * 0.6,
          sway: gen.unit() * 20,
        ),
    ];
    final colors = [for (final c in palette) c.toARGB32() & 0xFFFFFF], scale = 6 / dot.width;
    await lab.show(
      ColoredBox(
        color: const Color(0xFF111114),
        child: CustomPaint(
          size: Size.infinite,
          painter: Sprites(lab.t, dot, n, (t, size, transforms, tints) {
            for (var i = 0; i < n; i++) {
              final p = parts[i], life = (p.phase + t * p.speed) % 1;
              transforms[i * 4] = scale * p.size;
              transforms[i * 4 + 2] = p.x * size.width + p.sway * sin(t * 2 + i);
              transforms[i * 4 + 3] = life * size.height;
              tints[i] = (((1 - life) * 255).round() << 24) | colors[i % colors.length];
            }
          }),
        ),
      ),
      settle: 200,
    );
    await lab.measure(3);
    await lab.hold(1.5);
    await lab.shot('middle');
  }, notes: 'Canvas.drawRawAtlas, all particles in one call, moved in Dart.'),
  'gpu.zoom': LabTest('drawn', (lab) async {
    lab.needCollector();
    final picture = NetworkImage(lab.collector.at('/img/big.jpg'));
    Object? error;
    await precacheImage(picture, lab.context, onError: (e, _) => error = e);
    lab.check(error == null, 'The big picture did not load: $error');
    lab.onClose(picture.evict);
    await lab.show(
      ClipRect(
        child: SizedBox.expand(
          child: ListenableBuilder(
            listenable: lab.t,
            builder: (context, child) {
              final s = 0.5 - 0.5 * cos(lab.t.value * pi / 2), size = lab.size;
              return Transform.scale(
                scale: 1 + 5 * s,
                child: Transform.translate(
                  offset: Offset(
                    size.width * 0.3 * s * sin(lab.t.value * 2),
                    size.height * 0.2 * s * cos(lab.t.value * 1.5),
                  ),
                  child: child,
                ),
              );
            },
            child: Image(image: picture, fit: BoxFit.cover),
          ),
        ),
      ),
      settle: 300,
    );
    await lab.measure(4);
    await lab.hold(1.4);
    await lab.shot('middle');
  }, notes: 'The whole picture is one texture at its full size, with mipmaps.'),
};

class _StarClip extends CustomClipper<Path> {
  const _StarClip();

  @override
  Path getClip(Size size) {
    final path = Path(), c = size.center(Offset.zero);
    for (var i = 0; i < 10; i++) {
      final a = i * pi / 5 - pi / 2, r = size.shortestSide * (i.isEven ? 0.5 : 0.24);
      final p = c + Offset(cos(a) * r, sin(a) * r);
      i == 0 ? path.moveTo(p.dx, p.dy) : path.lineTo(p.dx, p.dy);
    }
    return path..close();
  }

  @override
  bool shouldReclip(_StarClip old) => false;
}

class _Gradient extends CustomPainter {
  _Gradient(this.t, this.i) : super(repaint: t);
  final ValueNotifier<double> t;
  final int i;

  @override
  void paint(Canvas canvas, Size size) {
    final r = Offset.zero & size;
    canvas.drawRRect(
      RRect.fromRectAndRadius(r, const Radius.circular(14)),
      Paint()
        ..shader = LinearGradient(
          colors: [palette[i % 8], palette[(i + 3) % 8], palette[(i + 5) % 8]],
          transform: GradientRotation(t.value * 2 + i),
        ).createShader(r),
    );
  }

  @override
  bool shouldRepaint(_Gradient old) => true;
}

class _Plasma extends CustomPainter {
  _Plasma(this.t, this.shader) : super(repaint: t);
  final ValueNotifier<double> t;
  final ui.FragmentShader shader;

  @override
  void paint(Canvas canvas, Size size) {
    shader
      ..setFloat(0, size.width)
      ..setFloat(1, size.height)
      ..setFloat(2, t.value);
    canvas.drawRect(Offset.zero & size, Paint()..shader = shader);
  }

  @override
  bool shouldRepaint(_Plasma old) => true;
}

class _Flip extends StatelessWidget {
  const _Flip(this.t, this.i);
  final ValueNotifier<double> t;
  final int i;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: t,
    builder: (context, _) {
      final a = (t.value * 2.2 + i * 0.3) % (2 * pi), back = a > pi / 2 && a < 3 * pi / 2;
      return Transform(
        alignment: Alignment.center,
        transform: Matrix4.identity()
          ..setEntry(3, 2, 1 / 600)
          ..rotateY(back ? a + pi : a),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: back
              ? ColoredBox(
                  color: palette[i % 8],
                  child: Center(
                    child: Text(
                      '${i + 1}',
                      style: const TextStyle(color: Color(0xFFFFFFFF), fontSize: 24, fontWeight: FontWeight.w600),
                    ),
                  ),
                )
              : Pic(i),
        ),
      );
    },
  );
}
