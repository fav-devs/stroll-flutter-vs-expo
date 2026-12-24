import 'dart:math' as math;
import 'package:flutter/widgets.dart';
import 'art.dart';
import 'ui.dart';
import 'world.dart';

/// Grab handle that bends in the direction it is being thrown.
class Handle extends StatelessWidget {
  const Handle(this.vel, {super.key});
  final double vel;
  @override
  Widget build(BuildContext context) => CustomPaint(size: const Size(38, 12), painter: _HandleP((vel * -1.6).clamp(-7.0, 7.0)));
}

class _HandleP extends CustomPainter {
  _HandleP(this.b);
  final double b;
  @override
  void paint(Canvas c, Size s) => c.drawPath(
      Path()
        ..moveTo(3, 6 - b / 2)
        ..lineTo(19, 6 + b / 2)
        ..lineTo(35, 6 - b / 2),
      Paint()
        ..color = const Color(0xFFD0D0D6)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 5
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round);
  @override
  bool shouldRepaint(_HandleP o) => o.b != b;
}

class BadgeSheet extends StatelessWidget {
  const BadgeSheet(this.o, {super.key});
  final World o;

  /// A finger that lands on the honeycomb explores it; only the header moves the sheet then.
  static bool _exploring = false;

  void _drag(DragUpdateDetails d) {
    if (_exploring) return;
    o.s.set((o.s.v - d.delta.dy / (529 + o.bot)).clamp(-.03, 1.04));
    o.sVel = -d.delta.dy * .09;
    if (o.s.v > .02 && !o.sheet && !_primed) {
      _primed = true;
      o.bf.set(o.badge.toDouble());
    }
    o.poke();
  }

  static bool _primed = false;
  void _end(DragEndDetails d) {
    _primed = false;
    if (_exploring) return;
    final v = -d.velocity.pixelsPerSecond.dy / 529;
    (o.s.v + v * .18) > .5 ? o.openSheet(null, v) : o.closeSheet(v);
  }

  @override
  Widget build(BuildContext context) {
    final t = o.s.v, k = clamp01(t), inV = clamp01(o.w[1].v), hid = (1 - math.max(inV, k)) * 260;
    final l = lerp(10, 0, k), top = o.sheetTop + hid, h = lerp(133, o.H - 108 + 40, t);
    final order = List.generate(9, (i) => i);
    final poses = [for (var i = 0; i < 9; i++) o.badgePose(i)];
    order.sort((a, b) => poses[a].z.compareTo(poses[b].z));
    final det = clamp01((t - .55) / .45) * clamp01(o.det.v), lift = o.sheetTop - 108 + (1 - o.det.v) * 34;
    // Drags live on one ancestor so they work over badges and buttons alike;
    // taps stay on the individual pieces.
    return Positioned.fill(
        child: Listener(
            onPointerDown: (e) {
              _exploring = o.mode == 1 && o.s.v >= .9 && e.localPosition.dy >= top + 80;
              _touch(e.localPosition, top, 1);
            },
            onPointerMove: (e) => _touch(e.localPosition, top, 1),
            onPointerUp: (e) => _touch(e.localPosition, top, 0),
            onPointerCancel: (e) => _touch(e.localPosition, top, 0),
            child: GestureDetector(
                behavior: HitTestBehavior.deferToChild,
                onVerticalDragUpdate: _drag,
                onVerticalDragEnd: _end,
                onHorizontalDragUpdate: (d) {
                  if (k < .5) {
                    o.strip.set((o.strip.v - d.delta.dx).clamp(-30.0, 330.0));
                  } else if (o.mode != 1) {
                    o.bf.set(o.bf.v - d.delta.dx / (o.mode == 0 ? 118 : 132));
                  }
                  o.poke();
                },
                onHorizontalDragEnd: (d) {
                  final v = d.velocity.pixelsPerSecond.dx;
                  if (k < .5) {
                    o.strip.go((o.strip.v - v * .2).clamp(0.0, 303.0), k: 90, c: 17, vel: -v);
                  } else if (o.mode != 1) {
                    o.snapBadge(-v / 125);
                  }
                },
                child: Stack(clipBehavior: Clip.none, children: [
      Positioned(
          left: l,
          top: top,
          width: 402 - 2 * l,
          height: h,
          child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => k < .5 ? o.openSheet() : null,
              child: Container(decoration: BoxDecoration(color: const Color(0xFFFDFDFE), borderRadius: BorderRadius.circular(lerp(38, 42, k)))))),
      Positioned(left: 182, top: top + 6, child: IgnorePointer(child: Handle(o.sVel))),
      // the title trails the sheet a touch
      Positioned(left: lerp(33, 117, k), top: top + lerp(20, 23, k) + o.sVel * 1.2, child: IgnorePointer(child: tx('Badges', lerp(18.5, 22, k), w: w7, ls: -.6))),
      Positioned(left: lerp(327, 118, Curves.easeInOut.transform(k)), top: top + lerp(22, 49, k) + o.sVel * 2.2, child: IgnorePointer(child: tx('4 of 9', 15.5, w: w4, c: grey))),
      if (k > .3) ...[
        Positioned(right: 73, top: top + 21, child: Opacity(opacity: clamp01(k * 2 - 1), child: Round('', name: 'Change layout', on: o.cycleMode, child: ModeDots(o.mode)))),
        Positioned(right: 21, top: top + 21, child: Opacity(opacity: clamp01(k * 2 - 1), child: Round('down', name: 'Close badges', on: o.closeSheet))),
      ],
      for (final i in order)
        if (poses[i].op > .01 && poses[i].size > 1 && inV + k > .02)
          _badge(i, poses[i], hid * (1 - k), k),
      if (det > .01) ..._detail(det, lift),
      if (t > .3) ..._buttons(clamp01((t - .3) / .4) * clamp01(o.det.v), (1 - clamp01(t)) * 60 + (1 - o.det.v) * 34),
    ]))));
  }

  void _touch(Offset p, double top, double on) {
    if (o.mode != 1 || o.s.v < .9 || (on == 1 && p.dy < top + 80)) return;
    o.touchAt = Offset(p.dx, p.dy - (o.sheetTop - 108));
    o.touch[0].go(on, k: 160, c: 18);
    o.poke();
  }

  Widget _badge(int i, Pose p, double dy, double k) {
    final info = badgeInfo[i], rev = math.cos(p.ry) < -.02 && i == o.badge && o.spin.v != 0;
    final hot = info.date != null && k > .5 && i == o.badge;
    final q = Pose(p.x, p.y + dy, p.size, rz: p.rz, ry: rev ? p.ry + math.pi : p.ry, op: p.op);
    return posed(
        q,
        GestureDetector(
            behavior: HitTestBehavior.deferToChild,
            onTap: () {
              if (o.s.v < .5) return o.openSheet(i);
              if (o.mode == 1) {
                o.badge = i;
                o.bf.set(o.bf.v + o.wrap(i - o.bf.v));
                o.cycleMode();
              } else if (i == o.badge) {
                o.twirl();
              } else {
                o.focusBadge(i);
              }
            },
            child: Semantics(button: true, label: 'Badge ${info.title}', child: rev && info.date != null ? BadgeBack(info) : Sticker(book.badges[info.id]!, shiny: hot))),
        key: ValueKey(i));
  }

  List<Widget> _detail(double op, double lift) {
    final out = <Widget>[], near = o.bf.v.round();
    for (final n in [near]) {
      final d = n - o.bf.v, info = badgeInfo[((n % 9) + 9) % 9], a = op * clamp01(1 - 2.3 * d.abs());
      if (a < .01) continue;
      out.add(Positioned(
          key: ValueKey('d$n'),
          left: d * 210,
          top: 518 + lift + o.bot * .35,
          width: 402,
          child: IgnorePointer(
              child: Opacity(
                  opacity: a,
                  child: Column(children: [
                    tx(info.title, 34, w: w8, ls: -1.5),
                    const SizedBox(height: 7),
                    tx(info.sub, 16.5, w: w4, c: grey, ls: -.1),
                    const SizedBox(height: 14),
                    if (info.date != null)
                      tx(info.date!, 16, ls: -.2)
                    else ...[
                      Container(width: 192, height: 7, alignment: Alignment.centerLeft, decoration: BoxDecoration(color: const Color(0xFFECECF0), borderRadius: BorderRadius.circular(4)), child: Container(width: math.max(7, 192 * info.p * clamp01(1 - d.abs() * 1.4)), decoration: BoxDecoration(color: book.badges[info.id]!.accent, borderRadius: BorderRadius.circular(4)))),
                      const SizedBox(height: 12),
                      tx(info.note, 15.5, ls: -.2),
                    ],
                  ])))));
    }
    return out;
  }

  List<Widget> _buttons(double op, double dy) {
    if (op < .01) return const [];
    final info = badgeInfo[o.badge], got = info.date != null, off = got && o.worn == info.id, p = o.pick.v;
    const pals = [5, 4, 0, 3, 1, 7, 6];
    return [
      Positioned(
          left: 29,
          right: 29,
          top: 717 + o.bot + dy,
          height: 56,
          child: Opacity(
              opacity: op,
              child: Tap(
                  name: got ? (off ? 'Take it off' : 'Wear it') : 'Find someone',
                  on: o.primary,
                  scale: .97,
                  child: Container(
                      decoration: BoxDecoration(color: ink, borderRadius: BorderRadius.circular(28)),
                      child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Transform.rotate(angle: off ? -.3 : 0, child: Ico(got ? 'hat' : 'pin', size: 21, color: white)), const SizedBox(width: 9), tx(got ? (off ? 'Take it off' : 'Wear it') : 'Find someone', 16.5, w: w6, c: white, ls: -.2)]))))),
      Positioned(
          left: 29,
          right: 29,
          top: 784 + o.bot + dy * 1.4,
          height: 55,
          child: Opacity(
              opacity: op,
              child: Tap(
                  name: got ? 'Show a friend' : 'How far',
                  on: o.secondary,
                  scale: .97,
                  child: Container(
                      decoration: BoxDecoration(color: const Color(0xFFEFEFF2), borderRadius: BorderRadius.circular(28)),
                      child: Opacity(opacity: clamp01(1 - p * 2.5), child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Ico(got ? 'friend' : 'ring', size: 22), const SizedBox(width: 9), tx(got ? 'Show a friend' : 'How far', 16.5, w: w6, ls: -.2)])))))),
      if (p > .01)
        for (final (n, i) in pals.indexed)
          () {
            final q = Pose(201 + (n - 3) * 48.5 * p, 811 + o.bot, 52 * clamp01(p * 1.5), op: clamp01(p * 2 - .2), rz: (1 - p) * (n - 3) * .3);
            return posed(q, Tap(name: 'Send to ${people[i].name}', scale: 1.35, on: () => o.openChat(i, from: q, sendBadge: true), child: Sticker(book.heads[people[i].id]!)), key: ValueKey('pal$i'));
          }(),
    ];
  }
}

class BadgeBack extends StatelessWidget {
  const BadgeBack(this.info, {super.key});
  final BadgeInfo info;
  @override
  Widget build(BuildContext context) {
    final parts = (info.date ?? '').split(' with '), pal = parts.length > 1 ? parts[1].toLowerCase() : 'you';
    return FittedBox(
        child: SizedBox(
            width: 200,
            height: 200,
            child: Stack(children: [
              Positioned.fill(child: Sticker(book.one['badgeBack']!)),
              Positioned(left: 50, top: 22, width: 100, height: 100, child: Sticker(book.heads[pal]!)),
              Positioned(left: 41, right: 41, top: 117, height: 40, child: Container(decoration: BoxDecoration(color: white, borderRadius: BorderRadius.circular(5)), alignment: Alignment.center, child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [tx(parts.length > 1 ? 'with ${parts[1]}' : 'on your own', 15, w: w7, ls: -.4), tx(parts[0], 11, c: grey)]))),
            ])));
  }
}

/// The layout button: seven dots that rearrange into ring / grid / arc.
class ModeDots extends StatelessWidget {
  const ModeDots(this.mode, {super.key});
  final int mode;
  static final _sets = [
    [for (var i = 0; i < 9; i++) (Offset(11 + 8.5 * math.sin(i * .698), 11 + 6.3 * math.cos(i * .698)), 1.0 + 1.5 * math.max(0, math.cos(i * .698)))],
    [for (var i = 0; i < 9; i++) (Offset(4.5 + 6.5 * (i % 3), 4.0 + 6.2 * (i ~/ 3) + (i % 3 == 1 ? 3 : 0)), 1.8)],
    const [(Offset(11, 6), 3.4), (Offset(5, 11), 2.2), (Offset(17, 11), 2.2), (Offset(2.5, 16.5), 1.4), (Offset(19.5, 16.5), 1.4), (Offset(11, 6), 3.0), (Offset(11, 6), 3.0), (Offset(5, 11), 2.0), (Offset(17, 11), 2.0)],
  ];
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
      key: ValueKey(mode),
      tween: Tween(begin: 0, end: 1),
      duration: const Duration(milliseconds: 420),
      curve: Curves.easeOutBack,
      builder: (c, t, _) => CustomPaint(size: const Size(22, 22), painter: _Dots(_sets[(mode + 2) % 3], _sets[mode], t)));
}

class _Dots extends CustomPainter {
  _Dots(this.a, this.b, this.t);
  final List<(Offset, double)> a, b;
  final double t;
  @override
  void paint(Canvas c, Size s) {
    for (var i = 0; i < 9; i++) {
      c.drawCircle(Offset.lerp(a[i].$1, b[i].$1, t)!, math.max(0, lerp(a[i].$2, b[i].$2, t)), Paint()..color = ink);
    }
  }

  @override
  bool shouldRepaint(_Dots o) => o.t != t || o.b != b;
}

// ───────────────────────────────────────────── chat
class ChatSheet extends StatelessWidget {
  const ChatSheet(this.o, {super.key});
  final World o;
  double get top => lerp(o.H + 60, lerp(380 + o.bot, 108, o.kb.v), o.cs.v);
  double get inputY => lerp(808, 514, o.kb.v) + o.bot + (1 - o.cs.v) * 460;

  @override
  Widget build(BuildContext context) {
    final p = people[o.who], hx = Pose.mix(o.headFrom, Pose(61, top + 28, 104), o.headIn.v);
    final listTop = top + 84, bottom = inputY - 32;
    return Positioned.fill(
        child: Stack(clipBehavior: Clip.none, children: [
      Positioned(left: 0, right: 0, top: top, height: o.H - top + 80, child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onVerticalDragUpdate: (d) {
            o.cs.set((o.cs.v - d.delta.dy / 520).clamp(0, 1.03));
            o.poke();
          },
          onVerticalDragEnd: (d) {
            final v = -d.velocity.pixelsPerSecond.dy / 520;
            if (o.cs.v + v * .2 < .72) {
              o.closeChat(v);
            } else {
              o.cs.go(1, k: 170, c: 20, vel: v);
            }
          },
          child: const DecoratedBox(decoration: BoxDecoration(color: Color(0xFFF3F3F6), borderRadius: BorderRadius.vertical(top: Radius.circular(42)))))),
      Positioned(left: 182, top: top + 6, child: IgnorePointer(child: Handle(o.cs.vel * .7 + o.kb.vel * .5))),
      Positioned(
          left: 0,
          right: 0,
          top: listTop,
          height: math.max(0, bottom - listTop),
          child: ShaderMask(
              blendMode: BlendMode.dstIn,
              shaderCallback: (r) => const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x00000000), Color(0xFF000000)], stops: [0, .07]).createShader(r),
              child: Stack(clipBehavior: Clip.hardEdge, children: [for (final m in o.msgs) _msg(m)]))),
      ..._flyBadge(listTop, bottom),
      Positioned(left: 116, top: top + 18, child: IgnorePointer(child: tx(p.name, 21, w: w7, ls: -.7))),
      Positioned(left: 117, top: top + 45, child: IgnorePointer(child: Row(children: [if (p.eta.isNotEmpty) tx(p.eta, 14.5, w: w6, c: grey), tx(p.eta.isEmpty ? 'Not far · free all day' : ' away · free till 13:00', 14.5, w: w4, c: grey, ls: -.1)]))),
      Positioned(right: 20, top: top + 21, child: Round('down', name: 'Close chat', on: o.closeChat)),
      posed(hx, IgnorePointer(child: Sticker(book.heads[p.id]!, mood: o.who == callumI ? o.mood : 'n')), key: const ValueKey('chathead')),
      ..._composer(p),
      if (o.kb.v > .01) Keyboard(o, top: o.H - 325 + (1 - o.kb.v) * 330 + (1 - o.cs.v) * 460),
    ]));
  }

  List<Widget> _flyBadge(double listTop, double bottom) {
    if (o.badgeIn.v == 1 && o.badgeIn.vel == 0) return const [];
    final m = o.msgs.where((m) => m.kind == Kind.badge).lastOrNull;
    if (m == null) return const [];
    final to = Pose(324, bottom - m.y.v - 158 + 62, 126);
    return [posed(Pose.mix(o.badgeFrom, to, o.badgeIn.v), IgnorePointer(child: Sticker(book.badges[m.badge]!)), key: const ValueKey('sent'))];
  }

  Widget _msg(Msg m) {
    final s = math.max(.01, m.pop.v), al = m.me ? Alignment.bottomRight : Alignment.bottomLeft;
    final settled = o.badgeIn.v == 1 && o.badgeIn.vel == 0;
    final Widget body = switch (m.kind) {
      Kind.note => Center(child: tx(m.text, 13, w: w4, c: const Color(0xFFA6A6AE))),
      Kind.text => _bubble(m),
      Kind.typing => const _Typing(),
      Kind.head => Align(alignment: Alignment.bottomLeft, child: Padding(padding: const EdgeInsets.only(left: 4), child: SizedBox(width: 130, height: 130, child: Sticker(book.heads[people[o.who].id]!, mood: 'happy')))),
      Kind.badge => Align(alignment: Alignment.centerRight, child: SizedBox(width: 126, child: Column(children: [SizedBox(width: 126, height: 126, child: settled ? Sticker(book.badges[m.badge]!, shiny: true) : null), const SizedBox(height: 6), tx(m.text, 14, w: w6, ls: -.2)]))),
      Kind.photos => Photos(o),
    };
    return Positioned(
        key: ObjectKey(m),
        left: 16,
        right: 15,
        bottom: m.y.v + 2,
        height: m.h,
        child: m.kind == Kind.photos || m.kind == Kind.note ? Opacity(opacity: clamp01(m.pop.v * 1.5), child: Transform.scale(scale: .6 + .4 * s, alignment: al, child: body)) : Opacity(opacity: clamp01(m.pop.v * 2), child: Transform.scale(scale: .35 + .65 * s, alignment: al, child: body)));
  }

  Widget _bubble(Msg m) => Align(
      alignment: m.me ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
          height: 41,
          padding: const EdgeInsets.symmetric(horizontal: 15),
          decoration: BoxDecoration(color: m.me ? const Color(0xFF1B8CF8) : white, borderRadius: BorderRadius.only(topLeft: const Radius.circular(21), topRight: const Radius.circular(21), bottomLeft: Radius.circular(m.me ? 21 : 6), bottomRight: Radius.circular(m.me ? 6 : 21))),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [tx(m.text, 16.5, w: w4, c: m.me ? white : ink, ls: -.25)])));

  List<Widget> _composer(Person p) {
    final has = o.draft.isNotEmpty;
    return [
      Positioned(left: 16, top: inputY - 23, child: Round('pin', name: 'Share place', size: 47, color: white, ic: 23, on: () {
        o.closeChat();
        o.goTab(0);
      })),
      Positioned(
          left: 71,
          right: 15,
          top: inputY - 23,
          height: 47,
          child: GestureDetector(
              onTap: o.openKeys,
              child: Container(
                  decoration: BoxDecoration(color: white, borderRadius: BorderRadius.circular(24)),
                  child: Stack(clipBehavior: Clip.none, children: [
                    Positioned(left: 18, top: 0, bottom: 0, child: Row(children: [
                      if (has) tx(o.draft, 16.5, w: w4, ls: -.2),
                      if (o.kb.v > .5) const Caret(),
                      if (!has) tx('Message ${p.name}', 16.5, w: w4, c: const Color(0xFFA3A3AB), ls: -.2),
                    ])),
                    if (!has) const Positioned(right: 53, top: 12, child: Ico('clip', size: 23, color: Color(0xFF77777F))),
                    if (!has) Positioned(right: 2, top: 1, width: 45, height: 45, child: Sticker(book.heads['you']!, pins: o.youPins())),
                    if (has) Positioned(right: 5, top: 5, child: Round('up', name: 'Send', size: 37, ic: 22, color: const Color(0xFF1B8CF8), on: o.send, child: const Ico('up', size: 21, color: white))),
                  ])))),
    ];
  }
}

class Caret extends StatefulWidget {
  const Caret({super.key});
  @override
  State<Caret> createState() => _CaretState();
}

class _CaretState extends State<Caret> with SingleTickerProviderStateMixin {
  late final a = AnimationController(vsync: this, duration: const Duration(milliseconds: 1050))..repeat();
  @override
  void dispose() {
    a.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(animation: a, builder: (c, _) => Container(width: 2, height: 21, margin: const EdgeInsets.only(left: 1, right: 1), color: Color(a.value < .55 ? 0xFF1B8CF8 : 0x001B8CF8)));
}

class _Typing extends StatefulWidget {
  const _Typing();
  @override
  State<_Typing> createState() => _TypingState();
}

class _TypingState extends State<_Typing> with SingleTickerProviderStateMixin {
  late final a = AnimationController(vsync: this, duration: const Duration(milliseconds: 1000))..repeat();
  @override
  void dispose() {
    a.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Align(
      alignment: Alignment.centerLeft,
      child: Container(
          width: 67,
          height: 41,
          decoration: const BoxDecoration(color: white, borderRadius: BorderRadius.only(topLeft: Radius.circular(21), topRight: Radius.circular(21), bottomRight: Radius.circular(21), bottomLeft: Radius.circular(6))),
          child: AnimatedBuilder(
              animation: a,
              builder: (c, _) => Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    for (var i = 0; i < 3; i++)
                      () {
                        final s = math.max(0.0, math.sin((a.value - i * .16) * 2 * math.pi));
                        return Transform.translate(offset: Offset(0, -4 * s), child: Container(width: 8, height: 8, margin: const EdgeInsets.symmetric(horizontal: 2.2), decoration: BoxDecoration(shape: BoxShape.circle, color: Color.lerp(const Color(0xFFCFCFD5), const Color(0xFF8E8E96), s))));
                      }()
                  ]))));
}

class Photos extends StatelessWidget {
  const Photos(this.o, {super.key});
  final World o;
  @override
  Widget build(BuildContext context) {
    // tapping throws the top photo out sideways, then tucks it behind
    final t = o.photoSwap.v, out = math.sin(clamp01(t) * math.pi), top = o.photoTop;
    Widget photo(int i) {
      final front = i == top;
      return Positioned(
          key: ValueKey(i),
          left: (i == 0 ? 6 : 106) + (i == 0 ? -1 : 1) * out * 34,
          top: 8,
          width: 154,
          height: 193,
          child: Transform.rotate(
              angle: (i == 0 ? -.1 : .08) + (i == 0 ? -1 : 1) * out * .1,
              child: Transform.scale(
                  scale: front ? 1 : .97,
                  child: Container(
                      padding: const EdgeInsets.all(3),
                      decoration: BoxDecoration(color: white, borderRadius: BorderRadius.circular(20), boxShadow: const [BoxShadow(color: Color(0x22000020), blurRadius: 14, offset: Offset(0, 5))]),
                      child: ClipRRect(
                          borderRadius: BorderRadius.circular(17),
                          child: Stack(children: [
                            Positioned.fill(child: Picture(book.photos[i == 0 ? 'bite' : 'tin']!)),
                            Positioned(left: 26, top: 38, width: 104, height: 104, child: Transform.rotate(angle: i == 0 ? .06 : -.05, child: BareHead(i == 0 ? 'happy' : 'n'))),
                          ]))))));
    }

    return Semantics(button: true, label: 'Photos', child: GestureDetector(onTap: o.shufflePhotos, onPanEnd: (_) => o.shufflePhotos(), child: Stack(clipBehavior: Clip.none, children: [photo(1 - top), photo(top)])));
  }
}

/// Callum without the die-cut border, for inside the photos.
class BareHead extends StatelessWidget {
  const BareHead(this.mood, {super.key});
  final String mood;
  @override
  Widget build(BuildContext context) => CustomPaint(painter: _Bare(mood), size: Size.infinite);
}

class _Bare extends CustomPainter {
  _Bare(this.mood);
  final String mood;
  @override
  void paint(Canvas c, Size s) {
    final a = book.heads['callum']!;
    c.scale(s.width / a.box.width);
    c.translate(-a.box.left, -a.box.top);
    for (final sh in a.shapes) {
      if (sh.mood == null || sh.mood == 'n') sh.paint(c);
    }
    a.paintEyes(c, .2, 1, mood);
    a.paintAfter(c);
  }

  @override
  bool shouldRepaint(_) => false;
}

class Keyboard extends StatelessWidget {
  const Keyboard(this.o, {super.key, required this.top});
  final World o;
  final double top;
  @override
  Widget build(BuildContext context) {
    final sug = o.suggestions;
    Widget key(String label, double x, double y, double w, {Widget? child, VoidCallback? on, bool plain = false}) => Positioned(
        left: x,
        top: y,
        width: w,
        height: 44,
        child: Tap(name: 'Key $label', scale: .9, on: on ?? () => o.key(label), child: Container(alignment: Alignment.center, decoration: BoxDecoration(color: white, borderRadius: BorderRadius.circular(9), boxShadow: const [BoxShadow(color: Color(0x1A000020), offset: Offset(0, 1))]), child: child ?? tx(o.caps ? label.toUpperCase() : label, 22, w: w4))));
    List<Widget> row(String s, double x0, double y) => [for (final (i, ch) in s.split('').indexed) key(ch, x0 + i * 39.3, y, 33.4)];
    return Positioned(
        left: 0,
        right: 0,
        top: top,
        height: 400,
        child: Container(
            decoration: const BoxDecoration(color: Color(0xFFE9EAF0), borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
            child: Stack(children: [
              for (final (i, s) in sug.indexed) Positioned(left: 4 + i * 131.0, top: 8, width: 131, height: 40, child: Tap(name: 'Suggest $s', on: () => o.suggest(s), child: Center(child: tx(s, 16.5, w: w4, ls: -.2)))),
              for (final x in const [135.0, 266.0]) Positioned(left: x, top: 18, width: 1, height: 21, child: const ColoredBox(color: Color(0xFFCACBD3))),
              ...row('qwertyuiop', 7.5, 54),
              ...row('asdfghjkl', 27, 106),
              key('shift', 7.5, 158, 42, child: Ico(o.caps ? 'shiftOn' : 'shift', size: 22), on: () => o.key('⇧')),
              ...row('zxcvbnm', 66, 158),
              key('delete', 351, 158, 43, child: const Ico('del', size: 23), on: () => o.key('⌫')),
              key('123', 7.5, 210, 78, child: tx('123', 16, w: w4), on: () => o.key('?')),
              key('space', 91.5, 210, 217, child: const SizedBox(), on: () => o.key(' ')),
              key('return', 315, 210, 79, child: const Ico('ret', size: 22), on: () => o.key('⏎')),
              const Positioned(left: 34, top: 268, child: Ico('smile', size: 27)),
              const Positioned(right: 34, top: 268, child: Ico('mic', size: 27)),
            ])));
  }
}
