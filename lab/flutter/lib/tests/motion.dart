import 'dart:async';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/scheduler.dart';

import '../core/host.dart' as host;
import '../core/lab.dart';
import '../core/model.dart';
import '../core/pic.dart';
import '../core/style.dart';

SpringDescription _soft(double stiffness, [double ratio = 0.7]) =>
    SpringDescription.withDampingRatio(mass: 1, stiffness: stiffness, ratio: ratio);

/// A value on a spring that keeps its speed when it gets a new target.
class Springy {
  Springy(this.spring, double from) : _now = SpringSimulation(spring, from, from, 0);
  final SpringDescription spring;
  SpringSimulation _now;
  double _since = 0;

  double x(double t) => _now.x(max(0, t - _since));

  void aim(double target, double t) {
    final s = max(0.0, t - _since);
    _now = SpringSimulation(spring, _now.x(s), target, _now.dx(s));
    _since = t;
  }
}

class Turning extends StatelessWidget {
  const Turning(this.t, {super.key});
  final ValueNotifier<double> t;

  @override
  Widget build(BuildContext context) => Center(
    child: ListenableBuilder(
      listenable: t,
      builder: (context, child) => Transform.rotate(angle: t.value * pi, child: child),
      child: Container(
        width: 160,
        height: 160,
        alignment: Alignment.topCenter,
        padding: const EdgeInsets.only(top: 14),
        decoration: BoxDecoration(color: accent, borderRadius: BorderRadius.circular(36)),
        child: Container(
          width: 24,
          height: 24,
          decoration: const BoxDecoration(color: Color(0xFFFFFFFF), shape: BoxShape.circle),
        ),
      ),
    ),
  );
}

final Tests motionTests = {
  'motion.views': LabTest(
    'drawn',
    (lab) async {
      for (final n in lab.entry.steps) {
        final orbits = Orbits(n, lab.size);
        await lab.show(
          Swarm(
            t: lab.t,
            apart: false,
            place: (i, t, size, m) {
              final p = orbits.at(i, t);
              m.setTranslationRaw(p.dx, p.dy, 0);
            },
            children: [
              for (var i = 0; i < n; i++)
                SizedBox.square(
                  dimension: 12,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: palette[i % palette.length],
                      borderRadius: BorderRadius.circular(3),
                    ),
                  ),
                ),
            ],
          ),
          settle: 200,
        );
        await lab.measure(2, key: '$n');
        if (n == 1000) {
          await lab.hold(1);
          await lab.shot('1000');
        }
      }
    },
    notes: 'Every square is a widget with its own render object. Flow moves them with a matrix each, so nothing is built or laid out again.',
  ),
  'motion.canvas': LabTest('drawn', (lab) async {
    final dpr = View.of(lab.context).devicePixelRatio;
    final square = await Sprites.shape(
      12,
      dpr,
      (c, p) => c.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(0, 0, 12, 12), const Radius.circular(3)), p),
    );
    lab.onClose(square.dispose);
    for (final n in lab.entry.steps) {
      final orbits = Orbits(n, lab.size), scale = 12 / square.width;
      await lab.show(
        CustomPaint(
          size: Size.infinite,
          painter: Sprites(lab.t, square, n, (t, size, transforms, colors) {
            for (var i = 0; i < n; i++) {
              final p = orbits.at(i, t);
              transforms[i * 4] = scale;
              transforms[i * 4 + 2] = p.dx;
              transforms[i * 4 + 3] = p.dy;
              colors[i] = palette[i % palette.length].toARGB32();
            }
          }),
        ),
        settle: 200,
      );
      await lab.measure(2, key: '$n');
      if (n == 1000) {
        await lab.hold(1);
        await lab.shot('1000');
      }
    }
  }, notes: 'One CustomPainter with Canvas.drawRawAtlas: all squares in one call.'),
  'motion.springs': LabTest('drawn', (lab) async {
    final size = lab.size;
    late List<Springy> xs, ys;
    late Gen gen;
    late int jumps;
    var target = Offset.zero;
    void reset() {
      gen = Gen();
      jumps = 0;
      target = size.center(Offset.zero);
      xs = [for (var i = 0; i < 60; i++) Springy(_soft(40 + i * 3.0), target.dx)];
      ys = [for (var i = 0; i < 60; i++) Springy(_soft(40 + i * 3.0), target.dy)];
    }

    void tick(double t) {
      if (t < jumps * 0.4) return;
      final at = jumps++ * 0.4;
      target = Offset(40 + gen.unit() * (size.width - 80), 40 + gen.unit() * (size.height - 80));
      for (var i = 0; i < 60; i++) {
        final a = i * 2.39996, r = 4.0 * sqrt(i);
        xs[i].aim(target.dx + r * cos(a), at);
        ys[i].aim(target.dy + r * sin(a), at);
      }
    }

    reset();
    await lab.show(
      Swarm(
        t: lab.t,
        apart: false,
        place: (i, t, _, m) => m.setTranslationRaw(xs[i].x(t) - 14, ys[i].x(t) - 14, 0),
        children: [
          for (var i = 0; i < 60; i++)
            SizedBox.square(
              dimension: 28,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: palette[i % palette.length].withValues(alpha: 0.85),
                  shape: BoxShape.circle,
                ),
              ),
            ),
        ],
      ),
      settle: 200,
    );
    await lab.measure(4, tick: tick);
    reset();
    await lab.play(2.1, tick: tick);
    await lab.shot('middle');
  }, notes: 'SpringSimulation, two per circle, given a new target with its current speed. Placed with Flow.'),
  'motion.list': LabTest(
    'drawn',
    (lab) async {
      lab.note(Pic.what);
      const row = 72.0;
      final scroll = ScrollController(), there = <int>{};
      lab.onClose(scroll.dispose);
      await lab.show(
        ListView.builder(controller: scroll, itemCount: 2000, itemExtent: row, itemBuilder: (_, i) => _Row(i, there)),
        settle: 800,
      );
      var frames = 0, blank = 0;
      var watching = true;
      void look(Duration _) {
        if (!watching || lab.closed) return;
        frames++;
        final first = (scroll.offset / row).floor(),
            last = ((scroll.offset + scroll.position.viewportDimension - 1) / row).floor();
        for (var i = first; i <= last && i < 2000; i++) {
          if (!there.contains(i)) {
            blank++;
            break;
          }
        }
        SchedulerBinding.instance.addPostFrameCallback(look);
      }

      SchedulerBinding.instance.addPostFrameCallback(look);
      unawaited(scroll.animateTo(20000, duration: const Duration(seconds: 4), curve: Curves.linear));
      await lab.measure(4);
      watching = false;
      lab.check((scroll.offset - 20000).abs() < 800, 'The list stopped at ${scroll.offset.round()}.');
      lab.metric('blank', 100 * blank / frames);
      scroll.jumpTo(10000);
      await lab.shot('middle', settle: 500);
    },
    notes: 'ListView.builder with a fixed row height. Flutter builds every visible row before it draws the frame; only pictures can come later, and they are not counted in blank.',
  ),
  'motion.layout': LabTest(
    'drawn',
    (lab) async {
      final cards = _Cards(30);
      await lab.show(_Shuffle(cards), settle: 200);
      await lab.measureWhile(() async {
        for (var i = 0; i < 4; i++) {
          cards.shuffle();
          await lab.wait(800);
        }
      });
      cards.shuffle();
      await lab.wait(160);
      await lab.shot('middle', settle: 0);
    },
    notes: 'AnimatedPositioned in a Stack with positions worked out in Dart. Flutter has no automatic layout animation for a wrap.',
  ),
  'motion.merge': LabTest('drawn', (lab) async {
    final program = await ui.FragmentProgram.fromAsset('shaders/blobs.frag');
    final shader = program.fragmentShader();
    lab.onClose(shader.dispose);
    await lab.show(CustomPaint(size: Size.infinite, painter: _Blobs(lab.t, shader)), settle: 200);
    await lab.measure(4);
    await lab.hold(1.2);
    await lab.shot('middle');
  }, notes: 'A fragment shader sums the pull of the five blobs in every pixel.'),
  'motion.combine': LabTest('drawn', (lab) async {
    late List<Springy> s;
    late Gen gen;
    late int turns;
    void reset() {
      gen = Gen();
      turns = 0;
      s = [
        Springy(_soft(120), 0),
        Springy(_soft(90), 0),
        Springy(_soft(70, 0.5), 0),
        Springy(_soft(150), 1),
        Springy(_soft(60, 1), 0),
        Springy(_soft(100, 1), 24),
      ];
    }

    void tick(double t) {
      if (t < turns * 0.5) return;
      final at = turns++ * 0.5;
      s[0].aim((gen.unit() - 0.5) * 200, at);
      s[1].aim((gen.unit() - 0.5) * 260, at);
      s[2].aim((gen.unit() - 0.5) * pi, at);
      s[3].aim(0.6 + gen.unit() * 0.9, at);
      s[4].aim(turns.isOdd ? 1 : 0, at);
      s[5].aim(gen.unit() * 70, at);
    }

    reset();
    await lab.show(
      Center(
        child: ListenableBuilder(
          listenable: lab.t,
          builder: (context, _) {
            final t = lab.t.value;
            return Transform.translate(
              offset: Offset(s[0].x(t), s[1].x(t)),
              child: Transform.rotate(
                angle: s[2].x(t),
                child: Transform.scale(
                  scale: s[3].x(t),
                  child: Container(
                    width: 140,
                    height: 140,
                    decoration: BoxDecoration(
                      color: Color.lerp(accent, const Color(0xFFFF5A2A), s[4].x(t).clamp(0.0, 1.0)),
                      borderRadius: BorderRadius.circular(s[5].x(t).clamp(0.0, 70.0)),
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ),
      settle: 200,
    );
    await lab.measure(4, tick: tick);
    reset();
    await lab.play(1.7, tick: tick);
    await lab.shot('middle');
  }, notes: 'Six SpringSimulations read in one builder.'),
  'motion.path': LabTest('drawn', (lab) async {
    await lab.show(CustomPaint(size: Size.infinite, painter: _Star(lab.t)), settle: 200);
    await lab.measure(3);
    await lab.hold(0.55);
    await lab.shot('middle');
  }, notes: 'A CustomPainter builds the path again every frame.'),
  'motion.busy': LabTest(
    'drawn',
    (lab) async {
      await lab.show(Turning(lab.t), settle: 200);
      var rounds = 0;
      final work = Timer.periodic(const Duration(milliseconds: 100), (_) {
        final clock = Stopwatch()..start();
        while (clock.elapsedMicroseconds < 30000) {}
        rounds++;
      });
      lab.onClose(work.cancel);
      await lab.measure(4);
      work.cancel();
      lab.note('The work ran $rounds times.');
    },
    notes: 'Flutter animations run on the same thread as the app’s Dart code, so work there holds them up. The usual cure is an isolate, see work.away.',
  ),
  'motion.text': LabTest('drawn', (lab) async {
    const style = TextStyle(fontSize: 13, fontFeatures: [ui.FontFeature.tabularFigures()]);
    await lab.show(
      Padding(
        padding: const EdgeInsets.all(8),
        child: ListenableBuilder(
          listenable: lab.t,
          builder: (context, _) {
            final frame = (lab.t.value * 1000).round();
            return LayoutBuilder(
              builder: (context, box) => Wrap(
                children: [
                  for (var i = 0; i < 200; i++)
                    SizedBox(
                      width: box.maxWidth / 6,
                      height: box.maxHeight / 34,
                      child: Text('${frame * (i % 9 + 1) + i * 37}', style: style, textAlign: TextAlign.center),
                    ),
                ],
              ),
            );
          },
        ),
      ),
      settle: 200,
    );
    await lab.measure(3);
    await lab.hold(1.5);
    await lab.shot('middle');
  }, notes: '200 Text widgets built and laid out again every frame.'),
  'motion.gesture': LabTest(
    'drawn',
    (lab) => lab.stay(_Throw(lab)),
    notes: 'lag_ms is from Dart receiving the touch until the frame that shows it was drawn. The time iOS needs before and after that is not in it.',
  ),
};

class _Row extends StatefulWidget {
  const _Row(this.i, this.there);
  final int i;
  final Set<int> there;

  @override
  State<_Row> createState() => _RowState();
}

class _RowState extends State<_Row> {
  @override
  void initState() {
    super.initState();
    widget.there.add(widget.i);
  }

  @override
  void dispose() {
    widget.there.remove(widget.i);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 16),
    child: Row(
      children: [
        ClipRRect(borderRadius: BorderRadius.circular(12), child: Pic(widget.i, width: 52, height: 52)),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Walk ${widget.i + 1}', maxLines: 1),
              Text(
                '${(widget.i * 7) % 23 + 1} km, ${(widget.i * 13) % 50 + 10} minutes',
                maxLines: 1,
                style: small.copyWith(color: soft(context)),
              ),
            ],
          ),
        ),
        CupertinoButton.tinted(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
          minimumSize: const Size(44, 32),
          onPressed: () {},
          child: const Text('Open', style: TextStyle(fontSize: 15)),
        ),
      ],
    ),
  );
}

class _Cards extends ChangeNotifier {
  _Cards(int count) {
    for (var i = 0; i < count; i++) {
      order.add((i, 50 + _gen.unit() * 70));
    }
  }
  final _gen = Gen();
  final order = <(int, double)>[];

  void shuffle() {
    for (var i = order.length - 1; i > 0; i--) {
      final j = _gen.next() % (i + 1), keep = order[i];
      order[i] = order[j];
      order[j] = keep;
    }
    order.removeLast();
    notifyListeners();
  }
}

class _Shuffle extends StatelessWidget {
  const _Shuffle(this.cards);
  final _Cards cards;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) => ListenableBuilder(
      listenable: cards,
      builder: (context, _) {
        final places = <int, Rect>{};
        var x = 12.0, y = 12.0;
        for (final (id, width) in cards.order) {
          if (x + width > box.maxWidth - 12) {
            x = 12;
            y += 72;
          }
          places[id] = Rect.fromLTWH(x, y, width, 64);
          x += width + 8;
        }
        return Stack(
          children: [
            for (var i = 0; i < 30; i++)
              if (places[i] case final r?)
                AnimatedPositioned.fromRect(
                  key: ValueKey(i),
                  rect: r,
                  duration: const Duration(milliseconds: 500),
                  curve: Curves.easeInOutCubic,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: palette[i % palette.length],
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Center(
                      child: Text(
                        '${i + 1}',
                        style: const TextStyle(color: Color(0xFFFFFFFF), fontWeight: FontWeight.w600),
                      ),
                    ),
                  ),
                ),
          ],
        );
      },
    ),
  );
}

class _Blobs extends CustomPainter {
  _Blobs(this.t, this.shader) : super(repaint: t);
  final ValueNotifier<double> t;
  final ui.FragmentShader shader;

  @override
  void paint(Canvas canvas, Size size) {
    shader
      ..setFloat(0, size.width)
      ..setFloat(1, size.height);
    for (var i = 0; i < 5; i++) {
      final a = t.value * (1.2 + i * 0.35) + i * 1.3, r = size.width * (0.16 + 0.03 * i);
      shader
        ..setFloat(2 + i * 2, size.width / 2 + r * cos(a))
        ..setFloat(3 + i * 2, size.height / 2 + r * sin(a * 1.2));
    }
    shader.setFloat(12, size.width * 0.1);
    canvas.drawRect(Offset.zero & size, Paint()..shader = shader);
  }

  @override
  bool shouldRepaint(_Blobs old) => true;
}

class _Star extends CustomPainter {
  _Star(this.t) : super(repaint: t);
  final ValueNotifier<double> t;

  @override
  void paint(Canvas canvas, Size size) {
    const points = 200;
    final round = 0.5 - 0.5 * cos(t.value * 2 * pi / 1.5),
        big = size.shortestSide * 0.42,
        center = size.center(Offset.zero);
    final path = Path();
    for (var i = 0; i < points * 2; i++) {
      final a = i * pi / points - pi / 2, r = i.isEven ? big : big * (0.72 + 0.28 * round);
      final p = center + Offset(cos(a) * r, sin(a) * r);
      i == 0 ? path.moveTo(p.dx, p.dy) : path.lineTo(p.dx, p.dy);
    }
    canvas.drawPath(path..close(), Paint()..color = accent);
  }

  @override
  bool shouldRepaint(_Star old) => true;
}

class _Throw extends StatefulWidget {
  const _Throw(this.lab);
  final Lab lab;

  @override
  State<_Throw> createState() => _ThrowState();
}

class _ThrowState extends State<_Throw> with SingleTickerProviderStateMixin {
  late final AnimationController _spring = AnimationController.unbounded(vsync: this)
    ..addListener(() => setState(() => _at = _from * _spring.value));
  Offset _at = Offset.zero, _from = Offset.zero;
  bool _waiting = false;

  @override
  void dispose() {
    _spring.dispose();
    super.dispose();
  }

  Future<void> _moved() async {
    if (_waiting) return;
    _waiting = true;
    final start = host.now();
    final shown = await host.FrameWatch.instance.painted();
    widget.lab.sample('lag_ms', shown - start);
    widget.lab.result.status = 'pass';
    _waiting = false;
  }

  @override
  Widget build(BuildContext context) => Center(
    child: Transform.translate(
      offset: _at,
      child: GestureDetector(
        dragStartBehavior: DragStartBehavior.down,
        onPanStart: (_) => _spring.stop(),
        onPanUpdate: (d) {
          setState(() => _at += d.delta);
          _moved();
        },
        onPanEnd: (d) {
          _from = _at;
          final speed = _from.distance == 0
              ? 0.0
              : (d.velocity.pixelsPerSecond.dx * _from.dx + d.velocity.pixelsPerSecond.dy * _from.dy) /
                    _from.distanceSquared;
          _spring.animateWith(SpringSimulation(_soft(140, 0.6), 1, 0, speed));
        },
        child: Container(
          width: 180,
          height: 240,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: accent, borderRadius: BorderRadius.circular(28)),
          child: const Text(
            'Throw me',
            style: TextStyle(color: Color(0xFFFFFFFF), fontWeight: FontWeight.w600),
          ),
        ),
      ),
    ),
  );
}
