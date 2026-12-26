import 'package:cupertino_ui/cupertino_ui.dart';

import 'catalogue.dart';
import 'page.dart';
import 'run.dart';
import 'style.dart';

class Home extends StatelessWidget {
  const Home({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Run.instance,
    builder: (context, _) {
      final run = Run.instance;
      return CupertinoPageScaffold(
        backgroundColor: grouped(context),
        child: SafeArea(
          bottom: false,
          child: ListView(
            padding: EdgeInsets.fromLTRB(16, 12, 16, 24 + MediaQuery.viewPaddingOf(context).bottom),
            children: [
              Text(
                'Lab Flutter',
                style: TextStyle(fontSize: 34, fontWeight: FontWeight.w600, color: label(context)),
              ),
              const SizedBox(height: 4),
              Text(
                '${run.saved} results saved · collector ${run.collector.there ? 'connected' : 'not connected'}',
                style: small.copyWith(color: soft(context)),
              ),
              const SizedBox(height: 16),
              const _Address(),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(child: _Action('Run all', () => Runner.start(Navigator.of(context), Runner.chosen()))),
                  const SizedBox(width: 8),
                  Expanded(child: _Action('Run a group', () => _pickGroup(context))),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Builder(
                      builder: (context) => _Action('Share data', () {
                        final box = context.findRenderObject()! as RenderBox;
                        run.share(box.localToGlobal(Offset.zero) & box.size);
                      }),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),
              Rows([
                for (final g in groups.entries)
                  if (catalogue.any((e) => e.group == g.key && !e.byRunner))
                    RowLine(
                      g.value,
                      trailing: _count(g.key),
                      onTap: () =>
                          Navigator.of(context)
                              .push(CupertinoPageRoute<void>(builder: (_) => GroupPage(g.key), title: g.value)),
                    ),
              ]),
              Padding(
                padding: const EdgeInsets.fromLTRB(4, 12, 4, 0),
                child: Text(
                  'Start time, memory, app size and build time are measured by the runner, from outside.',
                  style: small.copyWith(color: soft(context)),
                ),
              ),
            ],
          ),
        ),
      );
    },
  );

  static String _count(String group) {
    final all = catalogue.where((e) => e.group == group && !e.byRunner);
    return '${all.where((e) => Run.instance.badge(e.id) != null).length} of ${all.length}';
  }

  static void _pickGroup(BuildContext context) => showCupertinoModalPopup<void>(
    context: context,
    builder: (sheet) => CupertinoActionSheet(
      actions: [
        for (final g in groups.entries)
          if (g.key != 'life')
            CupertinoActionSheetAction(
              onPressed: () {
                Navigator.of(sheet).pop();
                Runner.start(Navigator.of(context), Runner.chosen(only: [g.key]));
              },
              child: Text(g.value, style: const TextStyle(color: accent)),
            ),
      ],
      cancelButton: CupertinoActionSheetAction(
        onPressed: () => Navigator.of(sheet).pop(),
        child: const Text('Cancel', style: TextStyle(color: accent)),
      ),
    ),
  );
}

class GroupPage extends StatelessWidget {
  const GroupPage(this.group, {super.key});
  final String group;

  @override
  Widget build(BuildContext context) => CupertinoPageScaffold(
    backgroundColor: grouped(context),
    navigationBar: CupertinoNavigationBar(middle: Text(groups[group]!)),
    child: ListenableBuilder(
      listenable: Run.instance,
      builder: (context, _) => ListView(
        padding: MediaQuery.paddingOf(context) + const EdgeInsets.fromLTRB(16, 16, 16, 24),
        children: [
          Rows([
            for (final e in catalogue)
              if (e.group == group && !e.byRunner)
                RowLine(
                  e.title,
                  under: e.id,
                  badge: Run.instance.badge(e.id)?.status ?? '',
                  onTap: () =>
                      Navigator.of(context).push(CupertinoPageRoute<void>(builder: (_) => TestPage(e), title: e.title)),
                ),
          ]),
        ],
      ),
    ),
  );
}

class _Address extends StatefulWidget {
  const _Address();

  @override
  State<_Address> createState() => _AddressState();
}

class _AddressState extends State<_Address> {
  final _text = TextEditingController(text: Run.instance.address);
  final _focus = FocusNode();

  @override
  void didUpdateWidget(_Address old) {
    super.didUpdateWidget(old);
    if (!_focus.hasFocus) _text.text = Run.instance.address;
  }

  @override
  void initState() {
    super.initState();
    Run.instance.addListener(_changed);
  }

  void _changed() {
    if (!_focus.hasFocus && _text.text != Run.instance.address) _text.text = Run.instance.address;
  }

  @override
  void dispose() {
    Run.instance.removeListener(_changed);
    _text.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CupertinoTextField(
    controller: _text,
    focusNode: _focus,
    placeholder: 'Collector address',
    keyboardType: TextInputType.url,
    autocorrect: false,
    textInputAction: TextInputAction.done,
    onSubmitted: Run.instance.moveTo,
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(color: card(context), borderRadius: BorderRadius.circular(12)),
  );
}

class _Action extends StatelessWidget {
  const _Action(this.text, this.onTap);
  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => CupertinoButton(
    color: accent,
    padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
    borderRadius: BorderRadius.circular(12),
    onPressed: Run.instance.busy ? null : onTap,
    child: Text(
      text,
      maxLines: 1,
      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: CupertinoColors.white),
    ),
  );
}

class Rows extends StatelessWidget {
  const Rows(this.children, {super.key});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(color: card(context), borderRadius: BorderRadius.circular(16)),
    child: Column(
      children: [
        for (final (i, c) in children.indexed) ...[
          if (i > 0) Container(margin: const EdgeInsets.only(left: 16), height: 0.5, color: line(context)),
          c,
        ],
      ],
    ),
  );
}

class RowLine extends StatelessWidget {
  const RowLine(this.title, {super.key, this.under, this.trailing, this.badge, required this.onTap});
  final String title;
  final String? under, trailing, badge;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => CupertinoButton(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
    onPressed: onTap,
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: body.copyWith(color: label(context))),
              if (under != null) Text(under!, style: small.copyWith(color: soft(context))),
            ],
          ),
        ),
        const SizedBox(width: 8),
        if (trailing != null) Text(trailing!, style: small.copyWith(color: soft(context))),
        if (badge != null)
          Text(
            statusNames[badge] ?? 'Not run',
            style: small.copyWith(fontWeight: FontWeight.w600, color: statusColor(context, badge)),
          ),
        const SizedBox(width: 8),
        Icon(CupertinoIcons.chevron_forward, size: 16, color: soft(context)),
      ],
    ),
  );
}
