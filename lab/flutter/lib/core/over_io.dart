import 'package:flutter/widgets.dart';
import 'package:veneer/veneer.dart';

List<NavigatorObserver> overObservers() => [VeneerNavigatorObserver()];

Widget overGlass({required bool clear, required double radius, Color? tint, VoidCallback? onTap}) =>
    GlassShape(style: clear ? GlassStyle.clear : GlassStyle.regular, tint: tint, cornerRadius: radius, onTap: onTap);

Widget overSearch() => const NativeSearchField(placeholder: 'Search');

/// A page under a real UINavigationBar with a back button and [buttons], given as symbol and name.
Widget overBar({required String title, List<(String, String)> buttons = const [], required Widget child}) => Builder(
  builder: (context) => NativeNavigationBar(
    title: NativeBarTitle(title: title),
    leading: NativeBarButton(
      icon: const NativeIcon.symbol('chevron.left'),
      title: 'Back',
      onPressed: () => Navigator.of(context).maybePop(),
    ),
    trailing: [
      for (final (symbol, name) in buttons)
        NativeBarButton(icon: NativeIcon.symbol(symbol), title: name, onPressed: () {}),
    ],
    child: child,
  ),
);
