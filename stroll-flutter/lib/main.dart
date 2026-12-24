import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'art.dart';
import 'pages.dart';
import 'sheets.dart';
import 'ui.dart';
import 'world.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await loadArt();
  runApp(const App());
}

class App extends StatelessWidget {
  const App({super.key});
  @override
  Widget build(BuildContext context) => WidgetsApp(
      title: 'Stroll · Flutter',
      color: lime,
      debugShowCheckedModeBanner: false,
      builder: (c, _) => const DefaultTextStyle(style: TextStyle(fontFamily: 'Inter', color: ink), child: Shell()));
}

/// Fills a phone; on anything wider (web, desktop) draws a phone round it.
class Shell extends StatelessWidget {
  const Shell({super.key});
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (c, box) {
        if (box.maxWidth < 520) {
          final k = box.maxWidth / 402;
          return FittedBox(fit: BoxFit.fill, child: SizedBox(width: 402, height: box.maxHeight / k, child: Stage(height: box.maxHeight / k, framed: kIsWeb)));
        }
        return ColoredBox(
            color: const Color(0xFFE9E9EC),
            child: Center(
                child: FittedBox(
                    child: Padding(
                        padding: const EdgeInsets.all(26),
                        child: Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(color: const Color(0xFF000000), borderRadius: BorderRadius.circular(66), boxShadow: const [BoxShadow(color: Color(0x33000020), blurRadius: 50, offset: Offset(0, 26)), BoxShadow(color: Color(0xFFFFFFFF), spreadRadius: 2)]),
                            child: ClipRRect(borderRadius: BorderRadius.circular(58), child: const SizedBox(width: 402, height: 874, child: Stage(height: 874, framed: true))))))));
      });
}

class Stage extends StatefulWidget {
  const Stage({super.key, required this.height, required this.framed});
  final double height;
  final bool framed;
  @override
  State<Stage> createState() => _StageState();
}

class _StageState extends State<Stage> with SingleTickerProviderStateMixin {
  final World o = World();
  late final Ticker ticker;
  double last = 0;

  @override
  void initState() {
    super.initState();
    ticker = createTicker((d) {
      final t = d.inMicroseconds / 1e6, dt = t - last;
      last = t;
      if (o.tick(dt)) o.poke();
    })
      ..start();
    HardwareKeyboard.instance.addHandler(_key);
  }

  bool _key(KeyEvent e) {
    if (!o.chat || e is KeyUpEvent) return false;
    if (e.logicalKey == LogicalKeyboardKey.backspace) {
      o.key('⌫');
    } else if (e.logicalKey == LogicalKeyboardKey.enter) {
      o.key('⏎');
    } else if (e.character != null && e.character!.length == 1) {
      o.caps = false;
      o.key(e.character!);
    } else {
      return false;
    }
    return true;
  }

  @override
  void dispose() {
    HardwareKeyboard.instance.removeHandler(_key);
    ticker.dispose();
    o.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    o.H = widget.height;
    return ClipRect(
        child: ListenableBuilder(
            listenable: o,
            builder: (c, _) {
              final blur = math.max(o.s.v, o.cs.v).clamp(0.0, 1.0);
              return Stack(clipBehavior: Clip.hardEdge, children: [
                const Positioned.fill(child: ColoredBox(color: page)),
                Positioned.fill(
                    child: DragSurface(o,
                        child: Stack(clipBehavior: Clip.none, children: [
                          if (o.w[0].v > .01) MapPage(o),
                          if (o.w[1].v > .01) BoardPage(o),
                          if (o.w[2].v > .01) ChatsPage(o),
                          if (o.w[3].v > .01) ShopPage(o),
                          ..._heads(o),
                        ]))),
                if (o.w[3].v > .3) ...shopItems(o),
                if (o.w[0].v > .01) MapControls(o),
                TabBarX(o),
                if (blur > .004)
                  Positioned.fill(
                      child: GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: () => o.chat ? o.closeChat() : o.closeSheet(),
                          child: BackdropFilter(filter: ui.ImageFilter.blur(sigmaX: 7 * blur, sigmaY: 7 * blur), child: ColoredBox(color: Color.fromRGBO(20, 20, 30, .3 * blur))))),
                if (o.w[1].v > .01 || o.s.v > .01) BadgeSheet(o, key: const ValueKey('badges')), // keyed: siblings come and go mid-drag
                if (o.s.v > .02) you(o),
                if (o.cs.v > .004) ChatSheet(o, key: const ValueKey('chat')),
                ..._flight(o),
                if (widget.framed) const StatusBar(),
                if (widget.framed)
                  Positioned(left: 133, bottom: 8, width: 136, height: 5, child: IgnorePointer(child: DecoratedBox(decoration: BoxDecoration(color: ink, borderRadius: BorderRadius.circular(3))))),
              ]);
            }));
  }

  static Widget you(World o, {bool under = false}) {
    final p = under ? o.headPose(youI) : o.youPose(), q = o.squash.v;
    return posed(p, GestureDetector(onTap: () => o.tab == 3 && !o.sheet ? o.squash.go(1, k: 330, c: 9, vel: -5) : null, child: Sticker(book.heads['you']!, pins: o.youPins())), key: ValueKey('you$under'), sx: 1 + (1 - q) * .55, sy: q, lift: 0);
  }

  List<Widget> _heads(World o) {
    final out = <Widget>[], m = clamp01(o.w[0].v), b = clamp01(o.w[1].v);
    // farthest column first so the focused head lands on top
    final order = List.generate(8, (i) => i)..sort((a, c) => (o.slot[c].v - o.f.v).abs().compareTo((o.slot[a].v - o.f.v).abs()));
    for (final i in order) {
      final p = o.headPose(i), who = people[i];
      if (p.size < 1 || p.x < -90 || p.x > 492) continue;
      if (i == youI && o.s.v > .02) continue;
      out.add(i == youI
          ? you(o, under: true)
          : posed(p, GestureDetector(onTap: () => o.openChat(i, from: p), child: Sticker(book.heads[who.id]!, )), key: ValueKey(who.id)));
      final last = o.threads[callumI]?.where((m) => m.kind == Kind.text && !m.me).lastOrNull;
      final say = who.id == 'joan' && o.unread > 0 ? 'Same again today?' : (i == callumI && (o.threads[callumI]?.length ?? 0) > 3 && last != null) ? last.text : null;
      if (m > .02) {
        final op = clamp01(m * 1.6 - .6) * clamp01(o.born[i].v), sc = math.max(.01, o.born[i].v);
        out.add(at(p.x, p.y + 47 * sc, IgnorePointer(child: Opacity(opacity: say != null && i != callumI ? 0 : op, child: Transform.scale(scale: sc, child: say != null && i == callumI ? const SizedBox() : i == youI ? const Pill('You', dark: true) : who.eta.isEmpty ? const SizedBox() : Pill(who.eta))))));
        if (say != null) out.add(at(math.max(p.x, 24 + say.length * 3.9), p.y - 58 * sc, IgnorePointer(child: Opacity(opacity: op, child: Transform.scale(scale: sc, child: Bubble(say, tail: math.min(0, p.x - (24 + say.length * 3.9))))))));
      }
      if (b > .02) {
        final fo = o.focusOf(i), d = (o.slot[i].v - o.f.v).abs();
        if (d < 3) out.add(at(o.colX(i), o.colTop(i) + 9 + 3 * fo, IgnorePointer(child: Opacity(opacity: clamp01(b * 2 - 1) * clamp01(o.rise[i].v), child: Pill(who.name, dark: i == youI, size: 14)))));
      }
    }
    return out;
  }

  List<Widget> _flight(World o) {
    final out = <Widget>[];
    final pin = o.pinWorld();
    if (o.burst < 1 && o.worn != null) {
      final a = book.badges[o.worn]!, u = Curves.easeOutCubic.transform(clamp01(o.burst));
      out.add(at(pin.dx, pin.dy, IgnorePointer(child: SizedBox(width: 34 + 92 * u, height: 34 + 92 * u, child: CustomPaint(painter: RingPainter(a, a.accent!.withValues(alpha: .75 * (1 - u)), 9 * (1 - u) + 2))))));
    }
    if (o.daisyPop < 1) {
      final u = o.daisyPop, e = Curves.easeOut.transform(u);
      out.add(at(pin.dx - 52 * e, pin.dy - 40 * math.sin(math.min(1, u * 1.1) * math.pi * .9) + 34 * u * u, IgnorePointer(child: Opacity(opacity: clamp01((1 - u) * 3), child: Transform.rotate(angle: -4 * u, child: SizedBox(width: 24, height: 24, child: Sticker(book.one['daisy']!)))))));
    }
    if (o.flying >= 0) {
      final p = o.flightPose(), info = badgeInfo[o.flying], rev = math.cos(p.ry) < 0;
      out.add(posed(rev ? Pose(p.x, p.y, p.size, rz: p.rz, ry: p.ry + math.pi) : p, rev ? BadgeBack(info) : Sticker(book.badges[info.id]!), key: const ValueKey('flight')));
    }
    return out;
  }
}

class RingPainter extends CustomPainter {
  RingPainter(this.a, this.color, this.w);
  final Art a;
  final Color color;
  final double w;
  @override
  void paint(Canvas c, Size s) {
    final k = s.width / a.box.width;
    c.scale(k);
    c.translate(-a.box.left, -a.box.top);
    c.drawPath(
        a.outline,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = w / k * .5
          ..strokeJoin = StrokeJoin.round);
  }

  @override
  bool shouldRepaint(RingPainter o) => true;
}

class StatusBar extends StatelessWidget {
  const StatusBar({super.key});
  @override
  Widget build(BuildContext context) => Positioned(
      left: 0,
      right: 0,
      top: 0,
      height: 56,
      child: IgnorePointer(
          child: Stack(children: [
        at(68, 33, tx('9:41', 16.5, w: w6, ls: -.3)),
        Positioned(left: 139, top: 14, width: 124, height: 36, child: DecoratedBox(decoration: BoxDecoration(color: const Color(0xFF000000), borderRadius: BorderRadius.circular(20)))),
        const Positioned(left: 281, top: 22, child: Ico('signal', size: 21)),
        at(318, 33, tx('5G', 15, ls: -.3)),
        Positioned(left: 334, top: 25, width: 26, height: 16, child: Container(alignment: Alignment.center, decoration: BoxDecoration(color: ink, borderRadius: BorderRadius.circular(5)), child: tx('88', 11.5, w: w7, c: white))),
      ])));
}
