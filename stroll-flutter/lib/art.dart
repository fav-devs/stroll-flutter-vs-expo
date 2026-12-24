// Loads the shared vector art and paints it. Every sticker is a silhouette
// (white die-cut border), a stack of shapes, and live "pie" eyes on top.
import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:path_drawing/path_drawing.dart';

Color hex(String s) => Color(0xFF000000 | int.parse(s.substring(1), radix: 16));

class Shape {
  Shape(Map j)
      : path = parseSvgPathData(j['d'] as String),
        fill = j['f'],
        stroke = j['s'],
        w = (j['w'] ?? 0).toDouble(),
        o = (j['o'] ?? 1).toDouble(),
        mood = j['m'] {
    if (j['eo'] != null) path.fillType = PathFillType.evenOdd;
    if (j['dash'] != null) {
      path = dashPath(path, dashArray: CircularIntervalList([for (final n in j['dash']) (n as num).toDouble()]));
    }
  }
  Path path;
  final String? fill, stroke, mood;
  final double w, o;

  void paint(Canvas c, [Color? cur]) {
    Color col(String s) => (s == 'c' ? cur! : hex(s)).withValues(alpha: o * (s == 'c' ? cur!.a : 1));
    if (fill != null) c.drawPath(path, Paint()..color = col(fill!));
    if (stroke != null) {
      c.drawPath(
          path,
          Paint()
            ..color = col(stroke!)
            ..style = PaintingStyle.stroke
            ..strokeWidth = w
            ..strokeCap = StrokeCap.round
            ..strokeJoin = StrokeJoin.round);
    }
  }
}

class Eye {
  Eye(Map j) : x = _d(j['x']), y = _d(j['y']), rx = _d(j['rx']), ry = _d(j['ry']), r = _d(j['r']) * math.pi / 180;
  final double x, y, rx, ry, r;
}

double _d(dynamic n) => (n as num).toDouble();
Offset? _o(dynamic l) => l == null ? null : Offset(_d(l[0]), _d(l[1]));
List<Shape> _shapes(dynamic l) => [for (final s in (l ?? const [])) Shape(s)];

class Art {
  Art(Map j)
      : box = j['box'] != null
            ? Rect.fromLTWH(_d(j['box'][0]), _d(j['box'][1]), _d(j['box'][2]), _d(j['box'][3]))
            : Rect.fromLTWH(-_d(j['vb']) * .06, -_d(j['vb']) * .06, _d(j['vb']) * 1.12, _d(j['vb']) * 1.12),
        vb = _d(j['vb'] ?? 0),
        sil = [for (final d in (j['sil'] ?? const [])) parseSvgPathData(d)],
        shapes = _shapes(j['shapes']),
        after = _shapes(j['after']),
        eyes = [for (final e in (j['eyes'] ?? const [])) Eye(e)],
        happy = [for (final d in (j['happy'] ?? const [])) parseSvgPathData(d)],
        pin = _o(j['pin']),
        face = _o(j['face']),
        daisyAt = _o(j['daisy']),
        accent = j['accent'] == null ? null : hex(j['accent']),
        price = j['price'],
        wear = j['wear'] == null ? null : [for (final n in j['wear']) _d(n)],
        labels = [for (final l in (j['labels'] ?? const [])) l as List];
  final Rect box;
  final double vb;
  final List<Path> sil, happy;
  final List<Shape> shapes, after;
  final List<Eye> eyes;
  final Offset? pin, face, daisyAt;
  final Color? accent;
  final int? price;
  final List<double>? wear;
  final List<List> labels;

  final Map<String, ui.Picture> _cache = {};
  ui.Picture _record(String key, void Function(Canvas) f) => _cache.putIfAbsent(key, () {
        final r = ui.PictureRecorder();
        f(Canvas(r));
        return r.endRecording();
      });

  void border(Canvas c, Color col, double k) {
    final p = Paint()
      ..color = col
      ..strokeWidth = vb * k
      ..strokeJoin = StrokeJoin.round;
    for (final s in sil) {
      c.drawPath(s, p..style = PaintingStyle.stroke);
      c.drawPath(s, p..style = PaintingStyle.fill);
    }
  }

  void paintBase(Canvas c, String mood) => c.drawPicture(_record('b$mood', (c) {
        if (sil.isNotEmpty) {
          border(c, const Color(0xFFD9D9E0), .088);
          border(c, const Color(0xFFFFFFFF), .075);
        }
        for (final s in shapes) {
          if (s.mood == null || s.mood == mood || (s.mood == 'n' && mood == 'happy')) s.paint(c);
        }
      }));
  void paintAfter(Canvas c) => c.drawPicture(_record('a', (c) {
        for (final s in after) {
          s.paint(c);
        }
      }));

  /// The eye is a white disc with a dark half; turning the half = looking
  /// around, squashing the disc = blinking.
  void paintEyes(Canvas c, double gaze, double open, String mood) {
    if (mood == 'happy' && happy.isNotEmpty) {
      final p = Paint()
        ..color = const Color(0xFF1E0B08)
        ..style = PaintingStyle.stroke
        ..strokeWidth = vb * .023
        ..strokeCap = StrokeCap.round;
      for (final h in happy) {
        c.drawPath(h, p);
      }
      return;
    }
    for (final e in eyes) {
      c.save();
      c.translate(e.x, e.y);
      c.rotate(e.r);
      c.scale(e.rx, e.ry * math.max(.07, open));
      const r = Rect.fromLTRB(-1, -1, 1, 1);
      c.drawOval(r, Paint()..color = const Color(0xFFFFFFFF));
      c.drawArc(r, -math.pi / 2 + gaze, math.pi, true, Paint()..color = const Color(0xFF240A02));
      c.restore();
    }
  }

  Path get outline => _outline ??= sil.fold<Path>(Path(), (a, b) => a.getBounds().isEmpty ? b : Path.combine(PathOperation.union, a, b));
  Path? _outline;
}

class ArtBook {
  ArtBook(Map j)
      : heads = _m(j['heads']),
        badges = _m(j['badges']),
        items = _m(j['items']),
        stall = _m(j['stall']),
        photos = _m(j['photos']),
        icons = {for (final e in (j['icons'] as Map).entries) e.key as String: _shapes(e.value)},
        one = {for (final k in ['daisy', 'badgeBack', 'map', 'boathouse', 'bandstand', 'cart', 'hillsBack', 'hillsFront']) k: Art(j[k])};
  static Map<String, Art> _m(Map j) => {for (final e in j.entries) e.key as String: Art(e.value)};
  final Map<String, Art> heads, badges, items, stall, photos, one;
  final Map<String, List<Shape>> icons;
}

late final ArtBook book;
Future<void> loadArt() async => book = ArtBook(jsonDecode(await rootBundle.loadString('assets/art.json')));

/// Something pinned on a sticker: hat badge, daisy or shop item.
class Pin {
  const Pin(this.art, this.at, this.size, {this.scale = 1});
  final Art art;
  final Offset at; // in host units
  final double size, scale;
  @override
  bool operator ==(Object other) => other is Pin && other.art == art && other.size == size && other.scale == scale;
  @override
  int get hashCode => Object.hash(art, size, scale);
}

class _StickerPainter extends CustomPainter {
  _StickerPainter(this.a, this.life, this.mood, this.pins) : super(repaint: life);
  final Art a;
  final Life life;
  final String mood;
  final List<Pin> pins;
  @override
  void paint(Canvas c, Size s) {
    c.save();
    c.scale(s.width / a.box.width);
    c.translate(-a.box.left, -a.box.top);
    a.paintBase(c, mood);
    a.paintEyes(c, life.gaze, life.open, mood);
    a.paintAfter(c);
    for (final p in pins) {
      if (p.scale <= 0) continue;
      c.save();
      c.translate(p.at.dx, p.at.dy);
      c.scale(p.size * p.scale / p.art.box.width);
      c.translate(-p.art.box.center.dx, -p.art.box.center.dy);
      p.art.paintBase(c, 'n');
      p.art.paintEyes(c, life.gaze, life.open, 'n');
      p.art.paintAfter(c);
      c.restore();
    }
    if (life.glint > 0 && life.glint < 1 && a.sil.isNotEmpty) {
      c.save();
      c.clipPath(a.outline);
      final v = a.vb, x = -v * .5 + life.glint * v * 2;
      Path band(double o, double w) => Path()..addPolygon([Offset(x + o, 0), Offset(x + o + w, 0), Offset(x + o + w - v * .5, v), Offset(x + o - v * .5, v)], true);
      final p = Paint()..color = const Color(0x5CFFFFFF);
      c.drawPath(band(0, v * .17), p);
      c.drawPath(band(v * .21, v * .05), p);
      c.restore();
    }
    c.restore();
  }

  @override
  bool shouldRepaint(_StickerPainter old) => old.a != a || old.mood != mood || old.life != life || !_same(old.pins, pins);
  static bool _same(List<Pin> a, List<Pin> b) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] != b[i]) return false;
    }
    return true;
  }
}

/// Idle life: blinks, glances and the occasional glint.
class Life extends ChangeNotifier {
  Life(TickerProvider v, {required bool eyes, required this.shiny}) {
    if (!eyes && !shiny) return;
    _t = v.createTicker(_tick);
    if (eyes) _plan();
    if (shiny) _planGlint();
  }
  static final _r = math.Random(7);
  final bool shiny;
  Ticker? _t;
  Timer? _next, _nextG;
  double gaze = .2, open = 1, glint = 0;
  double _from = .2, _to = .2, _at = 0, _gAt = -1, _now = 0;
  bool _blink = false, _dead = false;

  void _plan() => _next = Timer(Duration(milliseconds: 900 + _r.nextInt(3200)), () {
        _blink = _r.nextDouble() < .6;
        _from = gaze;
        _to = _r.nextDouble() < .55 ? const [.2, .1, -.35, .6, 1.0, 3.3][_r.nextInt(6)] : gaze;
        _begin();
        _at = 0;
      });
  void _planGlint() => _nextG = Timer(Duration(milliseconds: 1600 + _r.nextInt(4200)), () {
        _begin();
        _gAt = 0;
      });
  void _begin() {
    if (_dead || _t == null || _t!.isActive) return;
    _now = 0;
    _at = 9;
    _t!.start();
  }

  void _tick(Duration d) {
    final t = d.inMicroseconds / 1e6, dt = t - _now;
    _now = t;
    final wasEyes = _at < .32;
    _at += dt;
    if (wasEyes) {
      gaze = _from + (_to - _from) * Curves.easeInOut.transform((_at / .26).clamp(0, 1));
      open = _blink ? (1 - math.sin((_at / .2).clamp(0.0, 1.0) * math.pi)) : 1;
      if (_at >= .32) {
        open = 1;
        _plan();
      }
    }
    if (_gAt >= 0) {
      _gAt += dt;
      glint = _gAt / .85;
      if (glint >= 1) {
        glint = 0;
        _gAt = -1;
        _planGlint();
      }
    }
    if (_at >= .32 && _gAt < 0) _t!.stop();
    notifyListeners();
  }

  @override
  void dispose() {
    _dead = true;
    _next?.cancel();
    _nextG?.cancel();
    _t?.dispose();
    super.dispose();
  }
}

class Sticker extends StatefulWidget {
  const Sticker(this.art, {super.key, this.mood = 'n', this.pins = const [], this.shiny = false});
  final Art art;
  final String mood;
  final List<Pin> pins;
  final bool shiny;
  @override
  State<Sticker> createState() => _StickerState();
}

class _StickerState extends State<Sticker> with TickerProviderStateMixin {
  late Life life = Life(this, eyes: widget.art.eyes.isNotEmpty, shiny: widget.shiny);
  @override
  void didUpdateWidget(Sticker o) {
    super.didUpdateWidget(o);
    if (o.shiny != widget.shiny || o.art != widget.art) {
      life.dispose();
      life = Life(this, eyes: widget.art.eyes.isNotEmpty, shiny: widget.shiny);
    }
  }

  @override
  void dispose() {
    life.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      RepaintBoundary(child: CustomPaint(painter: _StickerPainter(widget.art, life, widget.mood, widget.pins), size: Size.infinite));
}

/// Static artwork (map, hills, stall parts…).
class Picture extends StatelessWidget {
  const Picture(this.art, {super.key});
  final Art art;
  @override
  Widget build(BuildContext context) => RepaintBoundary(child: CustomPaint(painter: _PicPainter(art), size: Size.infinite));
}

class _PicPainter extends CustomPainter {
  _PicPainter(this.a);
  final Art a;
  @override
  void paint(Canvas c, Size s) {
    c.scale(s.width / a.box.width);
    c.translate(-a.box.left, -a.box.top);
    a.paintBase(c, 'n');
    for (final l in a.labels) {
      final tp = TextPainter(
          text: TextSpan(text: l[0], style: const TextStyle(fontFamily: 'Inter', fontWeight: FontWeight.w500, fontSize: 10, letterSpacing: .7, color: Color(0xFFA3A3AD))), textDirection: TextDirection.ltr)
        ..layout();
      c.save();
      c.translate(_d(l[1]), _d(l[2]));
      c.rotate(_d(l[3]) * math.pi / 180);
      tp.paint(c, Offset(-tp.width / 2, -tp.height * .75));
      c.restore();
    }
  }

  @override
  bool shouldRepaint(_PicPainter o) => o.a != a;
}

class Ico extends StatelessWidget {
  const Ico(this.name, {super.key, this.size = 24, this.color = const Color(0xFF111114)});
  final String name;
  final double size;
  final Color color;
  @override
  Widget build(BuildContext context) => CustomPaint(size: Size.square(size), painter: _IcoPainter(name, color));
}

class _IcoPainter extends CustomPainter {
  _IcoPainter(this.n, this.color);
  final String n;
  final Color color;
  @override
  void paint(Canvas c, Size s) {
    c.scale(s.width / 24);
    for (final sh in book.icons[n]!) {
      sh.paint(c, color);
    }
  }

  @override
  bool shouldRepaint(_IcoPainter o) => o.n != n || o.color != color;
}
