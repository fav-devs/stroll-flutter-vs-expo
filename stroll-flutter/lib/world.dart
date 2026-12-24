// All state and motion. Everything on screen is a function of a handful of
// springs, so any transition can be interrupted at any point.
import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/widgets.dart';
import 'art.dart';

class Sp {
  Sp(this.v) : to = v;
  double v, to, vel = 0, k = 170, c = 22, wait = 0;
  void go(double t, {double k = 170, double c = 22, double wait = 0, double? vel}) {
    to = t;
    this.k = k;
    this.c = c;
    this.wait = wait;
    if (vel != null) this.vel = vel;
  }

  void set(double t) {
    v = to = t;
    vel = 0;
  }

  bool step(double dt) {
    if (wait > 0) {
      wait -= dt;
      return true;
    }
    if (v == to && vel == 0) return false;
    for (var i = 0; i < 4; i++) {
      vel += (k * (to - v) - c * vel) * dt / 4;
      v += vel * dt / 4;
    }
    if ((v - to).abs() < .0008 && vel.abs() < .008) {
      v = to;
      vel = 0;
    }
    return true;
  }
}

class Pose {
  const Pose(this.x, this.y, this.size, {this.rz = 0, this.ry = 0, this.op = 1, this.z = 0});
  final double x, y, size, rz, ry, op, z;
  static Pose mix(Pose a, Pose b, double t) =>
      Pose(_l(a.x, b.x, t), _l(a.y, b.y, t), _l(a.size, b.size, t), rz: _l(a.rz, b.rz, t), ry: _l(a.ry, b.ry, t), op: _l(a.op, b.op, t.clamp(0, 1)), z: _l(a.z, b.z, t));
}

double _l(double a, double b, double t) => a + (b - a) * t;
double lerp(double a, double b, double t) => a + (b - a) * t;
double clamp01(double v) => v.clamp(0.0, 1.0);

class Person {
  const Person(this.id, this.name, this.km, this.color, this.pale, this.num, this.map, this.eta, this.row, this.last, this.time);
  final String id, name;
  final List<double> km;
  final Color color, pale, num;
  final Offset map;
  final String eta, last, time;
  final double row; // y in the chats list
}

const people = [
  Person('mina', 'Mina', [4.2, 31.0, 214], Color(0xFFFF9C92), Color(0xFFF9C9C6), Color(0xFFE77B73), Offset(305, 598), '5 min', 614, 'Half an hour away from my screen.', '5 min'),
  Person('priya', 'Priya', [9.8, 52.4, 402], Color(0xFFFF4D94), Color(0xFFFBC1DA), Color(0xFFF56BA5), Offset(212, 233), '7 min', 754, 'New round here. Show me about?', '7 min'),
  Person('you', 'You', [11.6, 38.2, 455], Color(0xFFC2EF45), Color(0xFFDFF5A6), Color(0xFF7FA511), Offset(178, 500), '', 0, '', ''),
  Person('callum', 'Callum', [12.0, 40.9, 388], Color(0xFFFF8A57), Color(0xFFFBC9AE), Color(0xFFF58145), Offset(87, 493), '2 min', 270, 'Come and find me.', 'Now'),
  Person('marcus', 'Marcus', [13.1, 60.3, 512], Color(0xFF5BBB93), Color(0xFFB5DCC9), Color(0xFF47A07B), Offset(110, 333), '6 min', 493, 'Behaving itself. Don’t tell it I said …', '8:40'),
  Person('tola', 'Tola', [16.2, 57.7, 640], Color(0xFFF9B34C), Color(0xFFFBD595), Color(0xFFD98F22), Offset(269, 365), '6 min', 684, 'Two laps of the lake, then coffee.', '6 min'),
  Person('leo', 'Leo', [18.9, 88.0, 731], Color(0xFF35BDED), Color(0xFF9ADDF6), Color(0xFF1597C9), Offset(55, 610), '6 min', 419, 'You: Show-off', '9:12'),
  Person('joan', 'Joan', [21.4, 79.5, 903], Color(0xFFB9A5FA), Color(0xFFD9CDFC), Color(0xFF8C70E8), Offset(176, 696), '', 345, 'Same again today?', '9:36'),
];
const youI = 2, callumI = 3;

class BadgeInfo {
  const BadgeInfo(this.id, this.title, this.sub, {this.date, this.p = 0, this.note = ''});
  final String id, title, sub, note;
  final String? date;
  final double p;
}

const badgeInfo = [
  BadgeInfo('snail', 'No rush', 'A whole hour, nice and slow.', date: 'Wed 16 Dec'),
  BadgeInfo('frog', 'Wet socks', 'It rained. You went anyway.', date: 'Tue 15 Dec with Joan'),
  BadgeInfo('robin', 'Early bird', 'Out of the door before eight.', date: 'Mon 14 Dec'),
  BadgeInfo('cater', 'First steps', 'Your very first walk with somebody.', date: 'Sat 12 Dec with Callum'),
  BadgeInfo('dog', 'Good company', 'Walk with three different people in a week.', p: .67, note: '2 of 3 people'),
  BadgeInfo('rabbit', 'One hundred', 'Walk a hundred kilometres.', p: .42, note: '42 of 100 km'),
  BadgeInfo('swans', 'Same again', 'Walk with the same person twice.', p: .5, note: '1 of 2 walks'),
  BadgeInfo('goose', 'Long way round', 'Go all the way round the lake in one walk.', p: .2, note: '1.1 of 5.4 km'),
  BadgeInfo('fox', 'After dark', 'Set off after the streetlights come on.', p: .03, note: 'Not yet'),
];

enum Kind { note, text, badge, head, typing, photos }

class Msg {
  Msg(this.kind, {this.text = '', this.me = false, this.badge});
  final Kind kind;
  final String text;
  final bool me;
  final String? badge;
  final Sp y = Sp(0), pop = Sp(0); // y = distance of the bottom edge above the composer
  double get h => switch (kind) { Kind.note => 40, Kind.text => 41, Kind.typing => 41, Kind.badge => 158, Kind.head => 130, Kind.photos => 214 };
}

class Item {
  Item(this.id, this.home, this.homeSize, this.at, this.wearSize, this.tagX);
  final String id;
  final Offset home, at; // at = where it sits on the "you" sticker
  final double homeSize, wearSize, tagX;
  final Sp x = Sp(0), y = Sp(0), sz = Sp(0), show = Sp(0), shake = Sp(0);
  int state = 0; // 0 on the stall, 1 held or flying, 2 worn
}

class World extends ChangeNotifier {
  World() {
    for (var i = 0; i < 8; i++) {
      slot[i].set(i.toDouble());
    }
    for (final it in items) {
      it.x.set(it.home.dx);
      it.y.set(it.home.dy);
      it.sz.set(it.homeSize);
    }
    enterMap();
  }
  double H = 874;
  double get bot => H - 874;

  int tab = 0, period = 0, mode = 0, badge = 2, unread = 1;
  bool free = true, sheet = false, chat = false, picking = false;
  final List<Sp> w = [Sp(1), Sp(0), Sp(0), Sp(0)];
  final List<Sp> hp = List.generate(8, (_) => Sp(1)), slot = List.generate(8, (_) => Sp(0)), rise = List.generate(8, (_) => Sp(0)), born = List.generate(8, (_) => Sp(0));
  List<Pose>? hFrom;
  final f = Sp(2), panX = Sp(0), panY = Sp(0);
  final kmMix = Sp(1);
  int kmPrev = 0;

  // ── badge sheet
  final s = Sp(0), bf = Sp(2), strip = Sp(0), det = Sp(1), pick = Sp(0), spin = Sp(0);
  final List<Sp> mp = List.generate(9, (_) => Sp(1)), touch = [Sp(0), Sp(0)];
  final back = Sp(1); // strip slot re-popping after a flight
  Offset touchAt = const Offset(201, 400);
  List<Pose>? bFrom;
  double sVel = 0;

  // ── wearing
  String? worn;
  int flying = -1;
  double flight = 0, burst = 9, daisyPop = 9;
  Pose flightFrom = const Pose(201, 325, 205);
  final squash = Sp(1), pinS = Sp(1);

  // ── chat
  int who = callumI;
  String mood = 'n', draft = '';
  bool caps = true;
  final cs = Sp(0), kb = Sp(0), headIn = Sp(1), badgeIn = Sp(1);
  Pose headFrom = const Pose(201, 800, 40), badgeFrom = const Pose(201, 325, 205);
  final Map<int, List<Msg>> threads = {};
  List<Msg> get msgs => threads.putIfAbsent(who, () => []);
  final photoSwap = Sp(0);
  int photoTop = 0;
  int _script = 0;

  // ── shop
  final List<Sp> stall = List.generate(7, (_) => Sp(0));
  final items = [
    Item('bow', const Offset(60, 372), 82, const Offset(236, 440), 190, 60),
    Item('shades', const Offset(131, 370), 86, const Offset(236, 306), 268, 131),
    Item('phones', const Offset(199, 306), 126, const Offset(238, 210), 420, 199),
    Item('hearts', const Offset(268, 366), 86, const Offset(236, 306), 276, 268),
    Item('stars', const Offset(342, 380), 82, const Offset(236, 306), 276, 338),
  ];
  double get budget => 11.6 - items.where((i) => i.state == 2).fold(0.0, (a, i) => a + book.items[i.id]!.price!);

  late final List<Sp> _all = [...w, ...hp, ...slot, ...rise, ...born, f, panX, panY, kmMix, s, bf, strip, det, pick, spin, ...mp, ...touch, back, squash, pinS, cs, kb, headIn, badgeIn, photoSwap, ...stall, for (final i in items) ...[i.x, i.y, i.sz, i.show, i.shake]];

  bool tick(double dt) {
    dt = math.min(dt, 1 / 30);
    var on = false;
    for (final sp in _all) {
      on = sp.step(dt) || on;
    }
    if (chat || cs.v > 0) {
      for (final m in msgs) {
        on = m.y.step(dt) || on;
        on = m.pop.step(dt) || on;
      }
    }
    sVel = sVel * .8 + s.vel * .2;
    if (flying >= 0) {
      on = true;
      final was = flight;
      flight += dt / 1.0;
      if (was < .5 && flight >= .5) squash.go(.74, k: 260, c: 20);
      if (flight >= 1) _land();
    }
    if (burst < 1) {
      burst += dt / .6;
      on = true;
    }
    if (daisyPop < 1) {
      daisyPop += dt / .8;
      on = true;
    }
    return on;
  }

  void poke() => notifyListeners();
  void _later(int ms, VoidCallback fn) => Timer(Duration(milliseconds: ms), () {
        fn();
        poke();
      });

  // ───────────────────────── poses
  double height(int i) {
    double h(int p) {
      final kms = [for (final q in people) q.km[p]];
      final lo = kms.reduce(math.min), hi = kms.reduce(math.max);
      return (people[i].km[p] - lo) / (hi - lo) * 211 + 26 * rank(i, p);
    }

    return _l(h(kmPrev), h(period), kmMix.v);
  }

  /// 0 = last … 7 = first
  int rank(int i, int p) => people.where((q) => q.km[p] < people[i].km[p]).length;
  int at(int slotIx) => List.generate(8, (i) => i).firstWhere((i) => rank(i, period) == slotIx);
  double get camH {
    final a = f.v.clamp(0.0, 7.0), lo = a.floor(), hi = math.min(7, lo + 1);
    return _l(height(at(lo)), height(at(hi)), a - lo);
  }

  double focusOf(int i) => math.max(0, 1 - (slot[i].v - f.v).abs());
  double colX(int i) {
    final d = slot[i].v - f.v, a = d.abs();
    return 201 + d.sign * (a <= 1 ? 120 * a : 120 + 107.5 * (a - 1));
  }

  double colTop(int i) => 455 + .45 * camH - height(i) + (1 - rise[i].v) * 330;

  Pose tabPose(int t, int i) {
    final p = people[i];
    switch (t) {
      case 0:
        return Pose(p.map.dx + panX.v, p.map.dy + panY.v, 78 * born[i].v, op: clamp01(born[i].v * 3));
      case 1:
        final z = lerp(88, 118, focusOf(i));
        return Pose(colX(i), colTop(i) - z * .44 - 2, z);
      case 2:
        return i == youI ? const Pose(50, 160, 52) : Pose(52, p.row, 62);
      default:
        return i == youI ? Pose(201, 588 + bot * .5, 306) : Pose(p.map.dx, p.map.dy + 60, 0, op: 0);
    }
  }

  Pose headPose(int i) => hFrom == null ? tabPose(tab, i) : Pose.mix(hFrom![i], tabPose(tab, i), hp[i].v);
  double get sheetTop => _l(637 + bot, 108, s.v);

  Pose youPose() {
    final base = headPose(youI), t = s.v;
    return Pose.mix(base, Pose(62, sheetTop + 35, 97), Curves.easeInOutSine.transform(clamp01(t * 1.15 - .1)));
  }

  Offset pinWorld([Offset at = const Offset(306, 146)]) {
    final y = headPose(youI);
    return Offset(y.x + (at.dx - 240) / 537.6 * y.size, y.y + (at.dy - 240) / 537.6 * y.size);
  }

  // ── badges
  double wrap(double d) => d - 9 * (d / 9).roundToDouble();
  Pose stripPose(int i) => Pose(49 + 75.6 * i - strip.v, _l(724 + bot, 330, s.v), 66 * (i == flying || (i == _backI) ? back.v : 1));
  int _backI = -1;

  Pose sheetPose(int m, int i) {
    final d = wrap(i - bf.v), a = d.abs(), base = sheetTop - 108;
    switch (m) {
      case 0:
        final th = d * 40 * math.pi / 180, z01 = (math.cos(th) + 1) / 2;
        return Pose(201 + 190 * math.sin(th), base + 336 - (1 - z01) * 46, 214 * (.4 + .6 * math.pow(z01, 2.8).toDouble()),
            ry: th * .92, op: z01 > .5 ? 1 : lerp(.16, 1, clamp01(z01 / .5 * 1.4 - .4)), z: z01);
      case 1:
        const pts = [Offset(201, 378), Offset(78, 281), Offset(323, 283), Offset(201, 570), Offset(78, 477), Offset(325, 477), Offset(201, 770), Offset(78, 672), Offset(323, 672)];
        final p = pts[i], q = p - touchAt, dist = q.distance;
        final bump = touch[0].v * (dist < 1 ? .34 : .42 * math.exp(-dist * dist / 15000) - .3 * (1 - math.exp(-dist * dist / 50000)));
        return Pose(p.dx + q.dx * touch[0].v * .05, base + _l(108, p.dy, H / 874) + q.dy * touch[0].v * .05, 142 * (1 + bump), z: 1 + bump);
      default:
        final x = d.sign * (a <= 1 ? 139 * a : a <= 2 ? 139 + 57 * (a - 1) : 196 + 60 * (a - 2));
        final y = a <= 1 ? 326 + 98 * a * a : a <= 2 ? 424 + 118 * (a - 1) : 542 + 60 * (a - 2);
        final double z = a <= 1 ? _l(214, 118, a) : a <= 2 ? _l(118, 90, a - 1) : 90 - 30 * math.min(1.0, a - 2);
        return Pose(201 + x, base + y, z, rz: d * .05 + bf.vel * -.03, op: a <= 1 ? 1 : a <= 2 ? _l(1, .32, a - 1) : _l(.32, 0, math.min(1, a - 2)), z: 5 - a);
    }
  }

  Pose badgePose(int i) {
    final sh = bFrom == null ? sheetPose(mode, i) : Pose.mix(bFrom![i], sheetPose(mode, i), mp[i].v);
    final st = stripPose(i);
    var t = s.v;
    // badges peel off the strip slightly out of step
    t = clamp01(t) == t ? clamp01(t * 1.25 - .06 * math.min(4, wrap(i - bf.v).abs())) : t;
    final p = Pose.mix(st, sh, t);
    // strip fades out at the card's edges
    final edge = _l(clamp01((st.x - 12) / 34) * clamp01((390 - st.x) / 34), 1, clamp01(t * 3));
    final sp = i == badge ? spin.v : 0.0;
    return Pose(p.x, p.y, p.size, rz: p.rz, ry: p.ry + sp, op: p.op * edge * (i == flying ? (flight < 1 ? 0 : 1) : 1), z: p.z);
  }

  Pose flightPose() {
    final u = clamp01(flight), t = pinWorld(), a = flightFrom;
    double bez(double p0, double p1, double p2, double p3, double u) {
      final v = 1 - u;
      return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3;
    }

    final e = Curves.easeInOutSine.transform(u) * .5 + u * .5;
    return Pose(bez(a.x, 225, 455, t.dx, e), bez(a.y, 130, 110, t.dy, e), _l(a.size, 33, clamp01((u - .3) / .55)), ry: 4 * math.pi * math.pow(u, .92).toDouble(), rz: math.sin(u * 9) * .22);
  }

  // ───────────────────────── actions
  void enterMap() {
    for (var i = 0; i < 8; i++) {
      born[i].set(i == youI ? 1 : 0);
    }
    const order = [3, 0, 7, 5, 4, 1, 6];
    for (var n = 0; n < order.length; n++) {
      born[order[n]].go(1, k: 210, c: 15, wait: .5 + n * .085);
    }
  }

  void goTab(int t) {
    if (t == tab) {
      if (t == 1) f.go(rank(youI, period).toDouble(), k: 120, c: 20);
      return poke();
    }
    hFrom = [for (var i = 0; i < 8; i++) headPose(i)];
    final from = tab;
    tab = t;
    for (var i = 0; i < 4; i++) {
      w[i].go(i == t ? 1 : 0, k: 150, c: 24);
    }
    for (var i = 0; i < 8; i++) {
      hp[i].set(0);
      final lag = t == 1 ? (slot[i].v - f.v).abs() * .035 : (i * .02);
      hp[i].go(1, k: i == youI ? 150 : 125, c: 17, wait: i == youI ? 0 : lag);
      born[i].set(1);
    }
    if (t == 1) {
      if (from != 1) {
        for (var i = 0; i < 8; i++) {
          rise[i].set(0);
          rise[i].go(1, k: 130, c: 17, wait: .05 + (slot[i].v - f.v).abs() * .05);
        }
      }
    }
    if (t == 3) {
      // hills, grass, counter, posts, curtain, awning, lights
      const at = [.0, .0, .0, .16, .2, .3, .52];
      for (var i = 0; i < 7; i++) {
        stall[i].set(0);
        stall[i].go(1, k: 190, c: i == 2 ? 20 : 17, wait: at[i]);
      }
      const order = [2, 1, 3, 0, 4];
      for (var n = 0; n < 5; n++) {
        final it = items[order[n]];
        it.show.set(0);
        it.show.go(1, k: 240, c: 14, wait: .5 + n * .09);
      }
    }
    poke();
  }

  void setPeriod(int p) {
    if (p == period) return;
    kmPrev = period;
    period = p;
    kmMix.set(0);
    kmMix.go(1, k: 110, c: 17);
    for (var i = 0; i < 8; i++) {
      slot[i].go(rank(i, p).toDouble(), k: 110, c: 16, wait: rank(i, p) * .02);
    }
    f.go(rank(youI, p).toDouble(), k: 100, c: 18);
    poke();
  }

  String get standing {
    final r = 8 - rank(youI, period);
    const suf = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
    if (r == 1) return 'You’re 1st · nobody left to catch';
    final next = people[at(8 - r + 1)];
    return 'You’re ${suf[r]} · ${(next.km[period] - people[youI].km[period]).toStringAsFixed(1)} km behind ${next.name}';
  }

  void openSheet([int? i, double vel = 0]) {
    if (i != null) {
      badge = i;
      bf.set(i.toDouble());
    } else if (!sheet) {
      bf.set(badge.toDouble());
    }
    sheet = true;
    s.go(1, k: 150, c: 19, vel: vel);
    det.set(mode == 1 ? 0 : 1);
    poke();
  }

  void closeSheet([double vel = 0]) {
    sheet = false;
    picking = false;
    pick.go(0);
    s.go(0, k: 150, c: 20, vel: vel);
    strip.go((49 + 75.6 * badge - 201).clamp(0.0, 9 * 75.6 - 362 + 12), k: 150, c: 24);
    poke();
  }

  void cycleMode() {
    bFrom = [for (var i = 0; i < 9; i++) sheetNow(i)];
    mode = (mode + 1) % 3;
    for (var i = 0; i < 9; i++) {
      mp[i].set(0);
      mp[i].go(1, k: 170, c: 17, wait: wrap(i - bf.v).abs() * .035);
    }
    det.go(mode == 1 ? 0 : 1, k: 170, c: 24, wait: mode == 1 ? 0 : .12);
    poke();
  }

  Pose sheetNow(int i) => bFrom == null ? sheetPose(mode, i) : Pose.mix(bFrom![i], sheetPose(mode, i), mp[i].v);

  void focusBadge(int i) {
    final d = wrap(i - bf.v);
    badge = i;
    bf.go(bf.v + d, k: 130, c: 18);
    poke();
  }

  void snapBadge(double vel) {
    final t = (bf.v + vel * .22).roundToDouble();
    badge = (t % 9).round() % 9;
    bf.go(t, k: 130, c: 18, vel: vel);
    poke();
  }

  void twirl() {
    spin.set(0);
    spin.v = -2 * math.pi;
    spin.go(0, k: 60, c: 12);
    poke();
  }

  void wear() {
    final id = badgeInfo[badge].id;
    if (worn == id) {
      pinS.go(0, k: 260, c: 22);
      _later(260, () {
        worn = null;
        pinS.set(0);
        pinS.go(1, k: 260, c: 14);
      });
      return poke();
    }
    flightFrom = sheetNow(badge);
    f.go(rank(youI, period).toDouble());
    flying = badge;
    flight = 0;
    back.set(0);
    closeSheet();
  }

  void _land() {
    _backI = flying;
    worn = badgeInfo[flying].id;
    flying = -1;
    flight = 0;
    pinS.set(1);
    burst = 0;
    daisyPop = 0;
    squash.go(1, k: 330, c: 11, vel: 9);
    back.go(1, k: 260, c: 14, wait: .12);
  }

  void primary() {
    final b = badgeInfo[badge];
    if (b.date != null) return wear();
    closeSheet();
    _later(180, () => goTab(0));
  }

  void secondary() {
    if (badgeInfo[badge].date == null) return twirl();
    picking = !picking;
    pick.go(picking ? 1 : 0, k: 190, c: 18);
    poke();
  }

  // ── chat
  void openChat(int i, {Pose? from, bool sendBadge = false}) {
    if (i == youI) return;
    final wasSheet = sheet;
    headFrom = from ?? headPose(i);
    headIn.set(0);
    headIn.go(1, k: 140, c: 18);
    who = i;
    chat = true;
    mood = sendBadge ? 'oh' : 'n';
    if (i == 7) unread = 0;
    kb.set(0);
    draft = '';
    caps = true;
    cs.go(1, k: 150, c: 20);
    if (msgs.isEmpty) {
      if (i == callumI) {
        _add(Msg(Kind.note, text: 'You walked together on Saturday'), now: true);
        _add(Msg(Kind.text, text: 'Morning! I’m out already.'), now: true);
        _add(Msg(Kind.text, text: 'Come and find me.'), now: true);
      } else {
        _add(Msg(Kind.note, text: 'Free near you'), now: true);
        _add(Msg(Kind.text, text: people[i].last.replaceFirst('You: ', '').replaceFirst(' I said …', ' I said so.')), now: true);
      }
    }
    if (sendBadge) {
      badgeFrom = sheetNow(badge);
      badgeIn.set(0);
      badgeIn.go(1, k: 95, c: 14);
      _add(Msg(Kind.badge, text: badgeInfo[badge].title, me: true, badge: badgeInfo[badge].id), now: true);
      final tk = ++_script;
      _later(700, () {
        if (tk == _script) mood = 'happy';
      });
      _later(1700, () => _run(tk, i == callumI
          ? [Msg(Kind.head), Msg(Kind.text, text: 'Get in! That deserves a snack.')]
          : [Msg(Kind.text, text: 'Look at that. Very smart.')]));
    }
    if (wasSheet) {
      sheet = false;
      picking = false;
      pick.go(0);
      s.go(0, k: 120, c: 20);
    }
    poke();
  }

  void closeChat([double vel = 0]) {
    chat = false;
    mood = 'n';
    cs.go(0, k: 150, c: 22, vel: vel);
    kb.go(0, k: 170, c: 24);
    poke();
  }

  void openKeys() {
    kb.go(1, k: 170, c: 22);
    poke();
  }

  void _add(Msg m, {bool now = false}) {
    msgs.add(m);
    m.y.set(-10);
    if (now) {
      m.pop.set(1);
    } else {
      m.pop.go(1, k: 260, c: 17);
    }
    _flow(now);
  }

  void _flow([bool now = false]) {
    var y = 0.0;
    Msg? below;
    var n = 0;
    for (final m in msgs.reversed) {
      if (below != null) y += below.me == m.me ? 6 : 14;
      if (now) {
        m.y.set(y);
      } else {
        m.y.go(y, k: 230 - math.min(6, n) * 18, c: 21, wait: n * .012);
      }
      y += m.h;
      below = m;
      n++;
    }
  }

  void _drop(Msg m) {
    msgs.remove(m);
    _flow();
  }

  /// Plays a scripted reply, with typing dots before each line.
  void _run(int tk, List<Msg> list) {
    if (list.isEmpty || tk != _script) return;
    final dots = Msg(Kind.typing);
    _add(dots);
    _later(1150, () {
      if (!msgs.contains(dots)) return;
      msgs.remove(dots);
      if (tk != _script) return _flow();
      final m = list.first;
      if (m.kind == Kind.head) mood = 'happy';
      if (m.kind == Kind.photos) _later(900, () => mood = 'n');
      _add(m);
      _later(650, () => _run(tk, list.sublist(1)));
    });
  }

  void send() {
    final t = draft.trim();
    if (t.isEmpty) return;
    for (final m in msgs.where((m) => m.kind == Kind.typing).toList()) {
      _drop(m);
    }
    _add(Msg(Kind.text, text: t, me: true));
    draft = '';
    caps = true;
    final tk = ++_script, l = t.toLowerCase();
    final food = l.contains('food') || l.contains('snack') || l.contains('bring');
    _later(
        800,
        () => _run(
            tk,
            food && who == callumI
                ? [Msg(Kind.text, text: 'Of course I did.'), Msg(Kind.photos), Msg(Kind.text, text: 'Still warm. Better be quick.')]
                : [Msg(Kind.text, text: l.contains('where') ? 'By the bandstand. Look for the hat.' : l.contains('?') ? 'Always. Usual spot?' : const ['Ha! See you out there.', 'On my way round.', 'Go on then.'][tk % 3])]));
    poke();
  }

  void key(String k) {
    if (kb.to != 1) openKeys();
    if (k == '⌫') {
      if (draft.isNotEmpty) draft = draft.substring(0, draft.length - 1);
      caps = draft.isEmpty;
    } else if (k == '⇧') {
      caps = !caps;
    } else if (k == '⏎') {
      return send();
    } else if (draft.length < 34) {
      draft += caps ? k.toUpperCase() : k;
      caps = false;
    }
    poke();
  }

  List<String> get suggestions {
    if (draft.isEmpty) return msgs.where((m) => m.me && m.kind == Kind.text).isEmpty ? const ['Morning', 'Where', 'I’m'] : const ['Fancy', 'Morning', 'I’m'];
    final word = draft.split(' ').last;
    if (word.isEmpty) return const ['the', 'food?', 'you'];
    const dict = ['Bring', 'the', 'food?', 'for', 'you', 'where', 'morning', 'walk', 'lake', 'coming', 'snack', 'there', 'now', 'fancy', 'quick', 'warm'];
    final hit = dict.where((d) => d.toLowerCase().startsWith(word.toLowerCase()) && d.toLowerCase() != word.toLowerCase()).toList();
    return [word, ...hit, 'you', 'there'].take(3).toList();
  }

  void suggest(String x) {
    final parts = draft.split(' ')..removeLast();
    draft = '${[...parts, x].join(' ')}${x.endsWith('?') ? '' : ' '}';
    caps = false;
    poke();
  }

  String lastLine(int i) {
    final t = threads[i]?.where((m) => m.kind == Kind.text).toList();
    if (t == null || t.isEmpty) return people[i].last;
    return '${t.last.me ? 'You: ' : ''}${t.last.text}';
  }

  void shufflePhotos() {
    photoSwap.set(0);
    photoSwap.go(1, k: 130, c: 15);
    _later(170, () => photoTop = 1 - photoTop);
    poke();
  }

  // ── shop
  Offset wearSpot(Item it) {
    final y = headPose(youI);
    return Offset(y.x + (it.at.dx - 240) / 537.6 * y.size, y.y + (it.at.dy - 240) / 537.6 * y.size);
  }

  void tapItem(Item it) {
    if (it.state == 2) {
      it.state = 0;
      final p = wearSpot(it);
      it.x.set(p.dx);
      it.y.set(p.dy);
      it.sz.set(it.wearSize / 537.6 * 306);
      _home(it);
    } else {
      _tryWear(it);
    }
    poke();
  }

  void _home(Item it) {
    it.state = 0;
    it.x.go(it.home.dx, k: 150, c: 17);
    it.y.go(it.home.dy, k: 170, c: 17);
    it.sz.go(it.homeSize, k: 170, c: 20);
  }

  void _tryWear(Item it) {
    final eyewear = {'shades', 'hearts', 'stars'};
    final swap = items.where((o) => o != it && o.state == 2 && eyewear.contains(o.id) && eyewear.contains(it.id)).toList();
    final credit = swap.fold(0.0, (a, o) => a + book.items[o.id]!.price!);
    if (book.items[it.id]!.price! > budget + credit + .001) {
      _home(it);
      it.shake.set(0);
      it.shake.go(0, k: 500, c: 9, vel: 16);
      return;
    }
    for (final o in swap) {
      tapItem(o);
    }
    it.state = 1;
    final p = wearSpot(it);
    it.x.go(p.dx, k: 130, c: 16);
    it.y.go(p.dy, k: 130, c: 16);
    it.sz.go(it.wearSize / 537.6 * 306, k: 150, c: 16);
    _later(520, () {
      if (it.state != 1) return;
      it.state = 2;
      squash.go(1, k: 330, c: 13, vel: -4.5);
    });
  }

  void dragItem(Item it, Offset d) {
    if (it.state == 2) return;
    it.state = 1;
    it.x.set(it.x.v + d.dx);
    it.y.set(it.y.v + d.dy);
    it.sz.go(it.homeSize * 1.25);
    poke();
  }

  void dropItem(Item it) {
    if (it.state == 2) return;
    it.state = 0;
    it.y.v > 440 ? _tryWear(it) : _home(it);
    poke();
  }

  List<Pin> youPins() => [
        if (worn == null) Pin(book.one['daisy']!, const Offset(308, 146), 62, scale: pinS.v),
        if (worn != null) Pin(book.badges[worn]!, const Offset(306, 146), 150, scale: pinS.v),
        for (final it in items)
          if (it.state == 2) Pin(book.items[it.id]!, it.at, it.wearSize),
      ];
}
