import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/widgets.dart';
import 'art.dart';
import 'ui.dart';
import 'world.dart';

/// One drag surface behind every page: pans the map, scrolls the podium.
/// Heads sit inside it, so a drag can start on somebody's face.
class DragSurface extends StatelessWidget {
  const DragSurface(this.o, {super.key, required this.child});
  final World o;
  final Widget child;
  @override
  Widget build(BuildContext context) => GestureDetector(
      behavior: HitTestBehavior.opaque,
      onPanUpdate: (d) {
        if (o.tab == 0) {
          o.panX.set((o.panX.v + d.delta.dx).clamp(-155.0, 165.0));
          o.panY.set((o.panY.v + d.delta.dy).clamp(-120.0, 145.0));
        } else if (o.tab == 1) {
          o.f.set((o.f.v - d.delta.dx / 112).clamp(-.35, 7.35));
        }
        o.poke();
      },
      onPanEnd: (d) {
        final p = d.velocity.pixelsPerSecond;
        if (o.tab == 0) {
          o.panX.go((o.panX.v + p.dx * .16).clamp(-140.0, 150.0), k: 70, c: 16, vel: p.dx);
          o.panY.go((o.panY.v + p.dy * .16).clamp(-105.0, 130.0), k: 70, c: 16, vel: p.dy);
        } else if (o.tab == 1) {
          final vel = -p.dx / 112;
          o.f.go((o.f.v + vel * .22).roundToDouble().clamp(0, 7), k: 110, c: 18, vel: vel);
        }
      },
      child: child);
}

class MapPage extends StatelessWidget {
  const MapPage(this.o, {super.key});
  final World o;
  static final Widget _art = Stack(children: [
    Positioned.fill(child: Picture(book.one['map']!)),
    Positioned(left: 170 + 230, top: 150 + 164, width: 54, height: 54, child: Picture(book.one['boathouse']!)),
    Positioned(left: 170 + 254, top: 150 + 402, width: 54, height: 54, child: Picture(book.one['bandstand']!)),
    Positioned(left: 170 + 372, top: 150 + 470, width: 48, height: 48, child: Picture(book.one['cart']!)),
  ]);
  @override
  Widget build(BuildContext context) {
    final v = clamp01(o.w[0].v), b = (1 - v) * 9;
    return Positioned.fill(
        child: Opacity(
            opacity: v,
            child: Stack(clipBehavior: Clip.none, children: [
                  Positioned(
                      left: -170 + o.panX.v,
                      top: -150 + o.panY.v,
                      width: 730,
                      height: 1160,
                      child: Transform.scale(scale: 1 + (1 - v) * .05, child: b < .3 ? _art : ImageFiltered(imageFilter: ui.ImageFilter.blur(sigmaX: b, sigmaY: b, tileMode: TileMode.decal), child: _art))),
                  const Positioned(left: 0, right: 0, top: 0, height: 130, child: IgnorePointer(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xF2F6F6F9), Color(0x00F6F6F9)]))))),
                  const Positioned(left: 0, right: 0, bottom: 0, height: 170, child: IgnorePointer(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Color(0xE6F1F1F5), Color(0x00F1F1F5)]))))),
                ])));
  }
}

class Bubble extends StatelessWidget {
  const Bubble(this.text, {super.key, this.tail = 0});
  final String text;
  final double tail;
  @override
  Widget build(BuildContext context) => Column(mainAxisSize: MainAxisSize.min, children: [
        Pill(text, w: w4, size: 15),
        Transform.translate(offset: Offset(tail, -1), child: CustomPaint(size: const Size(14, 8), painter: _Tail())),
      ]);
}

class _Tail extends CustomPainter {
  @override
  void paint(Canvas c, Size s) => c.drawPath(
      Path()
        ..moveTo(0, 0)
        ..lineTo(14, 0)
        ..lineTo(8, 7)
        ..quadraticBezierTo(7, 8, 6, 7)
        ..close(),
      Paint()..color = white);
  @override
  bool shouldRepaint(_) => false;
}

class MapControls extends StatelessWidget {
  const MapControls(this.o, {super.key});
  final World o;
  @override
  Widget build(BuildContext context) => Positioned(
      left: 16,
      right: 16,
      top: 62 - (1 - clamp01(o.w[0].v)) * 130,
      height: 54,
      child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        Tap(name: 'I’m free', on: () {
          o.free = !o.free;
          o.squash.go(1, k: 330, c: 10, vel: -4);
          o.poke();
        }, child: FreeButton(free: o.free, pins: o.youPins())),
        Round('nav', name: 'Recentre', size: 48, color: white, shadow: true, on: () {
          o.panX.go(0, k: 110, c: 17);
          o.panY.go(0, k: 110, c: 17);
          o.poke();
        }),
      ]));
}

class FreeButton extends StatefulWidget {
  const FreeButton({super.key, required this.free, required this.pins});
  final bool free;
  final List<Pin> pins;
  @override
  State<FreeButton> createState() => _FreeButtonState();
}

class _FreeButtonState extends State<FreeButton> with SingleTickerProviderStateMixin {
  late final AnimationController a = AnimationController(vsync: this, duration: const Duration(milliseconds: 2200))..repeat();
  @override
  void dispose() {
    a.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<Color?>(
      duration: const Duration(milliseconds: 260),
      tween: ColorTween(end: widget.free ? lime : const Color(0xFFDCDCE2)),
      builder: (c, col, _) => Container(
          width: 172,
          height: 51,
          decoration: BoxDecoration(color: Color.lerp(col, const Color(0xFF6E9400), widget.free ? .45 : .12), borderRadius: BorderRadius.circular(30)),
          padding: const EdgeInsets.only(bottom: 4),
          child: ClipRRect(
              borderRadius: BorderRadius.circular(30),
              child: ColoredBox(
                  color: col!,
                  child: Stack(clipBehavior: Clip.none, children: [
                    if (widget.free) AnimatedBuilder(animation: a, builder: (c, _) => Positioned(left: 148 - 130 * a.value, top: 24 - 130 * a.value, width: 260 * a.value, height: 260 * a.value, child: DecoratedBox(decoration: BoxDecoration(shape: BoxShape.circle, color: white.withValues(alpha: .28 * (1 - a.value)))))),
                    Positioned(left: 22, top: 12, child: AnimatedSwitcher(duration: const Duration(milliseconds: 220), child: KeyedSubtree(key: ValueKey(widget.free), child: tx(widget.free ? 'I’m free' : 'I’m busy', 17, w: w6, c: const Color(0xFF2B3510), ls: -.3)))),
                    Positioned(right: 0, top: 0, width: 47, height: 47, child: Sticker(book.heads['you']!, pins: widget.pins)),
                    CustomPaint(size: const Size(172, 47), painter: _Gloss()),
                  ])))));
}

class _Gloss extends CustomPainter {
  @override
  void paint(Canvas c, Size s) {
    final p = Paint()
      ..color = const Color(0xD9FFFFFF)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round;
    c.drawPath(
        Path()
          ..moveTo(6, 19)
          ..quadraticBezierTo(10, 7, 22, 6)
          ..lineTo(33, 6),
        p);
    c.drawLine(const Offset(40, 6), const Offset(41, 6), p);
  }

  @override
  bool shouldRepaint(_) => false;
}

// ───────────────────────────────────────────── leaderboard
class BoardPage extends StatelessWidget {
  const BoardPage(this.o, {super.key});
  final World o;
  @override
  Widget build(BuildContext context) {
    final v = clamp01(o.w[1].v), cam = o.camH * .45;
    return Positioned.fill(
        child: Opacity(
            opacity: v,
            child: Stack(clipBehavior: Clip.none, children: [
              const Positioned.fill(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFFFAFAFC), Color(0xFFF1F1F5)])))),
              Positioned(left: -40 - o.f.v * 22, top: 120 + cam * .35, width: 760, height: 420, child: Picture(book.one['hillsBack']!)),
              Positioned(left: -60 - o.f.v * 48, top: 110 + cam * .6, width: 980, height: 420, child: Picture(book.one['hillsFront']!)),
              for (var i = 0; i < 8; i++) _col(i),
              Positioned(left: 0, right: 0, top: 470, height: 176, child: IgnorePointer(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [page.withValues(alpha: 0), page.withValues(alpha: .72), page], stops: const [0, .55, .9]))))),
              Positioned(left: 0, right: 0, top: 645, bottom: 0, child: const IgnorePointer(child: ColoredBox(color: page))),
              Positioned(left: 23, top: 66 - (1 - v) * 24, child: tx('Leaderboard', 34, w: w8, ls: -1.5)),
              Positioned(left: 24, top: 106 - (1 - v) * 16, child: tx(o.standing, 15.5, w: w4, c: grey, ls: -.1)),
              Positioned(right: 20, top: 63, child: Round('signal', name: 'Standings', on: () => o.goTab(1))),
              Positioned(left: 18, top: 139, child: Seg(o)),
            ])));
  }

  Widget _col(int i) {
    final p = people[i], fo = o.focusOf(i), wd = 95 + 25 * fo, top = o.colTop(i), x = o.colX(i);
    if (x < -80 || x > 480) return const SizedBox();
    const r = BorderRadius.vertical(top: Radius.circular(38));
    return Positioned(
        key: ValueKey(i),
        left: x - wd / 2,
        top: top,
        width: wd,
        height: math.max(0, 660 - top),
        child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () {
              o.f.go(o.slot[i].to, k: 110, c: 18);
              o.poke();
            },
            child: DecoratedBox(
                decoration: BoxDecoration(color: Color.lerp(p.pale, p.color, fo), borderRadius: r),
                child: OverflowBox(
                    minHeight: 0,
                    maxHeight: 200,
                    alignment: Alignment.topCenter,
                    child: SizedBox(
                        height: 200,
                        child: Column(children: [
                          SizedBox(height: 34 + 2 * fo),
                          Opacity(opacity: i == youI ? .9 : lerp(.85, .55, fo), child: tx('${8 - o.rank(i, o.period)}', 38 + 11 * fo, fam: 'Nunito', w: FontWeight.w900, c: Color.lerp(p.num, i == youI ? p.num : const Color(0xFF1A1A2A), i == youI ? 0 : fo * .35)!)),
                          SizedBox(height: 1 + 1 * fo),
                          tx('${p.km[o.period] >= 100 ? p.km[o.period].round() : p.km[o.period].toStringAsFixed(1)} km', 15 + 2.3 * fo, w: w6, ls: -.2, c: Color.lerp(Color.lerp(p.num, const Color(0xFF55555F), .55), i == youI || p.id == 'tola' ? ink : white, fo)!),
                        ])))))) ;
  }
}

class Seg extends StatelessWidget {
  const Seg(this.o, {super.key});
  final World o;
  @override
  Widget build(BuildContext context) => Container(
      width: 233,
      height: 37,
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(color: const Color(0xFFE8E8EC), borderRadius: BorderRadius.circular(20)),
      child: Stack(children: [
        AnimatedAlign(duration: const Duration(milliseconds: 380), curve: Curves.easeOutBack, alignment: Alignment(o.period - 1.0, 0), child: Container(width: 77, decoration: BoxDecoration(color: white, borderRadius: BorderRadius.circular(18), boxShadow: soft))),
        Row(children: [
          for (final (i, t) in const ['Week', 'Month', 'Year'].indexed) Expanded(child: Tap(name: t, on: () => o.setPeriod(i), child: Center(child: tx(t, 15, c: o.period == i ? ink : grey, ls: -.1)))),
        ]),
      ]));
}

// ───────────────────────────────────────────── chats
class ChatsPage extends StatelessWidget {
  const ChatsPage(this.o, {super.key});
  final World o;
  @override
  Widget build(BuildContext context) {
    final v = clamp01(o.w[2].v);
    Widget slide(double lag, Widget c) => Transform.translate(offset: Offset(0, (1 - o.w[2].v) * lag), child: c);
    return Positioned.fill(
        child: Opacity(
            opacity: v,
            child: IgnorePointer(
                ignoring: o.tab != 2,
                child: Stack(children: [
                  const Positioned.fill(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFF6F6F9), Color(0xFFEFF4EC), Color(0xFFEAF1F6)])))),
                  Positioned(left: 23, top: 68, child: tx('Chats', 34, w: w8, ls: -1.5)),
                  Positioned(right: 18, top: 63, child: Round('plus', name: 'New chat', color: lime, on: () => o.openChat(callumI))),
                  for (final (n, i) in const [7, 4, 1, 3].indexed)
                    Positioned(
                        left: 88 + n * 75.8,
                        top: 126,
                        width: 72,
                        child: slide(40 + n * 26.0, Tap(name: 'Story ${people[i].name}', on: () => o.openChat(i, from: Pose(124 + n * 75.8, 160, 56)), child: Column(children: [Story(i), const SizedBox(height: 5), tx(people[i].name, 13.5, ls: -.2)])))),
                  Positioned(left: 21, top: 131, child: Container(width: 58, height: 58, decoration: const BoxDecoration(color: Color(0xFFE6E6EA), shape: BoxShape.circle))),
                  Positioned(left: 14, top: 201, width: 72, child: Center(child: tx('You', 13.5, ls: -.2))),
                  for (final (n, i) in const [3, 7, 6, 4].indexed) _card(n, i, slide),
                  Positioned(left: 23, top: 537, child: slide(120, tx('Free near you', 21, w: w7, ls: -.7))),
                  for (final (n, i) in const [0, 5, 1].indexed)
                    Positioned(left: 10, right: 10, top: people[i].row - 34, height: 68, child: slide(150 + n * 40, Tap(name: people[i].name, on: () => o.openChat(i), child: Stack(children: [
                      Positioned(left: 82, top: 13, child: tx(people[i].name, 17, w: w6, ls: -.3)),
                      Positioned(right: 18, top: 15, child: tx(people[i].time, 14.5, w: w4, c: grey)),
                      Positioned(left: 82, top: 36, child: tx(people[i].last, 15.5, w: w4, c: grey, ls: -.1)),
                    ])))),
                ]))));
  }

  Widget _card(int n, int i, Widget Function(double, Widget) slide) {
    final hot = i == 7 && o.unread > 0;
    return Positioned(left: 9, right: 9, top: people[i].row - 34, height: 68, child: slide(70 + n * 34, Tap(name: people[i].name, on: () => o.openChat(i), child: Container(
        decoration: BoxDecoration(color: white, borderRadius: BorderRadius.circular(34)),
        child: Stack(children: [
          Positioned(left: 80, top: 12, child: tx(people[i].name, 17, w: w6, ls: -.3)),
          Positioned(right: 18, top: 14, child: tx(people[i].time, 14.5, w: w4, c: hot ? ink : grey)),
          Positioned(left: 80, top: 35, width: 250, child: Text(o.lastLine(i), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontFamily: 'Inter', fontSize: 15.5, color: hot ? ink : grey, fontWeight: hot ? FontWeight.w500 : w4, letterSpacing: -.1))),
          if (hot) const Positioned(right: 16, top: 35, child: Dot('1', size: 21)),
        ])))));
  }
}

class Dot extends StatelessWidget {
  const Dot(this.n, {super.key, this.size = 18});
  final String n;
  final double size;
  @override
  Widget build(BuildContext context) => Container(width: size, height: size, alignment: Alignment.center, decoration: const BoxDecoration(color: Color(0xFFFF5A2A), shape: BoxShape.circle), child: tx(n, size * .62, w: w6, c: white));
}

class Story extends StatelessWidget {
  const Story(this.i, {super.key});
  final int i;
  @override
  Widget build(BuildContext context) => Container(
      width: 69,
      height: 69,
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: const Color(0xFF36A9F5), width: 2.6)),
      child: ClipOval(child: ColoredBox(color: const Color(0xFFD5E3CC), child: Stack(children: [
        Positioned(left: 0, right: 0, top: 0, height: 24, child: ColoredBox(color: const Color(0xFFDCEAF2), child: Align(alignment: Alignment.bottomCenter, child: SizedBox(width: 30, height: 30, child: OverflowBox(maxHeight: 30, child: Picture(book.one[const ['boathouse', 'bandstand', 'cart'][i % 3]]!)))))),
        Positioned(left: 4, top: 7, width: 53, height: 53, child: Sticker(book.heads[people[i].id]!, mood: i == callumI ? 'happy' : 'n')),
      ]))));
}

// ───────────────────────────────────────────── shop
class ShopPage extends StatelessWidget {
  const ShopPage(this.o, {super.key});
  final World o;
  @override
  Widget build(BuildContext context) {
    final v = clamp01(o.w[3].v), top = 150.0;
    Widget part(String k, int i, Offset from, [double sy = 0]) {
      final t = o.stall[i].v;
      return Positioned(
          left: from.dx * (1 - t),
          top: top + from.dy * (1 - t),
          width: 402,
          height: 330,
          child: Opacity(opacity: clamp01(t * 3), child: Transform(alignment: Alignment(0, sy), transform: Matrix4.diagonal3Values(1, sy == 0 ? 1 : math.max(.01, t), 1), child: Picture(book.stall[k]!))));
    }

    return Positioned.fill(
        child: Opacity(
            opacity: v,
            child: IgnorePointer(
                ignoring: o.tab != 3,
                child: Stack(clipBehavior: Clip.hardEdge, children: [
                  const Positioned.fill(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFFF1F1F5), Color(0xFFECECF1)])))),
                  Positioned(left: 23, top: 66, child: tx('Shop', 34, w: w8, ls: -1.5)),
                  Positioned(left: 24, top: 106, child: Row(children: [tx(math.max(0, o.budget).toStringAsFixed(1), 15.5, w: w6), tx(' km to spend', 15.5, w: w4, c: grey)])),
                  Positioned(right: 20, top: 63, child: Round('ticket', name: 'Take everything off', on: () {
                    for (final it in o.items.where((i) => i.state == 2).toList()) {
                      o.tapItem(it);
                    }
                  })),
                  part('hills', 0, const Offset(0, 90)),
                  part('grass', 1, const Offset(0, 200)),
                  part('curtain', 4, Offset.zero, .52),
                  part('posts', 3, const Offset(0, 120)),
                  part('lights', 6, const Offset(0, -20)),
                  part('counter', 2, const Offset(0, 170)),
                  part('awning', 5, const Offset(0, -210)),
                  Positioned(left: 0, right: 0, top: 744 + o.bot, child: Opacity(opacity: v, child: Center(child: tx(o.items.any((i) => i.state == 2) ? 'Looking sharp. Tap the stall to swap.' : 'Tap or drag something onto your face', 15, w: w4, c: grey, ls: -.1)))),
                ]))));
  }
}

List<Widget> shopItems(World o) => [
      for (final it in o.items)
        Positioned(
            key: ValueKey('tag${it.id}'),
            left: it.tagX - 34,
            top: 419,
            width: 68,
            height: 30,
            child: Opacity(
                opacity: clamp01(o.w[3].v),
                child: Transform.translate(
                    offset: Offset(it.shake.v * 14, 0),
                    child: Transform.scale(
                        scale: math.max(.01, it.show.v),
                        child: Tap(
                            name: '${it.id} price',
                            on: () => o.tapItem(it),
                            child: Center(
                                child: Transform.rotate(
                                    angle: (it.tagX % 3 - 1) * .035,
                                    child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                                        decoration: BoxDecoration(color: it.shake.v.abs() > .02 ? const Color(0xFFFFD9CF) : it.state == 2 ? lime : white, borderRadius: BorderRadius.circular(9), boxShadow: soft),
                                        child: tx(it.state == 2 ? 'Worn' : '${book.items[it.id]!.price} km', 15, w: w6, ls: -.4))))))))),
      for (final it in o.items)
        if (it.state != 2)
          posed(
              Pose(it.x.v + it.shake.v * 14, it.y.v - (1 - it.show.v) * 60, it.sz.v * math.max(0, it.show.v), op: clamp01(o.w[3].v), rz: it.x.vel * .0004),
              GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => o.tapItem(it),
                  onPanUpdate: (d) => o.dragItem(it, d.delta),
                  onPanEnd: (_) => o.dropItem(it),
                  child: Semantics(button: true, label: it.id, child: Sticker(book.items[it.id]!))),
              key: ValueKey(it.id)),
    ];

// ───────────────────────────────────────────── tab bar
class TabBarX extends StatelessWidget {
  const TabBarX(this.o, {super.key});
  final World o;
  static const tabs = [('pin', 'Map'), ('bars', 'Leaderboard'), ('chat', 'Chats'), ('shop', 'Shop')];
  @override
  Widget build(BuildContext context) {
    final down = math.max(o.s.v, o.cs.v);
    final fresh = o.unread + ((o.threads[callumI]?.length ?? 0) > 5 && o.tab != 2 ? 1 : 0);
    // the pill slides between tabs with the page weights
    var x = 0.0, sum = 0.0;
    for (var i = 0; i < 4; i++) {
      x += i * o.w[i].v;
      sum += o.w[i].v;
    }
    x = x / (sum == 0 ? 1 : sum);
    return Positioned(
        left: 20,
        right: 20,
        top: 784 + o.bot + down * 120,
        height: 63,
        child: Container(
            decoration: BoxDecoration(color: const Color(0xF7FFFFFF), borderRadius: BorderRadius.circular(32), boxShadow: soft),
            child: Stack(children: [
              Positioned(left: 5 + x * 88, top: 5, width: 88, height: 53, child: DecoratedBox(decoration: BoxDecoration(color: const Color(0xFFECECEF), borderRadius: BorderRadius.circular(27)))),
              Positioned.fill(
                  left: 5,
                  right: 5,
                  child: Row(children: [
                    for (final (i, t) in tabs.indexed)
                      SizedBox(
                          width: 88,
                          child: Tap(
                              name: t.$2,
                              on: () => o.goTab(i),
                              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                                SizedBox(
                                    width: 44,
                                    height: 24,
                                    child: Stack(clipBehavior: Clip.none, children: [
                                      Center(child: Ico(t.$1, size: 23, color: Color.lerp(const Color(0xFF8F8F98), ink, clamp01(o.w[i].v))!)),
                                      if (i == 2 && fresh > 0) Positioned(right: 1, top: -5, child: Dot('$fresh')),
                                    ])),
                                const SizedBox(height: 3),
                                tx(t.$2, 12, w: FontWeight.w500, c: Color.lerp(grey, ink, clamp01(o.w[i].v))!, ls: -.1),
                              ]))),
                  ])),
            ])));
  }
}
