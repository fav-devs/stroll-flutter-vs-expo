import 'dart:async';

import 'package:better_native_video_player/better_native_video_player.dart';
import 'package:cupertino_native_better/cupertino_native_better.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_slidable/flutter_slidable.dart';
import 'package:image_picker/image_picker.dart';
import 'package:mapkit_flutter/mapkit_flutter.dart';
import 'package:share_plus/share_plus.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../core/host.dart' as host;
import '../core/lab.dart';
import '../core/model.dart';
import '../core/over.dart';
import '../core/pic.dart';
import '../core/run.dart';
import '../core/style.dart';

const _better = 'Real controls from cupertino_native_better, each one a platform view.';
const _drawn = 'cupertino_ui widgets, drawn by Flutter.';

/// Says what a page of controls was made of.
void _made(Lab lab, {String real = _better, String drawn = _drawn}) {
  lab.how = onGlassPhone ? 'system' : 'drawn';
  if (onGlassPhone) lab.note(real);
  if (drawn.isNotEmpty) lab.note(onGlassPhone ? 'Below, for comparison: $drawn' : drawn);
}

const _settle = 1200;

/// The real control on an iPhone with iOS 26, with Flutter's own as `@drawn`. Elsewhere only Flutter's own.
LabTest _two({
  required Future<void> Function(Lab lab) real,
  required String realNote,
  required Future<void> Function(Lab lab) drawn,
  required String drawnNote,
}) => LabTest('system', (lab) {
  lab
    ..how = onGlassPhone ? 'system' : 'drawn'
    ..note(onGlassPhone ? realNote : drawnNote);
  return onGlassPhone ? real(lab) : drawn(lab);
}, variants: {'drawn': LabTest('drawn', drawn, notes: drawnNote)});

/// Shows the real parts first, then Flutter's.
Future<void> _page(Lab lab, List<Widget> real, List<Widget> drawn, {String? realNote, String? drawnNote}) async {
  _made(lab, real: realNote ?? _better, drawn: drawnNote ?? (drawn.isEmpty ? '' : _drawn));
  await lab.show(Column16(children: [if (onGlassPhone) ...real, ...drawn]));
  await lab.shot('show', settle: onGlassPhone ? _settle : 400);
}

final Tests uiTests = {
  'ui.buttons': LabTest('system', (lab) {
    CNButton b(String t, CNButtonStyle s, {Color? tint, bool on = true, CNSymbol? icon}) => CNButton(
      label: t,
      icon: icon,
      tint: tint,
      enabled: on,
      onPressed: () {},
      config: CNButtonConfig(style: s, shrinkWrap: true),
    );
    return _page(
      lab,
      [
        Part(
          'UIButton',
          real: true,
          child: Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              b('Plain', CNButtonStyle.plain),
              b('Bordered', CNButtonStyle.bordered),
              b('Prominent', CNButtonStyle.borderedProminent),
              b('Glass', CNButtonStyle.glass),
              b('Glass prominent', CNButtonStyle.prominentGlass),
              b('Delete', CNButtonStyle.bordered, tint: CupertinoColors.systemRed),
              b('Disabled', CNButtonStyle.bordered, on: false),
              b('Share', CNButtonStyle.glass, icon: const CNSymbol('square.and.arrow.up', size: 18)),
            ],
          ),
        ),
      ],
      [
        Part(
          'CupertinoButton',
          real: false,
          child: Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              CupertinoButton(onPressed: () {}, child: const Text('Plain')),
              CupertinoButton.tinted(onPressed: () {}, child: const Text('Tinted')),
              CupertinoButton.filled(onPressed: () {}, child: const Text('Filled')),
              CupertinoButton.tinted(
                color: CupertinoColors.systemRed,
                foregroundColor: CupertinoColors.systemRed,
                onPressed: () {},
                child: const Text('Delete'),
              ),
              const CupertinoButton.tinted(onPressed: null, child: Text('Disabled')),
              CupertinoButton.filled(
                onPressed: () {},
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [Icon(CupertinoIcons.share, size: 20), SizedBox(width: 6), Text('Share')],
                ),
              ),
            ],
          ),
        ),
      ],
      drawnNote: '$_drawn It has no glass button and no SF Symbols, only the CupertinoIcons font.',
    );
  }),
  'ui.toggles': LabTest(
    'system',
    (lab) => _page(
      lab,
      [
        Part(
          'SwiftUI Toggle, UISlider, UIStepper',
          real: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _Keep(
                true,
                (v, set) => Row(
                  children: [
                    SizedBox(
                      width: 80,
                      child: CNSwitch(value: v, onChanged: set),
                    ),
                    _Keep(
                      false,
                      (v, set) => SizedBox(
                        width: 80,
                        child: CNSwitch(value: v, onChanged: set),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              _Keep(0.6, (v, set) => CNSlider(value: v, onChanged: set)),
              const SizedBox(height: 12),
              _Keep(
                3.0,
                (v, set) => Row(
                  children: [
                    CNStepper(value: v, max: 10, onChanged: set),
                    const SizedBox(width: 16),
                    Text('${v.round()}'),
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
      [
        Part(
          'CupertinoSwitch, CupertinoSlider and two buttons',
          real: false,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  _Keep(true, (v, set) => CupertinoSwitch(value: v, onChanged: set)),
                  const SizedBox(width: 16),
                  _Keep(false, (v, set) => CupertinoSwitch(value: v, onChanged: set)),
                ],
              ),
              const SizedBox(height: 12),
              _Keep(
                0.6,
                (v, set) => SizedBox(
                  width: double.infinity,
                  child: CupertinoSlider(value: v, onChanged: set),
                ),
              ),
              const SizedBox(height: 12),
              _Keep(3, (v, set) => _Stepper(v, set)),
            ],
          ),
        ),
      ],
      drawnNote: '$_drawn It has no stepper, so that one is made of two buttons.',
    ),
  ),
  'ui.segmented': LabTest(
    'system',
    (lab) => _page(
      lab,
      [
        Part(
          'UISegmentedControl',
          real: true,
          child: _Keep(
            1,
            (v, set) =>
                CNSegmentedControl(labels: const ['Day', 'Week', 'Month'], selectedIndex: v, onValueChanged: set),
          ),
        ),
      ],
      [
        Part(
          'CupertinoSlidingSegmentedControl',
          real: false,
          child: SizedBox(
            width: double.infinity,
            child: _Keep(
              1,
              (v, set) => CupertinoSlidingSegmentedControl<int>(
                groupValue: v,
                children: const {0: Text('Day'), 1: Text('Week'), 2: Text('Month')},
                onValueChanged: (x) => set(x ?? 0),
              ),
            ),
          ),
        ),
      ],
    ),
  ),
  'ui.progress': LabTest(
    'system',
    (lab) => _page(
      lab,
      const [
        Part(
          'UIProgressView, UIActivityIndicatorView, SwiftUI Gauge',
          real: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CNProgressIndicator(value: 0.4),
              SizedBox(height: 20),
              Row(
                children: [
                  CNProgressIndicator(style: CNProgressStyle.spinner),
                  SizedBox(width: 32),
                  CNGauge(value: 0.7, style: CNGaugeStyle.circularCapacity, currentValueLabel: '70'),
                ],
              ),
            ],
          ),
        ),
      ],
      const [
        Part(
          'CupertinoLinearActivityIndicator, CupertinoActivityIndicator, own gauge',
          real: false,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CupertinoLinearActivityIndicator(progress: 0.4, color: accent),
              SizedBox(height: 20),
              Row(children: [CupertinoActivityIndicator(), SizedBox(width: 32), _Gauge(0.7)]),
            ],
          ),
        ),
      ],
      drawnNote: '$_drawn It has no gauge, so that one is a CustomPainter.',
    ),
  ),
  'ui.fields': LabTest('drawn', (lab) async {
    lab.note(
      'CupertinoTextField, drawn by Flutter. Typing goes through the system keyboard, but the text, cursor and '
      'selection are Flutter’s. No package was found that gives a plain UITextField or UITextView.',
    );
    await lab.show(
      Column16(
        children: [
          Part(
            'CupertinoTextField',
            real: false,
            child: Column(
              children: [
                for (final (hint, text, hidden, lines) in const [
                  ('Name', '', false, 1),
                  ('Name', 'Ada Lovelace', false, 1),
                  ('Password', '', true, 1),
                  ('Password', 'difference', true, 1),
                  ('Notes', '', false, 3),
                  (
                    'Notes',
                    'The engine weaves algebraic patterns just as the loom weaves flowers and leaves.',
                    false,
                    3,
                  ),
                ])
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _Field(hint: hint, text: text, hidden: hidden, lines: lines),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
    await lab.shot('show', settle: 400);
  }),
  'ui.keyboard': LabTest('drawn', (lab) async {
    lab.note('CupertinoTextField lifted by MediaQuery.viewInsets, which Flutter moves with the system keyboard.');
    final focus = FocusNode(), field = GlobalKey();
    lab.onClose(focus.dispose);
    await lab.show(
      Builder(
        builder: (context) {
          final below = MediaQuery.sizeOf(context).height - lab.area.bottom;
          final up = (MediaQuery.viewInsetsOf(context).bottom - below).clamp(0.0, double.infinity);
          return Padding(
            padding: EdgeInsets.only(bottom: up),
            child: Column(
              children: [
                Expanded(
                  child: ListView(
                    reverse: true,
                    padding: const EdgeInsets.all(16),
                    children: [
                      for (var i = 20; i > 0; i--)
                        Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text('Message $i')),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.all(12),
                  child: CupertinoTextField(
                    key: field,
                    focusNode: focus,
                    placeholder: 'Message',
                    padding: const EdgeInsets.all(12),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
    await lab.shot('before', rect: lab.screen);
    double inset() => View.of(lab.context).viewInsets.bottom / View.of(lab.context).devicePixelRatio;
    final start = host.now();
    focus.requestFocus();
    await lab.until(() => focus.hasFocus, limit: 2000, otherwise: 'The field did not take the focus.');
    var shown = 0.0;
    if (kIsWeb) {
      shown = await lab.painted();
    } else {
      var last = 0.0, same = 0;
      final clock = Stopwatch()..start();
      while (clock.elapsedMilliseconds < 3000 && !(inset() > 0 && same > 10)) {
        await lab.frames();
        same = inset() == last ? same + 1 : 0;
        if (same == 0) shown = host.now();
        last = inset();
      }
    }
    if (inset() == 0) {
      if (!kIsWeb) throw const Skip('no keyboard came up, a hardware keyboard may be connected');
      lab.note('No on-screen keyboard here: focus_ms is until the cursor is drawn.');
    }
    lab.metric('focus_ms', shown - start);
    await lab.shot('open', rect: lab.screen, settle: 400);
    final box = field.currentContext!.findRenderObject()! as RenderBox;
    final bottom = box.localToGlobal(Offset(0, box.size.height)).dy;
    lab.check(bottom <= lab.screen.height - inset() + 1, 'The keyboard covers the field.');
    if (lab.auto) focus.unfocus();
    if (!kIsWeb && lab.auto) await lab.wait(500);
  }),
  'ui.search': LabTest('system', (lab) async {
    _made(
      lab,
      real:
          'UISearchTextField on glass from veneer. A UISearchController inside the navigation bar can’t be '
          'joined to a Flutter page.',
      drawn: 'CupertinoSliverNavigationBar.search from cupertino_ui.',
    );
    await lab.show(
      Column(
        children: [
          if (onGlassPhone)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
              child: Part('UISearchTextField', real: true, child: overSearch()),
            ),
          const Padding(
            padding: EdgeInsets.fromLTRB(16, 12, 16, 0),
            child: Part('CupertinoSliverNavigationBar.search', real: false, gap: 0, child: SizedBox()),
          ),
          Expanded(
            child: MediaQuery.removePadding(
              context: lab.context,
              removeTop: true,
              child: CustomScrollView(
                slivers: [
                  const CupertinoSliverNavigationBar.search(
                    largeTitle: Text('Places'),
                    automaticallyImplyLeading: false,
                    searchField: CupertinoSearchTextField(),
                  ),
                  SliverList.builder(itemCount: 30, itemBuilder: (_, i) => _Line('Place ${i + 1}')),
                ],
              ),
            ),
          ),
        ],
      ),
    );
    await lab.shot('show', settle: onGlassPhone ? _settle : 400);
  }),
  'ui.date': LabTest('system', (lab) {
    final day = DateTime(2026, 12, 24);
    return _page(
      lab,
      [
        Part(
          'UIDatePicker, compact',
          real: true,
          child: _Keep(day, (v, set) => CNDatePicker(value: v, onChanged: set, style: CNDatePickerStyle.compact)),
        ),
        Part(
          'UIDatePicker, inline',
          real: true,
          child: _Keep(day, (v, set) => CNDatePicker(value: v, onChanged: set, style: CNDatePickerStyle.inline)),
        ),
        Part(
          'UIDatePicker, wheels',
          real: true,
          child: _Keep(day, (v, set) => CNDatePicker(value: v, onChanged: set, style: CNDatePickerStyle.wheels)),
        ),
      ],
      [
        Part(
          'CupertinoDatePicker',
          real: false,
          child: SizedBox(
            height: 200,
            child: CupertinoDatePicker(
              mode: CupertinoDatePickerMode.date,
              initialDateTime: day,
              onDateTimeChanged: (_) {},
            ),
          ),
        ),
      ],
      drawnNote: '$_drawn It has wheels only, no compact picker and no calendar.',
    );
  }),
  'ui.picker': LabTest('drawn', (lab) async {
    lab.note('CupertinoPicker, drawn by Flutter. No package was found that gives a plain UIPickerView.');
    await lab.show(
      Column16(
        children: [
          Part(
            'CupertinoPicker',
            real: false,
            child: SizedBox(
              height: 220,
              child: CupertinoPicker(
                itemExtent: 36,
                scrollController: FixedExtentScrollController(initialItem: 2),
                onSelectedItemChanged: (_) {},
                children: [
                  for (final w in const ['North', 'East', 'South', 'West', 'Home']) Center(child: Text(w)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
    await lab.shot('show', settle: 400);
  }),
  'ui.menu': LabTest('system', (lab) {
    const items = [
      CNPopupMenuItem(label: 'Rename', icon: CNSymbol('pencil', size: 18)),
      CNPopupMenuSubmenu(
        label: 'Sort by',
        icon: CNSymbol('arrow.up.arrow.down', size: 18),
        items: [
          CNPopupMenuItem(label: 'Name', checked: true),
          CNPopupMenuItem(label: 'Date'),
        ],
      ),
      CNPopupMenuItem(label: 'Delete', icon: CNSymbol('trash', size: 18), isDestructive: true),
    ];
    return _page(
      lab,
      [
        Part(
          'UIButton with a UIMenu',
          real: true,
          child: Row(
            children: [
              SizedBox(
                width: 140,
                child: CNPopupMenuButton(
                  buttonLabel: 'Options',
                  items: items,
                  onPathSelected: (_) {},
                  buttonStyle: CNButtonStyle.glass,
                  height: 44,
                ),
              ),
            ],
          ),
        ),
        Part(
          'UIContextMenuInteraction: hold the picture',
          real: true,
          child: CNContextMenu(
            items: items,
            showsPreview: true,
            previewCornerRadius: 20,
            onSelected: (_) {},
            child: ClipRRect(borderRadius: BorderRadius.circular(20), child: const Pic(3, width: 160, height: 120)),
          ),
        ),
      ],
      [
        Part(
          'CupertinoMenuAnchor',
          real: false,
          child: CupertinoMenuAnchor(
            menuChildren: [
              CupertinoMenuItem(
                onPressed: () {},
                trailing: const Icon(CupertinoIcons.pencil),
                child: const Text('Rename'),
              ),
              CupertinoMenuItem(
                isDestructiveAction: true,
                onPressed: () {},
                trailing: const Icon(CupertinoIcons.trash),
                child: const Text('Delete'),
              ),
            ],
            builder: (context, controller, _) => CupertinoButton.tinted(
              onPressed: () => controller.isOpen ? controller.close() : controller.open(),
              child: const Text('Options'),
            ),
          ),
        ),
        Part(
          'CupertinoContextMenu: hold the picture',
          real: false,
          child: CupertinoContextMenu(
            actions: [
              CupertinoContextMenuAction(onPressed: () => lab.navigator.maybePop(), child: const Text('Rename')),
              CupertinoContextMenuAction(
                isDestructiveAction: true,
                onPressed: () => lab.navigator.maybePop(),
                child: const Text('Delete'),
              ),
            ],
            child: ClipRRect(borderRadius: BorderRadius.circular(20), child: const Pic(4, width: 160, height: 120)),
          ),
        ),
      ],
      drawnNote: '$_drawn Its menu has no submenus.',
    );
  }),
  'ui.alert': _two(
    realNote: 'UIAlertController from cupertino_native_better.',
    drawnNote: 'CupertinoAlertDialog, drawn by Flutter.',
    real: (lab) async {
      await lab.show(const _Behind('An alert, opened by code.'));
      final open = CNAlert.show<int>(
        context: lab.context,
        title: 'Delete this walk?',
        message: 'You can’t get it back.',
        actions: const [
          CNAlertAction(label: 'Cancel', isCancel: true, value: 0),
          CNAlertAction(label: 'Delete', isDestructive: true, value: 1),
        ],
        throwOnFailure: true,
      );
      await _systemShot(lab, open);
    },
    drawn: (lab) async {
      await lab.show(const _Behind('An alert, opened by code.'));
      final open = showCupertinoDialog<void>(
        context: lab.context,
        builder: (d) => CupertinoAlertDialog(
          title: const Text('Delete this walk?'),
          content: const Text('You can’t get it back.'),
          actions: [
            CupertinoDialogAction(onPressed: () => Navigator.of(d).pop(), child: const Text('Cancel')),
            CupertinoDialogAction(
              isDestructiveAction: true,
              onPressed: () => Navigator.of(d).pop(),
              child: const Text('Delete'),
            ),
          ],
        ),
      );
      await _drawnShot(lab, open);
    },
  ),
  'ui.actions': _two(
    realNote: 'UIAlertController, style action sheet, from cupertino_native_better.',
    drawnNote: 'CupertinoActionSheet, drawn by Flutter.',
    real: (lab) async {
      await lab.show(const _Behind('An action sheet, opened by code.'));
      final open = CNActionSheet.show<int>(
        context: lab.context,
        title: 'Photo',
        cancelLabel: 'Cancel',
        actions: const [
          CNActionSheetAction(label: 'Take a photo', value: 0),
          CNActionSheetAction(label: 'Choose a photo', value: 1),
          CNActionSheetAction(label: 'Remove', value: 2, isDestructive: true),
        ],
        throwOnFailure: true,
      );
      await _systemShot(lab, open);
    },
    drawn: (lab) async {
      await lab.show(const _Behind('An action sheet, opened by code.'));
      final open = showCupertinoModalPopup<void>(
        context: lab.context,
        builder: (d) => CupertinoActionSheet(
          title: const Text('Photo'),
          actions: [
            for (final (text, bad) in const [('Take a photo', false), ('Choose a photo', false), ('Remove', true)])
              CupertinoActionSheetAction(
                isDestructiveAction: bad,
                onPressed: () => Navigator.of(d).pop(),
                child: Text(text),
              ),
          ],
          cancelButton: CupertinoActionSheetAction(onPressed: () => Navigator.of(d).pop(), child: const Text('Cancel')),
        ),
      );
      await _drawnShot(lab, open);
    },
  ),
  'ui.sheet': _two(
    realNote:
        'UISheetPresentationController from cupertino_native_better with a native list inside. Flutter content in a '
        'system sheet needs a second Flutter engine, as veneer’s showNativeSheet does.',
    drawnNote: 'DraggableScrollableSheet, drawn by Flutter. cupertino_ui’s own sheet has no stops.',
    real: (lab) async {
      await lab.show(const _Behind('A sheet with a medium and a large stop, opened by code.'));
      final shown = await CNNativeSheet.show(
        pages: [
          CNSheetPage(
            title: 'Places',
            items: [
              for (var i = 1; i <= 12; i++)
                CNListItem(title: 'Place $i', leadingSymbol: const CNSymbol('mappin'), showChevron: true),
            ],
          ),
        ],
        undimmedDetent: CNSheetDetent.medium,
      );
      lab.check(shown, 'The system sheet did not open.');
      await lab.shot('medium', rect: lab.screen, settle: 900);
      await CNNativeSheet.setDetent(CNSheetDetent.large);
      await lab.shot('large', rect: lab.screen, settle: 900);
      if (!lab.auto) return;
      await CNNativeSheet.dismiss();
      await lab.wait(700);
    },
    drawn: (lab) async {
      await lab.show(const _Behind('A sheet with a medium and a large stop, opened by code.'));
      final stops = DraggableScrollableController();
      final open = showCupertinoModalPopup<void>(
        context: lab.context,
        barrierColor: const Color(0x1F000000),
        builder: (_) => _Sheet(stops),
      );
      await lab.shot('medium', rect: lab.screen, settle: 700);
      await stops.animateTo(0.92, duration: const Duration(milliseconds: 350), curve: Curves.easeOutCubic);
      await lab.shot('large', rect: lab.screen, settle: 300);
      if (lab.auto) lab.navigator.pop();
      await open;
      await lab.wait(400);
    },
  ),
  'ui.popover': LabTest('system', (lab) async {
    if (!onGlassPhone) {
      throw const Impossible(
        'Neither Flutter nor cupertino_ui has a popover. The real one (cupertino_native_better) needs iOS 26.',
      );
    }
    lab.note('UIPopoverPresentationController from cupertino_native_better.');
    final anchor = GlobalKey();
    await lab.show(
      Center(
        child: DecoratedBox(
          key: anchor,
          decoration: BoxDecoration(color: accent, borderRadius: BorderRadius.circular(22)),
          child: const Padding(
            padding: EdgeInsets.symmetric(horizontal: 20, vertical: 11),
            child: Text('Anchor', style: TextStyle(color: CupertinoColors.white)),
          ),
        ),
      ),
    );
    if (!lab.context.mounted) return;
    unawaited(
      CNPopover.show(
        context: lab.context,
        anchorKey: anchor,
        throwOnFailure: true,
        content: const CNPopoverContent(title: 'Steps', message: '8,214 today. 1,786 to go.'),
      ),
    );
    await lab.shot('open', rect: lab.screen, settle: 900);
    if (lab.auto) await CNPopover.dismiss();
    await lab.wait(400);
  }),
  'ui.tabs': _two(
    realNote:
        'UITabBar from cupertino_native_better as a platform view. It doesn’t know Flutter’s list, so it doesn’t '
        'shrink while scrolling. The package’s CNTabBarNative does, but only over native lists.',
    drawnNote: 'CupertinoTabBar, drawn by Flutter.',
    real: (lab) => _tabs(
      lab,
      _Keep(
        0,
        (v, set) => CNTabBar(
          currentIndex: v,
          onTap: set,
          items: const [
            CNTabBarItem(label: 'Home', icon: CNSymbol('house'), activeIcon: CNSymbol('house.fill')),
            CNTabBarItem(label: 'Inbox', icon: CNSymbol('tray'), badge: '3'),
            CNTabBarItem(label: 'You', icon: CNSymbol('person'), activeIcon: CNSymbol('person.fill')),
          ],
        ),
      ),
    ),
    drawn: (lab) => _tabs(
      lab,
      _Keep(
        0,
        (v, set) => CupertinoTabBar(
          currentIndex: v,
          onTap: set,
          items: const [
            BottomNavigationBarItem(icon: Icon(CupertinoIcons.house), label: 'Home'),
            BottomNavigationBarItem(icon: _Badged(Icon(CupertinoIcons.tray)), label: 'Inbox'),
            BottomNavigationBarItem(icon: Icon(CupertinoIcons.person), label: 'You'),
          ],
        ),
      ),
    ),
  ),
  'ui.nav': _two(
    realNote:
        'UINavigationBar from veneer, in a native layer above Flutter, with glass buttons and the scroll edge '
        'effect. It has no large title, because that needs a UIScrollView.',
    drawnNote: 'CupertinoSliverNavigationBar with a large title, drawn by Flutter.',
    real: (lab) => _nav(lab, _RealNav.new, const _RealNavDetail()),
    drawn: (lab) => _nav(lab, _DrawnNav.new, const _DrawnNavDetail()),
  ),
  'ui.list': LabTest('drawn', (lab) async {
    lab.note(
      'CupertinoListSection.insetGrouped, drawn by Flutter, swipe actions from flutter_slidable. '
      '${onGlassPhone ? 'The switch is a real one from cupertino_native_better. ' : ''}'
      'cupertino_native_better has real lists, but only inside its own sheet and tab screens, with fixed rows and '
      'no swipe actions.',
    );
    await lab.show(
      ColoredBox(
        color: grouped(lab.context),
        child: ListView(children: const [_Grouped()]),
      ),
    );
    await lab.shot('show', settle: onGlassPhone ? _settle : 400);
  }),
  'ui.refresh': LabTest('drawn', (lab) async {
    lab.note(
      'CupertinoSliverRefreshControl, drawn by Flutter. It has no call to start it, so the list is pulled down by '
      'code. UIRefreshControl only works on a UIScrollView.',
    );
    final scroll = ScrollController(), photographed = Completer<void>();
    lab.onClose(scroll.dispose);
    var refreshing = false, rounds = 0;
    await lab.show(
      CustomScrollView(
        controller: scroll,
        physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
        slivers: [
          CupertinoSliverRefreshControl(
            onRefresh: () async {
              refreshing = true;
              await Future.wait([
                Future<void>.delayed(const Duration(milliseconds: 1500)),
                if (rounds++ == 0) photographed.future.timeout(const Duration(seconds: 8), onTimeout: () {}),
              ]);
              refreshing = false;
            },
          ),
          SliverList.builder(itemCount: 30, itemBuilder: (_, i) => _Line('Row ${i + 1}')),
        ],
      ),
    );
    unawaited(scroll.animateTo(-130, duration: const Duration(milliseconds: 300), curve: Curves.easeOut));
    await lab.until(() => refreshing, limit: 3000, otherwise: 'The refresh did not start.');
    await lab.shot('open', settle: 700);
    photographed.complete();
    await lab.until(() => !refreshing, limit: 9000, otherwise: 'The refresh did not end.');
    await lab.wait(300);
  }),
  'ui.color': LabTest('system', (lab) async {
    if (!onGlassPhone) {
      throw const Impossible(
        'Neither Flutter nor cupertino_ui has a color well or picker. The real UIColorWell '
        '(cupertino_native_better) needs iOS 26.',
      );
    }
    await _page(lab, [
      Part(
        'UIColorWell: tap for the system picker',
        real: true,
        child: _Keep<Color>(
          accent,
          (v, set) => Row(
            children: [
              CNColorWell(color: v, onChanged: set),
              const SizedBox(width: 16),
              Container(width: 80, height: 32, color: v),
            ],
          ),
        ),
      ),
    ], const []);
  }),
  'ui.pages': LabTest('system', (lab) async {
    _made(
      lab,
      real: 'PageView with a real UIPageControl from cupertino_native_better.',
      drawn: 'Dots drawn by hand, cupertino_ui has none.',
    );
    final pages = PageController();
    lab.onClose(pages.dispose);
    await lab.show(
      Column(
        children: [
          Expanded(
            child: PageView(
              controller: pages,
              children: [
                for (var i = 0; i < 3; i++)
                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: ClipRRect(borderRadius: BorderRadius.circular(24), child: Pic(i + 10)),
                  ),
              ],
            ),
          ),
          if (onGlassPhone)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Part(
                'UIPageControl',
                real: true,
                gap: 12,
                child: CNPageControl(numberOfPages: 3, controller: pages),
              ),
            ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Part('Own dots', real: false, gap: 12, child: Center(child: _Dots(pages))),
          ),
        ],
      ),
      settle: 700,
    );
    await pages.animateToPage(1, duration: const Duration(milliseconds: 400), curve: Curves.easeInOut);
    await lab.shot('show', settle: 700);
  }),
  'ui.map': LabTest('system', (lab) async {
    if (!host.isIOS) {
      throw const Impossible(
        'mapkit_flutter shows Apple’s MKMapView on iOS and macOS only, and a browser has no system map.',
      );
    }
    lab.note(
      'MKMapView from mapkit_flutter. ready_ms is until the map exists and Flutter has drawn the frame with it: the '
      'package doesn’t tell when the tiles are in.',
    );
    final created = Completer<void>();
    final london = CLLocationCoordinate2D(latitude: 51.5072, longitude: -0.1276);
    final start = host.now();
    await lab.show(
      MKMapView(
        initialCamera: MKMapCamera(centerCoordinate: london, distance: 6000),
        annotations: {MKPointAnnotation(id: const MKAnnotationId('pin'), coordinate: london, title: 'London')},
        onMapCreated: (_) {
          if (!created.isCompleted) created.complete();
        },
      ),
    );
    await created.future.timeout(const Duration(seconds: 15));
    lab.metric('ready_ms', await lab.painted() - start);
    await lab.shot('show', settle: 4000);
  }),
  'ui.web': LabTest('system', (lab) async {
    lab.needCollector();
    final ready = Completer<void>(), url = lab.collector.at('/page');
    void loaded() {
      if (!ready.isCompleted) ready.complete();
    }

    lab.note(
      kIsWeb
          ? 'An iframe through HtmlElementView.'
          : 'WKWebView from webview_flutter. ready_ms is until onPageFinished.',
    );
    final start = host.now();
    final Widget view;
    if (host.webPage(url, loaded) case final frame?) {
      view = frame;
    } else {
      final controller = WebViewController();
      await controller.setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (_) => loaded(),
          onWebResourceError: (e) {
            if (!ready.isCompleted) ready.completeError(Failure('The page did not load: ${e.description}'));
          },
        ),
      );
      unawaited(controller.loadRequest(Uri.parse(url)));
      view = WebViewWidget(controller: controller);
    }
    unawaited(lab.show(view));
    await ready.future.timeout(const Duration(seconds: 15));
    lab.metric('ready_ms', await lab.painted() - start);
    await lab.shot('show', settle: 500);
  }),
  'ui.video': LabTest('system', (lab) async {
    lab.needCollector();
    final ready = Completer<void>(), url = lab.collector.at('/img/clip.mp4');
    void loaded() {
      if (!ready.isCompleted) ready.complete();
    }

    lab.note(
      kIsWeb
          ? 'A video element with its own controls through HtmlElementView. ready_ms is until loadeddata.'
          : 'AVPlayerViewController from better_native_video_player. Flutter’s own video_player shows the picture '
                'without system controls. ready_ms is until the player says the clip is loaded.',
    );
    Widget box(Widget child) => Center(
      child: AspectRatio(aspectRatio: 16 / 9, child: child),
    );
    final start = host.now();
    if (host.webVideo(url, loaded) case final video?) {
      unawaited(lab.show(box(video)));
    } else {
      final controller = NativeVideoPlayerController(id: DateTime.now().millisecondsSinceEpoch % 1000000);
      lab.onClose(controller.dispose);
      unawaited(lab.show(box(NativeVideoPlayer(controller: controller))));
      await controller.initialize();
      unawaited(controller.load(url: url).then((_) => loaded(), onError: ready.completeError));
    }
    await ready.future.timeout(const Duration(seconds: 15));
    lab.metric('ready_ms', await lab.painted() - start);
    await lab.shot('show', settle: 700);
  }),
  'ui.symbols': LabTest('system', (lab) async {
    if (!host.isIOS) {
      throw const Impossible(
        'SF Symbols are part of Apple’s systems and may not be shipped elsewhere. Flutter brings the CupertinoIcons '
        'font instead, without weights, layers or effects.',
      );
    }
    CNIcon icon(String name, CNSymbolWeight w, {CNSymbolRenderingMode? mode, Color? color, CNSymbolEffect? effect}) =>
        CNIcon(
          symbol: CNSymbol(name, size: 40, weight: w, mode: mode, color: color),
          effect: effect,
        );
    await _page(lab, [
      Part(
        'UIImage(systemName:) in a UIImageView',
        real: true,
        child: Wrap(
          spacing: 28,
          runSpacing: 28,
          children: [
            icon('heart', CNSymbolWeight.ultraLight),
            icon('heart', CNSymbolWeight.regular),
            icon('heart', CNSymbolWeight.black),
            icon(
              'speaker.wave.3.fill',
              CNSymbolWeight.regular,
              mode: CNSymbolRenderingMode.hierarchical,
              color: accent,
            ),
            icon(
              'square.stack.3d.up.fill',
              CNSymbolWeight.semibold,
              mode: CNSymbolRenderingMode.hierarchical,
              color: accent,
            ),
            icon('cloud.sun.rain.fill', CNSymbolWeight.regular, mode: CNSymbolRenderingMode.multicolor),
            icon('externaldrive.badge.plus', CNSymbolWeight.regular, mode: CNSymbolRenderingMode.multicolor),
            icon('bell.fill', CNSymbolWeight.regular, color: accent, effect: const CNSymbolEffect.pulse()),
          ],
        ),
      ),
    ], const []);
  }),
  'ui.dark': LabTest('system', (lab) async {
    _made(lab, drawn: 'cupertino_ui’s colors and widgets.');
    for (final b in [Brightness.dark, Brightness.light]) {
      await lab.show(
        MediaQuery(
          data: MediaQuery.of(lab.context).copyWith(platformBrightness: b),
          child: CupertinoTheme(
            data: CupertinoThemeData(brightness: b, primaryColor: accent),
            child: Builder(
              builder: (context) => ColoredBox(
                color: grouped(context),
                child: DefaultTextStyle(
                  style: body.copyWith(color: label(context)),
                  child: ListView(
                    children: [
                      const _Grouped(),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 20),
                        child: Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            for (final c in const [
                              CupertinoColors.systemRed, CupertinoColors.systemOrange, CupertinoColors.systemYellow,
                              CupertinoColors.systemGreen, CupertinoColors.systemBlue, CupertinoColors.systemIndigo,
                              CupertinoColors.systemFill, CupertinoColors.systemGrey3, //
                            ])
                              Container(
                                width: 36,
                                height: 36,
                                decoration: BoxDecoration(
                                  color: c.resolveFrom(context),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await lab.shot(b.name, settle: onGlassPhone ? _settle : 300);
    }
  }),
  'ui.type': LabTest('drawn', (lab) async {
    final scale = MediaQuery.textScalerOf(lab.context).scale(17) / 17;
    lab
      ..note('MediaQuery.textScaler follows the system text size, for every style by the same curve.')
      ..metric('scale', scale);
    await lab.show(
      Column16(
        children: [
          Text('The scale in use is ${scale.toStringAsFixed(2)}.', style: const TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 12),
          const Text(
            'Body text that follows the size chosen in Settings. Every line should grow with it, and nothing should '
            'be cut off or run into its neighbour.',
          ),
          const SizedBox(height: 12),
          const Text('Footnote text grows too.', style: small),
          const SizedBox(height: 12),
          const Text('Large title', style: TextStyle(fontSize: 34, fontWeight: FontWeight.w600)),
        ],
      ),
    );
    await lab.shot('show', settle: 400);
  }),
  'ui.rtl': LabTest('drawn', (lab) async {
    lab.note(
      'Directionality set to right to left around the same grouped list.${onGlassPhone ? ' The switch is a real one.' : ''}',
    );
    await lab.show(
      Directionality(
        textDirection: TextDirection.rtl,
        child: ColoredBox(
          color: grouped(lab.context),
          child: ListView(children: const [_Grouped(arabic: true)]),
        ),
      ),
    );
    await lab.shot('show', settle: onGlassPhone ? _settle : 400);
  }),
  'ui.mount': LabTest('system', (lab) async {
    _made(
      lab,
      real:
          '50 CNSwitch from cupertino_native_better, each a platform view. A round ends when iOS has made all 50 and '
          'Flutter has drawn the frame that holds them.',
      drawn: onGlassPhone ? '' : 'CupertinoSwitch from cupertino_ui.',
    );
    Widget grid() => Padding(
      padding: const EdgeInsets.all(16),
      child: GridView.count(
        crossAxisCount: 5,
        childAspectRatio: 1.7,
        physics: const NeverScrollableScrollPhysics(),
        children: [
          for (var i = 0; i < 50; i++)
            Center(
              child: onGlassPhone
                  ? CNSwitch(value: i.isEven, onChanged: (_) {})
                  : CupertinoSwitch(value: i.isEven, onChanged: (_) {}),
            ),
        ],
      ),
    );
    int real() {
      var n = 0;
      void look(RenderObject o) {
        if (o is RenderUiKitView) n++;
        o.visitChildren(look);
      }

      final root = lab.areaKey.currentContext?.findRenderObject();
      if (root != null) look(root);
      return n;
    }

    if (onGlassPhone) {
      await lab.show(grid(), settle: 1500);
      await lab.show(const SizedBox(), settle: 300);
    }
    for (var i = 0; i < 10; i++) {
      final start = host.now();
      lab.scene.value = KeyedSubtree(key: UniqueKey(), child: grid());
      if (onGlassPhone) {
        await lab.until(() => real() >= 50, otherwise: 'Only ${real()} of 50 switches came.');
      }
      lab.sample('mount_ms', await lab.painted() - start);
      await lab.show(const SizedBox(), settle: 60);
    }
  }),
  'ui.share': LabTest(
    'system',
    (lab) => lab.stay(
      _Hand('Share a text', () async {
        final box = lab.area;
        final r = await SharePlus.instance.share(
          ShareParams(
            text: 'Hello from the Flutter lab',
            sharePositionOrigin: Rect.fromCenter(center: box.center, width: 1, height: 1),
          ),
        );
        return Text('Answer: ${r.status.name}');
      }),
    ),
    notes: 'UIActivityViewController from share_plus.',
  ),
  'ui.photos': LabTest(
    'system',
    (lab) => lab.stay(
      _Hand('Choose a photo', () async {
        final photo = await ImagePicker().pickImage(source: ImageSource.gallery);
        if (photo == null) return const Text('Nothing chosen');
        return SizedBox(height: 320, child: Image.memory(await photo.readAsBytes()));
      }),
    ),
    notes: 'PHPickerViewController from image_picker.',
  ),
  'ui.files': LabTest(
    'system',
    (lab) =>
        lab.stay(_Hand('Choose a file', () async => Text((await FilePicker.pickFile())?.name ?? 'Nothing chosen'))),
    notes: 'UIDocumentPickerViewController from file_picker.',
  ),
  'ui.haptics': LabTest(
    'system',
    (lab) => lab.stay(
      Column16(
        children: [
          for (final (name, play) in [
            ('Light', HapticFeedback.lightImpact),
            ('Medium', HapticFeedback.mediumImpact),
            ('Heavy', HapticFeedback.heavyImpact),
            ('Success', HapticFeedback.successNotification),
            ('Warning', HapticFeedback.warningNotification),
            ('Error', HapticFeedback.errorNotification),
            ('Selection', HapticFeedback.selectionClick),
          ])
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: CupertinoButton.tinted(onPressed: play, child: Text(name)),
            ),
        ],
      ),
    ),
    notes: 'HapticFeedback of Flutter itself, which uses UIKit’s feedback generators.',
  ),
};

Future<void> _systemShot<T>(Lab lab, Future<T?> open) async {
  Object? error;
  var answered = false;
  unawaited(open.then((_) => answered = true, onError: (Object e) => error = e));
  await lab.shot('open', rect: lab.screen, settle: 900);
  if (error != null) throw error!;
  if (!lab.auto) return;
  lab.check(!answered, 'The system dialog did not stay open.');
  await nativeChannel.invokeMethod<void>('dismiss');
  await lab.wait(500);
}

Future<void> _drawnShot(Lab lab, Future<void> open) async {
  await lab.shot('open', rect: lab.screen, settle: 700);
  if (lab.auto) lab.navigator.pop();
  await open;
  await lab.wait(400);
}

Future<void> _tabs(Lab lab, Widget bar) async {
  final scroll = ScrollController();
  lab.onClose(scroll.dispose);
  await lab.show(
    Stack(
      children: [
        ListView.builder(controller: scroll, itemCount: 60, itemBuilder: _walk),
        Align(alignment: Alignment.bottomCenter, child: bar),
      ],
    ),
  );
  await lab.shot('top', settle: _settle);
  scroll.jumpTo(300);
  await lab.frames(2);
  await lab.shot('scrolled', settle: 500);
}

Future<void> _nav(Lab lab, Widget Function(ScrollController scroll) first, Widget second) async {
  await lab.show(const _Behind('Whole pages, pushed by code.'));
  final scroll = ScrollController();
  final one = lab.navigator.push(CupertinoPageRoute<void>(builder: (_) => first(scroll), title: 'Walks'));
  await lab.shot('top', rect: lab.screen, settle: 1500);
  await scroll.animateTo(300, duration: const Duration(milliseconds: 400), curve: Curves.easeInOut);
  await lab.shot('scrolled', rect: lab.screen, settle: 400);
  final two = lab.navigator.push(CupertinoPageRoute<void>(builder: (_) => second));
  await lab.shot('pushed', rect: lab.screen, settle: 1000);
  if (lab.auto) {
    lab.navigator.pop();
    await lab.wait(600);
    lab.navigator.pop();
    await lab.wait(600);
  }
  await two;
  await one;
}

/// Holds one value for a control on a test page.
class _Keep<T> extends StatefulWidget {
  const _Keep(this.first, this.build, {super.key});
  final T first;
  final Widget Function(T value, ValueChanged<T> set) build;

  @override
  State<_Keep<T>> createState() => _KeepState<T>();
}

class _KeepState<T> extends State<_Keep<T>> {
  late T _value = widget.first;

  @override
  Widget build(BuildContext context) => widget.build(_value, (v) => setState(() => _value = v));
}

class _Hand extends StatefulWidget {
  const _Hand(this.text, this.act);
  final String text;
  final Future<Widget> Function() act;

  @override
  State<_Hand> createState() => _HandState();
}

class _HandState extends State<_Hand> {
  Widget _answer = const SizedBox();

  @override
  Widget build(BuildContext context) => Column16(
    children: [
      CupertinoButton.filled(
        onPressed: () async {
          Widget answer;
          try {
            answer = await widget.act();
          } catch (e) {
            answer = Text('$e');
          }
          if (mounted) setState(() => _answer = answer);
        },
        child: Text(widget.text),
      ),
      const SizedBox(height: 24),
      Center(child: _answer),
    ],
  );
}

class _Stepper extends StatelessWidget {
  const _Stepper(this.value, this.set);
  final int value;
  final ValueChanged<int> set;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Container(
        height: 32,
        decoration: BoxDecoration(
          color: CupertinoColors.tertiarySystemFill.resolveFrom(context),
          borderRadius: BorderRadius.circular(16),
        ),
        child: Row(
          children: [
            for (final (icon, step) in const [(CupertinoIcons.minus, -1), (CupertinoIcons.plus, 1)])
              CupertinoButton(
                padding: EdgeInsets.zero,
                minimumSize: const Size(47, 32),
                onPressed: () => set(value + step),
                child: Icon(icon, size: 18, color: label(context)),
              ),
          ],
        ),
      ),
      const SizedBox(width: 16),
      Text('$value'),
    ],
  );
}

class _Gauge extends StatelessWidget {
  const _Gauge(this.value);
  final double value;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: 60,
    height: 60,
    child: CustomPaint(
      painter: _Ring(value, CupertinoColors.systemFill.resolveFrom(context)),
      child: Center(child: Text('${(value * 100).round()}')),
    ),
  );
}

class _Ring extends CustomPainter {
  _Ring(this.value, this.track);
  final double value;
  final Color track;

  @override
  void paint(Canvas canvas, Size size) {
    final r = Offset.zero & size;
    final p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 6
      ..strokeCap = StrokeCap.round;
    canvas
      ..drawArc(r.deflate(3), 0, 6.2832, false, p..color = track)
      ..drawArc(r.deflate(3), -1.5708, 6.2832 * value, false, p..color = accent);
  }

  @override
  bool shouldRepaint(_Ring old) => old.value != value || old.track != track;
}

class _Field extends StatefulWidget {
  const _Field({required this.hint, required this.text, required this.hidden, required this.lines});
  final String hint, text;
  final bool hidden;
  final int lines;

  @override
  State<_Field> createState() => _FieldState();
}

class _FieldState extends State<_Field> {
  late final _text = TextEditingController(text: widget.text);

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CupertinoTextField(
    controller: _text,
    placeholder: widget.hint,
    obscureText: widget.hidden,
    maxLines: widget.lines,
    minLines: widget.lines,
    padding: const EdgeInsets.all(12),
    clearButtonMode: widget.lines == 1 ? OverlayVisibilityMode.editing : OverlayVisibilityMode.never,
  );
}

class _Line extends StatelessWidget {
  const _Line(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Container(
    height: 48,
    alignment: AlignmentDirectional.centerStart,
    padding: const EdgeInsets.symmetric(horizontal: 16),
    decoration: BoxDecoration(
      border: Border(bottom: BorderSide(color: line(context), width: 0.5)),
    ),
    child: Text(text),
  );
}

class _Behind extends StatelessWidget {
  const _Behind(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Column16(
    children: [
      Text(text),
      const SizedBox(height: 16),
      for (var i = 0; i < 5; i++)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: ClipRRect(borderRadius: BorderRadius.circular(16), child: Pic(i + 20, height: 110)),
        ),
    ],
  );
}

class _Sheet extends StatelessWidget {
  const _Sheet(this.stops);
  final DraggableScrollableController stops;

  @override
  Widget build(BuildContext context) => DraggableScrollableSheet(
    controller: stops,
    expand: false,
    initialChildSize: 0.5,
    minChildSize: 0,
    maxChildSize: 0.92,
    snap: true,
    snapSizes: const [0.5],
    builder: (context, scroll) => Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: grouped(context),
        borderRadius: const BorderRadius.vertical(top: Radius.circular(34)),
      ),
      child: ListView(
        controller: scroll,
        padding: const EdgeInsets.symmetric(vertical: 6),
        children: [
          Center(
            child: Container(
              width: 36,
              height: 5,
              decoration: BoxDecoration(color: line(context), borderRadius: BorderRadius.circular(3)),
            ),
          ),
          CupertinoListSection.insetGrouped(
            header: const Text('Places'),
            children: [
              for (var i = 1; i <= 12; i++)
                CupertinoListTile(
                  leading: const Icon(CupertinoIcons.location),
                  title: Text('Place $i'),
                  trailing: const CupertinoListTileChevron(),
                ),
            ],
          ),
        ],
      ),
    ),
  );
}

class _Badged extends StatelessWidget {
  const _Badged(this.child);
  final Widget child;

  @override
  Widget build(BuildContext context) => Stack(
    clipBehavior: Clip.none,
    children: [
      child,
      Positioned(
        right: -10,
        top: -4,
        child: Container(
          height: 18,
          constraints: const BoxConstraints(minWidth: 18),
          alignment: Alignment.center,
          decoration: const BoxDecoration(color: CupertinoColors.systemRed, shape: BoxShape.circle),
          child: const Text('3', style: TextStyle(color: CupertinoColors.white, fontSize: 12, height: 1)),
        ),
      ),
    ],
  );
}

class _Dots extends StatelessWidget {
  const _Dots(this.pages);
  final PageController pages;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: pages,
    builder: (context, _) {
      final at = (pages.hasClients && pages.position.haveDimensions ? pages.page! : 0).round();
      return Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var i = 0; i < 3; i++)
            Container(
              width: 8,
              height: 8,
              margin: const EdgeInsets.all(5),
              decoration: BoxDecoration(shape: BoxShape.circle, color: i == at ? label(context) : line(context)),
            ),
        ],
      );
    },
  );
}

class _Grouped extends StatelessWidget {
  const _Grouped({this.arabic = false});
  final bool arabic;

  @override
  Widget build(BuildContext context) {
    Widget icon(IconData i, Color c) => Container(
      width: 30,
      height: 30,
      decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(8)),
      child: Icon(i, size: 18, color: CupertinoColors.white),
    );
    Widget swipe(Widget child) => Slidable(
      endActionPane: ActionPane(
        motion: const DrawerMotion(),
        extentRatio: 0.45,
        children: [
          SlidableAction(onPressed: (_) {}, backgroundColor: accent, icon: CupertinoIcons.pin_fill),
          SlidableAction(
            onPressed: (_) {},
            backgroundColor: CupertinoColors.systemRed,
            icon: CupertinoIcons.trash_fill,
          ),
        ],
      ),
      child: child,
    );
    String s(String latin, String arabicText) => arabic ? arabicText : latin;
    return CupertinoListSection.insetGrouped(
      header: Text(s('Settings', 'الإعدادات')),
      footer: Text(s('Swipe the first two rows for their actions.', 'اسحب الصفين الأولين لإظهار الإجراءات.')),
      children: [
        swipe(
          CupertinoListTile.notched(
            leading: icon(CupertinoIcons.bell_fill, CupertinoColors.systemRed),
            title: Text(s('Notifications', 'الإشعارات')),
            additionalInfo: Text(s('On', 'مفعّل')),
            trailing: const CupertinoListTileChevron(),
            onTap: () {},
          ),
        ),
        swipe(
          CupertinoListTile.notched(
            leading: icon(CupertinoIcons.photo_fill, CupertinoColors.systemBlue),
            title: Text(s('Photos', 'الصور')),
            subtitle: Text(s('1,204 items', '١٬٢٠٤ عنصر')),
            trailing: const CupertinoListTileChevron(),
            onTap: () {},
          ),
        ),
        CupertinoListTile.notched(
          leading: icon(CupertinoIcons.moon_fill, accent),
          title: Text(s('Quiet at night', 'هدوء ليلي')),
          trailing: _Keep(
            true,
            (v, set) => onGlassPhone
                ? SizedBox(
                    width: 64,
                    child: CNSwitch(value: v, onChanged: set),
                  )
                : CupertinoSwitch(value: v, onChanged: set),
          ),
        ),
      ],
    );
  }
}

class _RealNav extends StatelessWidget {
  const _RealNav(this.scroll);
  final ScrollController scroll;

  @override
  Widget build(BuildContext context) => CupertinoPageScaffold(
    child: overBar(
      title: 'Walks',
      buttons: const [('plus', 'Add'), ('ellipsis', 'More')],
      child: Builder(
        builder: (context) => ListView.builder(
          controller: scroll,
          padding: MediaQuery.paddingOf(context),
          itemCount: 60,
          itemBuilder: _walk,
        ),
      ),
    ),
  );
}

class _RealNavDetail extends StatelessWidget {
  const _RealNavDetail();

  @override
  Widget build(BuildContext context) => CupertinoPageScaffold(
    child: overBar(
      title: 'One walk',
      child: const Center(child: Text('Pushed')),
    ),
  );
}

Widget _walk(BuildContext context, int i) => SizedBox(
  height: 64,
  child: Row(
    children: [
      const SizedBox(width: 16),
      Pic(i, width: 48, height: 48),
      Expanded(child: _Line('Walk ${i + 1}')),
    ],
  ),
);

class _DrawnNav extends StatelessWidget {
  const _DrawnNav(this.scroll);
  final ScrollController scroll;

  @override
  Widget build(BuildContext context) => CupertinoPageScaffold(
    child: CustomScrollView(
      controller: scroll,
      slivers: [
        CupertinoSliverNavigationBar(
          largeTitle: const Text('Walks'),
          trailing: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final i in const [CupertinoIcons.add, CupertinoIcons.ellipsis])
                CupertinoButton(
                  padding: EdgeInsets.zero,
                  minimumSize: const Size(44, 44),
                  onPressed: () {},
                  child: Icon(i),
                ),
            ],
          ),
        ),
        SliverList.builder(itemCount: 60, itemBuilder: _walk),
      ],
    ),
  );
}

class _DrawnNavDetail extends StatelessWidget {
  const _DrawnNavDetail();

  @override
  Widget build(BuildContext context) => const CupertinoPageScaffold(
    navigationBar: CupertinoNavigationBar(middle: Text('One walk')),
    child: Center(child: Text('Pushed')),
  );
}
