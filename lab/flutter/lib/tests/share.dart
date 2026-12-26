import 'dart:async';
import 'dart:math';

import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter/scheduler.dart';
import 'package:swift_transitions/swift_transitions.dart';

import '../core/lab.dart';
import '../core/pic.dart';
import '../core/style.dart';

/// Routes whose clock a test can stop, for a picture half way.
mixin _Clock<T> on TransitionRoute<T> {
  AnimationController get clock => controller!;

  Future<void> forward() => _reach(AnimationStatus.completed);
  Future<void> gone() => _reach(AnimationStatus.dismissed);

  Future<void> _reach(AnimationStatus wanted) async {
    // Not [animation]: it says completed while the route is laid out offstage to find where things will land.
    final c = clock;
    if (c.status == wanted) return;
    final done = Completer<void>();
    void look(AnimationStatus s) {
      if (s == wanted && !done.isCompleted) done.complete();
    }

    c.addStatusListener(look);
    unawaited(
      completed.then((_) {
        if (!done.isCompleted) done.complete();
      }),
    );
    await done.future;
    c.removeStatusListener(look);
  }
}

class _Fade extends PageRouteBuilder<void> with _Clock<void> {
  _Fade(Widget page)
    : super(
        transitionDuration: const Duration(milliseconds: 500),
        reverseTransitionDuration: const Duration(milliseconds: 500),
        pageBuilder: (_, _, _) => page,
        transitionsBuilder: (_, a, _, child) => FadeTransition(opacity: a, child: child),
      );
}

class _Push extends CupertinoPageRoute<void> with _Clock<void> {
  _Push(Widget page) : super(builder: (_) => page, title: 'One walk');
}

class _Zoom extends ZoomPageRoute<void> with _Clock<void> {
  _Zoom(Widget page, Object tag) : super(builder: (_) => page, sourceTag: tag);
}

/// A navigator of its own inside the test's area, so the test page's header stays.
class _Nested extends StatelessWidget {
  _Nested(this.home);
  final Widget home;
  final nav = GlobalKey<NavigatorState>();
  final HeroController _heroes = HeroController(
    createRectTween: (a, b) => RectTween(begin: a, end: b),
  );

  NavigatorState get state => nav.currentState!;

  @override
  Widget build(BuildContext context) => HeroControllerScope(
    controller: _heroes,
    child: MediaQuery.removePadding(
      context: context,
      removeTop: true,
      removeBottom: true,
      child: Navigator(
        key: nav,
        onGenerateRoute: (_) => PageRouteBuilder<void>(pageBuilder: (_, _, _) => home),
      ),
    ),
  );
}

final Tests shareTests = {
  'share.hero': LabTest('drawn', (lab) async {
    lab.note(Pic.what);
    await Pic.warm(lab.context, 12);
    final nested = _Nested(const _Grid());
    await lab.show(nested, settle: 300);
    await lab.shot('start');
    await lab.measureWhile(() async {
      for (var i = 0; i < 3; i++) {
        final route = _Fade(const _Detail());
        unawaited(nested.state.push(route));
        await route.forward();
        await lab.wait(120);
        nested.state.pop();
        await route.gone();
        await lab.wait(120);
      }
    });
    final route = _Fade(const _Detail());
    unawaited(nested.state.push(route));
    await lab.frames();
    route.clock.value = 0.5;
    await lab.shot('middle');
    unawaited(route.clock.forward());
    await route.forward();
    await lab.shot('end');
  }, notes: 'Hero and a fading PageRoute, 500 ms, Flutter’s own way for shared elements.'),
  'share.zoom': LabTest(
    'library',
    (lab) async {
      lab.note(Pic.what);
      await Pic.warm(lab.context, 12);
      await lab.show(const _Grid(zoom: true), settle: 300);
      await lab.measureWhile(() async {
        for (var i = 0; i < 2; i++) {
          final route = _Zoom(const _ZoomDetail(), 4);
          unawaited(lab.navigator.push(route));
          await route.forward();
          await lab.wait(150);
          lab.navigator.pop();
          await route.gone();
          await lab.wait(150);
        }
      });
      final route = _Zoom(const _ZoomDetail(), 4);
      final popped = lab.navigator.push(route);
      await lab.frames();
      route.clock.value = 0.5;
      await lab.shot('middle', rect: lab.screen);
      unawaited(route.clock.forward());
      await route.forward();
      await lab.shot('end', rect: lab.screen);
      if (lab.auto) {
        lab.navigator.pop();
        await route.gone();
      } else {
        await popped;
      }
    },
    notes:
        'The system’s zoom can’t be reached: it belongs to a UINavigationController, and Flutter’s pages all live in '
        'one view controller. This is swift_transitions, which draws a copy of it in Dart.',
    known: const {
      "'!semantics.parentDataDirty'":
          'In debug builds Flutter’s own check of the tree for VoiceOver fails here (semantics.parentDataDirty). It '
          'happens with nothing but Flutter and swift_transitions, when the page below builds again as it comes back.',
    },
  ),
  'share.push': LabTest('drawn', (lab) async {
    await lab.show(const _WalkList(), settle: 300);
    await lab.measureWhile(() async {
      for (var i = 0; i < 5; i++) {
        final route = _Push(const _WalkPage());
        unawaited(lab.navigator.push(route));
        await route.forward();
        await lab.wait(60);
        lab.navigator.pop();
        await route.gone();
        await lab.wait(60);
      }
    });
    final route = _Push(const _WalkPage());
    unawaited(lab.navigator.push(route));
    await lab.frames();
    route.clock.value = 0.5;
    await lab.shot('middle', rect: lab.screen);
    unawaited(route.clock.forward());
    await route.forward();
    lab.navigator.pop();
    await route.gone();
  }, notes: 'CupertinoPageRoute, Flutter’s copy of the system push. There is no UINavigationController behind it.'),
  'share.many': LabTest('drawn', (lab) async {
    lab.note(Pic.what);
    await Pic.warm(lab.context, 12);
    final nested = _Nested(const _Many(list: false));
    await lab.show(nested, settle: 300);
    await lab.measureWhile(() async {
      for (var i = 0; i < 3; i++) {
        final route = _Fade(const _Many(list: true));
        unawaited(nested.state.push(route));
        await route.forward();
        await lab.wait(120);
        nested.state.pop();
        await route.gone();
        await lab.wait(120);
      }
    });
    final route = _Fade(const _Many(list: true));
    unawaited(nested.state.push(route));
    await lab.frames();
    route.clock.value = 0.5;
    await lab.shot('middle');
    unawaited(route.clock.forward());
    await route.forward();
  }, notes: '12 Heroes in one route change.'),
  'share.interrupt': LabTest('drawn', (lab) async {
    lab.note(Pic.what);
    await Pic.warm(lab.context, 12);
    final track = <({Duration at, Offset where})>[];
    final flying = GlobalKey();
    final nested = _Nested(_Grid(flying: flying));
    await lab.show(nested, settle: 300);
    var worst = 0.0;
    void look(Duration _) {
      if (lab.closed) return;
      final box = flying.currentContext?.findRenderObject();
      if (box is RenderBox && box.attached && box.hasSize) {
        track.add((
          at: SchedulerBinding.instance.currentFrameTimeStamp,
          where: box.localToGlobal(box.size.center(Offset.zero)),
        ));
      }
      SchedulerBinding.instance.addPostFrameCallback(look);
    }

    SchedulerBinding.instance.addPostFrameCallback(look);
    await lab.measureWhile(() async {
      for (var i = 0; i < 5; i++) {
        track.clear();
        final route = _Fade(_Detail(flying: flying));
        unawaited(nested.state.push(route));
        await lab.until(() => route.clock.value >= 0.4, otherwise: 'The transition did not start.');
        nested.state.pop();
        await route.gone();
        worst = max(worst, _jump(track));
        await lab.wait(150);
      }
    });
    lab
      ..check(track.length > 4, 'The flying picture could not be followed.')
      ..metric('jump_pt', worst);
  }, notes: 'Navigator.pop at 40 % turns the same Hero flight around.'),
};

/// The biggest step of the picture's middle that its speed one frame earlier doesn't explain.
double _jump(List<({Duration at, Offset where})> track) {
  var worst = 0.0;
  for (var i = 2; i < track.length; i++) {
    final before = (track[i - 1].at - track[i - 2].at).inMicroseconds,
        now = (track[i].at - track[i - 1].at).inMicroseconds;
    if (before <= 0 || now <= 0) continue;
    final expected = (track[i - 1].where - track[i - 2].where).distance * now / before;
    worst = max(worst, (track[i].where - track[i - 1].where).distance - expected);
  }
  return worst;
}

/// A picture that flies between two pages. Its corners go from 16 to [end] on the way.
class _Picture extends StatelessWidget {
  const _Picture(this.n, {this.flying, this.radius = 16, this.end = 0});
  final int n;
  final GlobalKey? flying;
  final double radius, end;

  @override
  Widget build(BuildContext context) => Hero(
    tag: 'picture $n',
    flightShuttleBuilder: (_, animation, _, _, _) => AnimatedBuilder(
      key: flying,
      animation: animation,
      builder: (_, child) =>
          ClipRRect(borderRadius: BorderRadius.circular(16 + (end - 16) * animation.value), child: child),
      child: Pic(n),
    ),
    child: ClipRRect(borderRadius: BorderRadius.circular(radius), child: Pic(n)),
  );
}

class _Grid extends StatelessWidget {
  const _Grid({this.zoom = false, this.flying});
  final bool zoom;
  final GlobalKey? flying;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: page(context),
    child: GridView.count(
      crossAxisCount: 3,
      padding: const EdgeInsets.all(16),
      mainAxisSpacing: 12,
      crossAxisSpacing: 12,
      children: [
        for (var i = 0; i < 12; i++)
          if (zoom)
            ZoomTransitionSource(
              tag: i,
              borderRadius: BorderRadius.circular(16),
              child: ClipRRect(borderRadius: BorderRadius.circular(16), child: Pic(i)),
            )
          else if (i == 4)
            _Picture(i, flying: flying)
          else
            ClipRRect(borderRadius: BorderRadius.circular(16), child: Pic(i)),
      ],
    ),
  );
}

class _Words extends StatelessWidget {
  const _Words();

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.all(16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('River walk', style: TextStyle(fontSize: 28, fontWeight: FontWeight.w600)),
        SizedBox(height: 8),
        Text(
          'The picture above is the tile you came from. It should grow into place without a jump, a blink or a second copy.',
        ),
      ],
    ),
  );
}

class _Detail extends StatelessWidget {
  const _Detail({this.flying});
  final GlobalKey? flying;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: page(context),
    child: ListView(
      children: [
        SizedBox(height: 300, child: _Picture(4, flying: flying, radius: 0)),
        const _Words(),
      ],
    ),
  );
}

class _ZoomDetail extends StatelessWidget {
  const _ZoomDetail();

  @override
  Widget build(BuildContext context) => CupertinoPageScaffold(
    child: ListView(
      padding: EdgeInsets.zero,
      children: const [
        SizedBox(height: 400, child: Pic(4)),
        _Words(),
      ],
    ),
  );
}

class _WalkList extends StatelessWidget {
  const _WalkList();

  @override
  Widget build(BuildContext context) => ListView.builder(
    itemCount: 30,
    itemBuilder: (_, i) => Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Row(children: [Pic(i, width: 48, height: 48), const SizedBox(width: 12), Text('Walk ${i + 1}')]),
    ),
  );
}

class _WalkPage extends StatelessWidget {
  const _WalkPage();

  @override
  Widget build(BuildContext context) => const CupertinoPageScaffold(
    navigationBar: CupertinoNavigationBar(middle: Text('One walk')),
    child: SafeArea(child: _WalkList()),
  );
}

class _Many extends StatelessWidget {
  const _Many({required this.list});
  final bool list;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: page(context),
    child: LayoutBuilder(
      builder: (context, box) {
        final row = box.maxHeight / 12, tile = min((box.maxWidth - 64) / 3, (box.maxHeight - 80) / 4);
        return list
            ? Column(
                children: [
                  for (var i = 0; i < 12; i++)
                    SizedBox(
                      height: row,
                      child: Row(
                        children: [
                          const SizedBox(width: 16),
                          SizedBox.square(dimension: row - 8, child: _Picture(11 - i, radius: 10, end: 10)),
                          const SizedBox(width: 12),
                          Text('Walk ${12 - i}'),
                        ],
                      ),
                    ),
                ],
              )
            : Center(
                child: Wrap(
                  spacing: 16,
                  runSpacing: 16,
                  children: [
                    for (var i = 0; i < 12; i++) SizedBox.square(dimension: tile, child: _Picture(i, end: 10)),
                  ],
                ),
              );
      },
    ),
  );
}
