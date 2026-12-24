import 'dart:math' as math;
import 'package:flutter/widgets.dart';
import 'art.dart';
import 'world.dart';

const ink = Color(0xFF111114), grey = Color(0xFF8E8E96), lime = Color(0xFFC2EF45), page = Color(0xFFF1F1F5), white = Color(0xFFFFFFFF);

Widget tx(String s, double size, {FontWeight w = FontWeight.w500, Color c = ink, double ls = 0, String fam = 'Inter', TextAlign? align}) =>
    Text(s, maxLines: 1, softWrap: false, overflow: TextOverflow.visible, textAlign: align, style: TextStyle(fontFamily: fam, fontSize: size, fontWeight: w, color: c, letterSpacing: ls, height: 1.2));

const w4 = FontWeight.w400, w6 = FontWeight.w600, w7 = FontWeight.w700, w8 = FontWeight.w800;

/// Child centred on a point.
Widget at(double x, double y, Widget child, {Key? key}) => Positioned(key: key, left: x - 300, top: y - 300, width: 600, height: 600, child: Center(child: child));

Widget posed(Pose p, Widget child, {Key? key, double sx = 1, double sy = 1, double lift = 0}) {
  final m = Matrix4.identity()
    ..setEntry(3, 2, p.ry == 0 ? 0 : .0022)
    ..rotateZ(p.rz)
    ..rotateY(p.ry);
  if (sx != 1 || sy != 1) m.scaleByDouble(sx, sy, 1, 1);
  final z = math.max(.01, p.size);
  return Positioned(
      key: key,
      left: p.x - z / 2,
      top: p.y - z / 2 + lift,
      width: z,
      height: z,
      child: Opacity(opacity: clamp01(p.op), child: Transform(alignment: sy == 1 ? Alignment.center : const Alignment(0, .8), transform: m, child: child)));
}

/// Tap target with the little press-in the reference uses everywhere.
class Tap extends StatefulWidget {
  const Tap({super.key, required this.child, required this.on, this.scale = .94, this.name});
  final Widget child;
  final VoidCallback on;
  final double scale;
  final String? name;
  @override
  State<Tap> createState() => _TapState();
}

class _TapState extends State<Tap> {
  bool down = false;
  @override
  Widget build(BuildContext context) => Semantics(
      button: true,
      label: widget.name,
      child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: (_) => setState(() => down = true),
          onTapCancel: () => setState(() => down = false),
          onTapUp: (_) => setState(() => down = false),
          onTap: widget.on,
          child: AnimatedScale(scale: down ? widget.scale : 1, duration: Duration(milliseconds: down ? 90 : 320), curve: down ? Curves.easeOut : Curves.elasticOut, child: widget.child)));
}

const soft = [BoxShadow(color: Color(0x14000020), blurRadius: 10, offset: Offset(0, 2))];

class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.dark = false, this.size = 14.5, this.w = w6});
  final String text;
  final bool dark;
  final double size;
  final FontWeight w;
  @override
  Widget build(BuildContext context) => Container(
      padding: EdgeInsets.symmetric(horizontal: size * .75, vertical: size * .38),
      decoration: BoxDecoration(color: dark ? ink : white, borderRadius: BorderRadius.circular(40), boxShadow: soft),
      child: tx(text, size, w: w, c: dark ? white : ink, ls: -.2));
}

class Round extends StatelessWidget {
  const Round(this.icon, {super.key, required this.on, this.size = 44, this.color = const Color(0xFFEDEDF1), this.ic = 22, this.shadow = false, this.name, this.child});
  final String icon;
  final VoidCallback on;
  final double size, ic;
  final Color color;
  final bool shadow;
  final String? name;
  final Widget? child;
  @override
  Widget build(BuildContext context) => Tap(
      name: name ?? icon,
      on: on,
      scale: .86,
      child: Container(width: size, height: size, alignment: Alignment.center, decoration: BoxDecoration(color: color, shape: BoxShape.circle, boxShadow: shadow ? soft : null), child: child ?? Ico(icon, size: ic)));
}
