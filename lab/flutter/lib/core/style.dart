import 'package:cupertino_ui/cupertino_ui.dart';

const accent = Color(0xFF5B3DF5);

Color label(BuildContext c) => CupertinoColors.label.resolveFrom(c);
Color soft(BuildContext c) => CupertinoColors.secondaryLabel.resolveFrom(c);
Color page(BuildContext c) => CupertinoColors.systemBackground.resolveFrom(c);
Color grouped(BuildContext c) => CupertinoColors.systemGroupedBackground.resolveFrom(c);
Color card(BuildContext c) => CupertinoColors.secondarySystemGroupedBackground.resolveFrom(c);
Color line(BuildContext c) => CupertinoColors.separator.resolveFrom(c);

const body = TextStyle(fontSize: 17);
const small = TextStyle(fontSize: 13);

/// A titled part of a test page. [real] says whether iOS draws it or Flutter does.
class Part extends StatelessWidget {
  const Part(this.title, {super.key, this.real, required this.child, this.gap = 24});
  final String title;
  final bool? real;
  final double gap;
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(bottom: gap),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text.rich(
          TextSpan(
            children: [
              if (real != null)
                TextSpan(
                  text: real! ? 'Real  ' : 'Drawn  ',
                  style: TextStyle(color: real! ? accent : soft(context), fontWeight: FontWeight.w600),
                ),
              TextSpan(text: title),
            ],
          ),
          style: small.copyWith(color: soft(context)),
        ),
        const SizedBox(height: 10),
        child,
      ],
    ),
  );
}

/// A scrolling column with the usual margins.
class Column16 extends StatelessWidget {
  const Column16({super.key, required this.children, this.controller});
  final List<Widget> children;
  final ScrollController? controller;

  @override
  Widget build(BuildContext context) =>
      ListView(controller: controller, padding: const EdgeInsets.all(16), children: children);
}
