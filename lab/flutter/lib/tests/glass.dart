import 'dart:async';
import 'dart:math';

import 'package:flutter/widgets.dart';
import 'package:flutter/physics.dart';

import '../core/glass.dart';
import '../core/host.dart' as host;
import '../core/lab.dart';
import '../core/model.dart';
import '../core/style.dart';

const _notes = {
  GlassWay.own: 'UIGlassEffect in a UIVisualEffectView, hosted as a platform view by a small Swift file in ios/Runner.',
  GlassWay.better: 'SwiftUI’s glassEffect in a platform view, from the package cupertino_native_better.',
  GlassWay.veneer:
      'UIGlassEffect from the package veneer: one native layer above all of Flutter that follows the widget’s place. '
      'It never fades its glass with the parent. It animates the effect off when the parent is fully gone.',
};

/// [ways]: also as `@better` and `@veneer`, with the two packages.
LabTest _glass(
  Future<void> Function(Lab lab) run, {
  String notes = '',
  bool ways = false,
  GlassWay way = GlassWay.own,
  Map<String, LabTest> more = const {},
}) {
  Future<void> checked(Lab lab) {
    if (!onGlassPhone && !Glass.standIn) {
      throw Impossible(
        host.isIOS
            ? 'Liquid glass needs iOS 26.'
            : 'Liquid glass is Apple’s and only iOS 26 has it. Flutter draws only look-alikes of it elsewhere.',
      );
    }
    return run(lab);
  }

  LabTest by(GlassWay way, [Map<String, LabTest> variants = const {}]) =>
      LabTest('system', checked, notes: '${_notes[way]} $notes'.trim(), variants: variants);
  return by(way, {
    if (ways)
      for (final w in [GlassWay.better, GlassWay.veneer]) w.name: by(w),
    ...more,
  });
}

/// Platform views come up a little after the widget, in debug builds of some packages 0.5 s later.
const _born = 900;

double _spring(double from, double to, double t) => SpringSimulation(
  const SpringDescription(mass: 1, stiffness: 120, damping: 16),
  from,
  to,
  0,
  tolerance: const Tolerance(distance: 0.01, velocity: 0.01),
).x(t);

/// 0 → 120 → −120 → 0 in 3 seconds.
double _swing(double t) => switch (t) {
  < 0.8 => _spring(0, 120, t),
  < 1.9 => _spring(120, -120, t - 0.8),
  < 2.98 => _spring(-120, 0, t - 1.9),
  _ => 0,
};

double _ease(double t) => Curves.easeInOut.transform(t.clamp(0.0, 1.0));

/// 1 → 1.6 → 1 → 0.6 → 1 in 3.2 seconds.
double _grow(double t) => switch (t) {
  < 0.8 => 1 + 0.6 * _ease(t / 0.8),
  < 1.6 => 1.6 - 0.6 * _ease((t - 0.8) / 0.8),
  < 2.4 => 1 - 0.4 * _ease((t - 1.6) / 0.8),
  _ => 0.6 + 0.4 * _ease((t - 2.4) / 0.8),
};

Widget _on(Lab lab, Widget Function(double t, Widget child) move, Widget child) =>
    ListenableBuilder(listenable: lab.t, builder: (context, child) => move(lab.t.value, child!), child: child);

/// Fades the Flutter parent 1 → [low] → 1, 0.6 s each way.
Future<void> _fade(Lab lab, double low, String middle) async {
  double at(double t) => t < 0.6 ? 1 - (1 - low) * (t / 0.6) : low + (1 - low) * ((t - 0.6) / 0.6);
  final stage = Stage(
    child: _on(lab, (t, child) => Opacity(opacity: at(t).clamp(0.0, 1.0), child: child), Glass(way: GlassWay.of(lab))),
  );
  await lab.show(stage, settle: _born);
  await lab.shot('before', of: stage.area);
  await lab.play(0.6);
  await lab.shot(middle, of: stage.area);
  await lab.play(0.6, from: 0.6);
  await lab.shot('after', of: stage.area, settle: 500);
}

/// Shows glass and takes it away again. Whatever is left on the screen afterwards is a ghost.
Future<void> _left(Lab lab, GlassWay way) async {
  final glass = ValueNotifier(false);
  lab.onClose(glass.dispose);
  final stage = Stage(
    child: ValueListenableBuilder(
      valueListenable: glass,
      builder: (_, on, _) => on ? Glass(way: way) : const SizedBox(),
    ),
  );
  await lab.show(stage, settle: _born);
  await lab.shot('none', of: stage.area);
  final place = (stage.area.currentContext!.findRenderObject()! as RenderBox).localToGlobal(Offset.zero) & Stage.size;
  for (var i = 0; i < 3; i++) {
    final page = PageRouteBuilder<void>(
      opaque: false,
      transitionDuration: Duration.zero,
      reverseTransitionDuration: Duration.zero,
      pageBuilder: (_, _, _) => Stack(
        children: [
          Positioned.fromRect(
            rect: place,
            child: Center(child: Glass(way: way)),
          ),
        ],
      ),
    );
    unawaited(lab.navigator.push(page));
    await lab.wait(_born);
    if (i == 0) await lab.shot('before', of: stage.area);
    lab.navigator.pop();
    await lab.wait(300);
  }
  for (var i = 0; i < 3; i++) {
    glass.value = true;
    await lab.wait(300);
    glass.value = false;
    await lab.wait(300);
  }
  await lab.shot('after', of: stage.area, settle: _born);
}

final Tests glassTests = {
  'glass.still': _glass((lab) async {
    if (lab.variant.isEmpty) {
      lab.note(
        'The glass lies above Flutter’s layer in the same window. The pictures show whether it bends what Flutter '
        'draws there.',
      );
    }
    final way = GlassWay.of(lab);
    final kinds = {
      'none': null,
      'regular': Glass(way: way),
      'clear': Glass(way: way, clear: true),
      'tinted': Glass(way: way, tint: accent.withValues(alpha: 0.6)),
    };
    for (final k in kinds.entries) {
      final stage = Stage(child: k.value);
      await lab.show(stage, settle: _born);
      await lab.shot(k.key, of: stage.area);
    }
  }, ways: true),
  'glass.move': _glass(
    (lab) async {
      final stage = Stage(
        child: _on(
          lab,
          (t, child) => Transform.translate(offset: Offset(_swing(t), 0), child: child),
          Glass(way: GlassWay.of(lab)),
        ),
      );
      await lab.show(stage, settle: _born);
      await lab.shot('before', of: stage.area);
      await lab.measure(3);
      await lab.play(1.2);
      await lab.shot('middle', of: stage.area);
      await lab.play(1.8, from: 1.2);
      await lab.shot('after', of: stage.area, settle: 400);
    },
    notes: 'Transform.translate around it.',
    ways: true,
  ),
  'glass.under': _glass((lab) async {
    final scroll = ValueNotifier(0.0);
    lab.onClose(scroll.dispose);
    final stage = Stage(
      scroll: scroll,
      child: Glass(way: GlassWay.of(lab)),
    );
    await lab.show(stage, settle: _born);
    await lab.measure(3, tick: (t) => scroll.value = t * 180);
    await lab.play(1.5, tick: (t) => scroll.value = t * 180);
    await lab.shot('middle', of: stage.area);
  }, ways: true),
  'glass.scale': _glass(
    (lab) async {
      final stage = Stage(
        child: _on(lab, (t, child) => Transform.scale(scale: _grow(t), child: child), Glass(way: GlassWay.of(lab))),
      );
      await lab.show(stage, settle: _born);
      await lab.measure(3.2);
      await lab.play(0.8);
      await lab.shot('big', of: stage.area);
      await lab.play(1.6, from: 0.8);
      await lab.shot('small', of: stage.area);
      await lab.play(0.8, from: 2.4);
      await lab.shot('after', of: stage.area, settle: 400);
    },
    notes: 'Transform.scale around it.',
    ways: true,
  ),
  'glass.fade-half': _glass((lab) => _fade(lab, 0.5, 'half'), notes: 'Opacity around it.', ways: true),
  'glass.fade-out': _glass(
    (lab) => _fade(lab, 0, 'gone'),
    notes:
        'Opacity around it. At exactly 0 Flutter stops painting the parent, so it takes the native '
        'view off the screen and puts it back later.',
    ways: true,
  ),
  'glass.fade-floor': _glass((lab) => _fade(lab, 0.02, 'gone'), notes: 'Opacity around it.', ways: true),
  'glass.fade-effect': _glass((lab) async {
    lab.systemMoves();
    final control = GlassControl();
    final stage = Stage(child: Glass(control: control));
    await lab.show(stage, settle: _born);
    await lab.shot('before', of: stage.area);
    await control.effect(false, 0.6);
    await lab.shot('gone', of: stage.area, settle: 900);
    await control.effect(true, 0.6);
    await lab.shot('after', of: stage.area, settle: 1200);
  }, notes: 'UIView.animate sets the effect to nil and back.'),
  'glass.mount-faded': _glass(
    (lab) async {
      final stage = Stage(
        child: _on(lab, (t, child) => Opacity(opacity: min(1, t / 0.5), child: child), Glass(way: GlassWay.of(lab))),
      );
      await lab.show(stage, settle: 300);
      await lab.play(0.5);
      await lab.shot('after', of: stage.area, settle: _born);
    },
    notes: 'Opacity around it.',
    ways: true,
  ),
  'glass.remount': _glass(
    (lab) async {
      final neighbour = ValueNotifier(true), glass = ValueNotifier(true);
      lab
        ..onClose(neighbour.dispose)
        ..onClose(glass.dispose);
      Widget when(ValueNotifier<bool> on, Widget child) =>
          ValueListenableBuilder(valueListenable: on, builder: (_, v, _) => v ? child : const SizedBox());
      final stage = Stage(
        child: Stack(
          alignment: Alignment.center,
          children: [
            Positioned(left: 60, top: 20, child: when(neighbour, Glass(way: GlassWay.of(lab), width: 240, height: 80))),
            when(glass, Glass(way: GlassWay.of(lab))),
          ],
        ),
      );
      neighbour.value = false;
      await lab.show(stage, settle: _born);
      await lab.shot('before', of: stage.area);
      for (var i = 0; i < 5; i++) {
        neighbour.value = true;
        await lab.wait(300);
        neighbour.value = false;
        await lab.wait(120);
        glass.value = false;
        await lab.wait(120);
        glass.value = true;
        await lab.wait(300);
      }
      await lab.shot('after', of: stage.area, settle: _born);
    },
    notes: 'The neighbour is a second glass view.',
    ways: true,
    more: {
      for (final way in GlassWay.values)
        way == GlassWay.own ? 'left' : 'left-${way.name}': _glass(
          (lab) => _left(lab, way),
          way: way,
          notes:
              'Here the glass has to be GONE at the end: “before” shows it, “after” must look like '
              '“none”. It was shown 3 times on a page of its own that closed, and 3 times on this page.',
        ),
    },
  ),
  'glass.screen': _glass(
    (lab) async {
      double at(double t) => switch (t) {
        < 0.5 => 160 * _ease(t / 0.5),
        < 1.2 => _spring(160, 460, t - 0.5),
        < 1.5 => 460,
        < 2.98 => _spring(460, 0, t - 1.5),
        _ => 0,
      };
      final stage = Stage(child: Glass(way: GlassWay.of(lab)));
      await lab.show(
        _on(
          lab,
          (t, child) => Transform.translate(offset: Offset(at(t), 0), child: child),
          ColoredBox(
            color: page(lab.context),
            child: SizedBox.expand(child: stage),
          ),
        ),
        settle: _born,
      );
      final area = stage.area.currentContext!.findRenderObject()! as RenderBox;
      final rect = area.localToGlobal(Offset.zero) & area.size;
      await lab.shot('before', rect: rect);
      await lab.measure(3);
      await lab.play(0.5);
      await lab.shot('middle', rect: rect);
      await lab.play(2.5, from: 0.5);
      await lab.shot('after', rect: rect, settle: 400);
    },
    notes: 'Transform.translate around the page, which holds the backdrop and the glass.',
    ways: true,
  ),
  'glass.sheet': _glass(
    (lab) async {
      double at(double t) => switch (t) {
        < 1 => _spring(420, 0, t),
        < 1.6 => 210 * _ease((t - 1) / 0.6),
        < 2 => 210,
        < 2.98 => _spring(210, 0, t - 2),
        _ => 0,
      };
      final stage = Stage(
        child: ClipRect(
          child: _on(
            lab,
            (t, child) => Transform.translate(offset: Offset(0, at(t)), child: child),
            Stack(
              alignment: Alignment.center,
              children: [
                const _SheetEdge(),
                Glass(way: GlassWay.of(lab)),
              ],
            ),
          ),
        ),
      );
      await lab.show(stage, settle: _born);
      await lab.measure(3);
      await lab.play(1.7);
      await lab.shot('middle', of: stage.area);
      await lab.play(1.3, from: 1.7);
      await lab.shot('after', of: stage.area, settle: 400);
    },
    notes: 'The sheet has no background of its own, so the glass still lies over the stripes.',
    ways: true,
  ),
  'glass.scroll': _glass(
    (lab) async {
      final scroll = ScrollController();
      lab.onClose(scroll.dispose);
      final stage = Stage(
        child: ListView.builder(
          controller: scroll,
          itemCount: 40,
          itemExtent: 88,
          padding: EdgeInsets.zero,
          itemBuilder: (_, i) => Center(child: Glass(way: GlassWay.of(lab), height: 56, radius: 28)),
        ),
      );
      await lab.show(stage, settle: _born);
      double to(double t) => 3000 * t / 3;
      await lab.measure(3, tick: (t) => scroll.jumpTo(to(t)));
      await lab.shot('after', of: stage.area, settle: 400);
      await lab.play(1.5, tick: (t) => scroll.jumpTo(to(t)));
      await lab.shot('middle', of: stage.area);
    },
    notes: 'ListView.builder: glass is made and thrown away for every row that comes and goes.',
    ways: true,
  ),
  'glass.clip': _glass(
    (lab) async {
      final stage = Stage(
        child: ClipRRect(
          borderRadius: BorderRadius.circular(32),
          child: SizedBox(
            width: 240,
            height: 120,
            child: OverflowBox(
              maxWidth: 300,
              maxHeight: 180,
              child: Glass(way: GlassWay.of(lab), width: 300, height: 180, radius: 0),
            ),
          ),
        ),
      );
      await lab.show(stage, settle: _born);
      await lab.shot('show', of: stage.area);
    },
    notes: 'ClipRRect around square glass that is bigger than it.',
    ways: true,
  ),
  'glass.merge': _glass(
    (lab) async {
      List<List<double>> at(double d) => [
        [140 - d, 0, 120, 120, 60],
        [140 + d, 0, 120, 120, 60],
      ];
      double distance(double t) => 100 * (0.5 + 0.5 * cos(t * pi / 2));
      final control = GlassControl();
      final stage = Stage(
        child: Glass(width: 400, height: 120, shapes: at(100), spacing: 30, control: control),
      );
      await lab.show(stage, settle: _born);
      await lab.shot('apart', of: stage.area);
      await lab.measure(4, tick: (t) => control.shapes(at(distance(t))));
      for (final (name, d) in const [('touching', 66.0), ('one', 0.0)]) {
        await control.shapes(at(d));
        await lab.shot(name, of: stage.area, settle: 500);
      }
    },
    notes:
        'Both circles live in one platform view with a UIGlassContainerEffect and are placed by Dart every frame. '
        'Two separate platform views can’t merge. The package veneer merges separate widgets.',
  ),
  'glass.morph': _glass((lab) async {
    List<List<double>> at(double p) {
      final w = 72 + (300 - 72) * p;
      return [
        [(300 - w) / 2, 0, w, 72, 36, ((p - 0.4) / 0.6).clamp(0.0, 1.0)],
      ];
    }

    final control = GlassControl();
    final stage = Stage(
      child: Glass(width: 300, height: 72, shapes: at(0), symbols: const ['heart', 'star', 'bell'], control: control),
    );
    await lab.show(stage, settle: _born);
    await lab.shot('small', of: stage.area);
    await lab.play(1.2, tick: (t) => control.shapes(at(_spring(0, 1, t))));
    await control.shapes(at(0.5));
    await lab.shot('middle', of: stage.area, settle: 400);
    await control.shapes(at(1));
    await lab.shot('wide', of: stage.area, settle: 400);
  }, notes: 'One glass shape resized by Dart every frame, with UIKit symbols inside.'),
  'glass.touch': _glass(
    (lab) => lab.stay(Stage(child: const Glass(interactive: true, label: 'Press and drag'))),
    notes: 'isInteractive is on and the platform view gets the touches first.',
  ),
  'glass.many': _glass(
    (lab) async {
      final scroll = ValueNotifier(0.0);
      lab.onClose(scroll.dispose);
      late Stage stage;
      for (final n in lab.entry.steps) {
        final side = sqrt(n).round(), cell = 360 / side;
        stage = Stage(
          scroll: scroll,
          child: Wrap(
            alignment: WrapAlignment.center,
            children: [
              for (var i = 0; i < n; i++)
                SizedBox(
                  width: cell,
                  height: 420 / side,
                  child: Center(
                    child: Glass(
                      way: GlassWay.of(lab),
                      width: cell - 12,
                      height: 420 / side - 12,
                      radius: min(28, cell / 3),
                    ),
                  ),
                ),
            ],
          ),
        );
        await lab.show(stage, settle: _born);
        await lab.measure(2, key: '$n', tick: (t) => scroll.value = t * 180);
      }
      await lab.shot('36', of: stage.area);
    },
    notes: 'Every tile is its own glass.',
    ways: true,
  ),
  'glass.dark': _glass((lab) async {
    lab.note(
      'The word on the glass is a UILabel inside it, which can flip with the glass. Flutter text on top of a platform '
      'view never learns what is behind it.',
    );
    for (final (name, color) in const [('dark', Color(0xFF111114)), ('light', Color(0xFFFFFFFF))]) {
      final stage = Stage(
        fill: color,
        child: const Glass(label: 'Readable'),
      );
      await lab.show(stage, settle: _born);
      await lab.shot(name, of: stage.area, settle: 400);
    }
  }),
};

class _SheetEdge extends StatelessWidget {
  const _SheetEdge();

  @override
  Widget build(BuildContext context) => Container(
    decoration: BoxDecoration(
      border: Border.all(color: const Color(0xFFFFFFFF), width: 2),
      borderRadius: const BorderRadius.vertical(top: Radius.circular(34)),
    ),
    alignment: Alignment.topCenter,
    padding: const EdgeInsets.only(top: 8),
    child: Container(
      width: 40,
      height: 5,
      decoration: BoxDecoration(color: const Color(0xFFFFFFFF), borderRadius: BorderRadius.circular(3)),
    ),
  );
}
