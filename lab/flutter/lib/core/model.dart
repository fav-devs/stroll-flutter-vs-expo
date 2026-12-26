enum Kind { measure, look, hand }

/// One line of lab/catalogue.mjs.
class Entry {
  const Entry(
    this.id,
    this.title,
    this.kind,
    this.does, {
    this.shots = const [],
    this.steps = const [],
    this.units = const {},
    this.byRunner = false,
  });
  final String id, title, does;
  final Kind kind;
  final List<String> shots;
  final List<int> steps;
  final Map<String, String> units;
  final bool byRunner;

  String get group => id.split('.').first;
}

class Result {
  Result(this.id);

  Result.fromJson(Map<String, dynamic> json)
    : id = json['id'] as String,
      status = json['status'] as String,
      how = json['how'] as String? ?? 'none',
      reason = json['reason'] as String? ?? '',
      notes = json['notes'] as String? ?? '';

  final String id;
  String status = 'pass';
  String how = 'none';
  String reason = '';
  String notes = '';
  double ms = 0;
  final metrics = <String, num>{};
  final samples = <String, List<num>>{};
  final frames = <String, List<double>>{};
  final framesJs = <String, List<double>>{};
  String frameSource = '';

  /// Who works out each frame of the motion, see lab/SPEC.md. Empty for `code` if there are frames.
  String animatedBy = '';

  Map<String, Object> toJson() => {
    'id': id,
    'status': status,
    'how': how,
    'ms': _round(ms),
    'reason': reason,
    'notes': notes,
    'metrics': {for (final e in metrics.entries) e.key: _round(e.value)},
    'samples': {for (final e in samples.entries) e.key: _all(e.value)},
    if (animatedBy.isNotEmpty || frames.isNotEmpty) 'animated_by': animatedBy.isEmpty ? 'code' : animatedBy,
    if (frames.isNotEmpty) ...{
      'frames': {for (final e in frames.entries) e.key: _all(e.value)},
      'frame_source': frameSource,
      if (framesJs.isNotEmpty) 'frames_js': {for (final e in framesJs.entries) e.key: _all(e.value)},
    },
  };

  static List<num> _all(List<num> values) => [for (final v in values) _round(v)];
  static num _round(num v) => v is int ? v : (v * 1000).roundToDouble() / 1000;
}

/// Not here: no camera, no collector.
class Skip implements Exception {
  const Skip(this.reason);
  final String reason;
}

/// Flutter can't do it.
class Impossible implements Exception {
  const Impossible(this.reason);
  final String reason;
}

class Failure implements Exception {
  const Failure(this.reason);
  final String reason;
}

/// The person left the page.
class Closed implements Exception {
  const Closed();
}

/// The numbers every app in the lab uses, see "The generator" in lab/SPEC.md.
class Gen {
  int _seed = 1;
  int next() => _seed = (_seed * 48271) % 2147483647;
  double unit() => next() / 2147483647;
}
