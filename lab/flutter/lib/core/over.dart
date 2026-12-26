/// The package veneer, which can't be compiled for a browser because it uses dart:ffi.
library;

export 'over_io.dart' if (dart.library.js_interop) 'over_web.dart';
