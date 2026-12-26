import 'package:cupertino_native_better/cupertino_native_better.dart' as better;
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'lab.dart';
import 'over.dart';

/// The three ways a Flutter app can get Apple's own glass today.
enum GlassWay {
  /// ios/Runner/LabNative.swift: a UIVisualEffectView with a UIGlassEffect as a platform view.
  own,

  /// cupertino_native_better: SwiftUI's glassEffect as a platform view.
  better,

  /// veneer: UIGlassEffect in one native layer above Flutter that follows the widget's place.
  veneer;

  static GlassWay of(Lab lab) => lab.variant.isEmpty ? own : values.byName(lab.variant);
}

class GlassControl {
  MethodChannel? _channel;
  Future<void> effect(bool on, double seconds) async =>
      _channel?.invokeMethod<void>('effect', {'on': on, 'seconds': seconds});
  Future<void> shapes(List<List<double>> shapes) async => _channel?.invokeMethod<void>('shapes', shapes);
}

class Glass extends StatelessWidget {
  const Glass({
    super.key,
    this.way = GlassWay.own,
    this.width = 240,
    this.height = 120,
    this.radius = 32,
    this.clear = false,
    this.tint,
    this.interactive = false,
    this.dark,
    this.label,
    this.symbols = const [],
    this.shapes,
    this.spacing = 0,
    this.control,
  });
  final GlassWay way;
  final double width, height, radius, spacing;
  final bool clear, interactive;
  final Color? tint;
  final bool? dark;

  /// Drawn by UIKit inside the glass, so it can change with what is behind.
  final String? label;
  final List<String> symbols;

  /// x, y, width, height, corner radius, content opacity. All of them share one glass container.
  final List<List<double>>? shapes;
  final GlassControl? control;

  /// Draws a plain see-through box instead, to check the pages where there is no glass. Never for results.
  static bool standIn = const bool.fromEnvironment('STAND_IN');

  @override
  Widget build(BuildContext context) => SizedBox(width: width, height: height, child: _view());

  Widget _view() {
    if (!onGlassPhone) return standIn ? _StandIn(this) : const SizedBox();
    return switch (way) {
      GlassWay.better => better.LiquidGlassContainer(
        config: better.LiquidGlassConfig(
          effect: clear ? better.CNGlassEffect.clear : better.CNGlassEffect.regular,
          shape: better.CNGlassEffectShape.rect,
          cornerRadius: radius,
          tint: tint,
          interactive: interactive,
        ),
        child: const SizedBox.expand(),
      ),
      GlassWay.veneer => overGlass(clear: clear, radius: radius, tint: tint, onTap: interactive ? () {} : null),
      GlassWay.own => UiKitView(
        viewType: 'lab/glass',
        creationParamsCodec: const StandardMessageCodec(),
        creationParams: {
          'clear': clear,
          'interactive': interactive,
          'radius': radius,
          'spacing': spacing,
          'tint': tint?.toARGB32(),
          'dark': dark,
          'label': label,
          'symbols': symbols,
          'shapes': shapes,
        },
        hitTestBehavior: interactive ? PlatformViewHitTestBehavior.opaque : PlatformViewHitTestBehavior.transparent,
        gestureRecognizers: {if (interactive) Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new)},
        onPlatformViewCreated: (id) => control?._channel = MethodChannel('lab/glass/$id'),
      ),
    };
  }
}

class _StandIn extends StatelessWidget {
  const _StandIn(this.glass);
  final Glass glass;

  @override
  Widget build(BuildContext context) => Stack(
    children: [
      for (final s
          in glass.shapes ??
              [
                [0.0, 0.0, glass.width, glass.height, glass.radius],
              ])
        Positioned(
          left: s[0],
          top: s[1],
          width: s[2],
          height: s[3],
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: (glass.tint ?? const Color(0xFFFFFFFF)).withValues(alpha: glass.clear ? 0.35 : 0.7),
              border: Border.all(color: const Color(0x80FFFFFF)),
              borderRadius: BorderRadius.circular(s[4]),
            ),
          ),
        ),
    ],
  );
}

/// The backdrop every glass test uses, see "The glass stage" in lab/SPEC.md.
class Stage extends StatelessWidget {
  Stage({super.key, this.scroll, this.fill, this.child}) : assert(scroll == null || fill == null);
  static const size = Size(360, 420);
  final GlobalKey area = GlobalKey();

  /// How far the backdrop has moved up, in points.
  final ValueListenable<double>? scroll;
  final Color? fill;
  final Widget? child;

  @override
  Widget build(BuildContext context) => Center(
    child: SizedBox.fromSize(
      key: area,
      size: size,
      child: Stack(
        clipBehavior: Clip.none,
        alignment: Alignment.center,
        children: [
          Positioned.fill(
            child: fill != null
                ? ColoredBox(color: fill!)
                : RepaintBoundary(child: CustomPaint(painter: Stripes(scroll))),
          ),
          ?child,
        ],
      ),
    ),
  );
}

class Stripes extends CustomPainter {
  Stripes([this.scroll]) : super(repaint: scroll);
  final ValueListenable<double>? scroll;
  static const colors = [
    Color(0xFFFF5A2A), Color(0xFF1B8CF8), Color(0xFFC2EF45),
    Color(0xFF111114), Color(0xFFFFFFFF), Color(0xFFA3123A), //
  ];

  @override
  void paint(Canvas canvas, Size size) {
    canvas.clipRect(Offset.zero & size);
    final paint = Paint()..isAntiAlias = false;
    for (var i = 0; i * 24 < size.width; i++) {
      canvas.drawRect(Rect.fromLTWH(i * 24, 0, 24, size.height), paint..color = colors[i % 6]);
    }
    final up = (scroll?.value ?? 0) % 60;
    paint.color = const Color(0xFFFFFFFF);
    for (var y = 30 - up; y < size.height; y += 60) {
      canvas.drawRect(Rect.fromLTWH(0, y, size.width, 3), paint);
    }
  }

  @override
  bool shouldRepaint(Stripes old) => old.scroll != scroll;
}
