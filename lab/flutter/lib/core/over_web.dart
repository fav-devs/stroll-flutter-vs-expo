import 'package:flutter/widgets.dart';

List<NavigatorObserver> overObservers() => const [];

Never _none() => throw UnsupportedError('veneer is for iOS');

Widget overGlass({required bool clear, required double radius, Color? tint, VoidCallback? onTap}) => _none();

Widget overSearch() => _none();

Widget overBar({required String title, List<(String, String)> buttons = const [], required Widget child}) => _none();
