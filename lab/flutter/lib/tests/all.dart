import '../core/lab.dart';
import 'camera.dart';
import 'glass.dart';
import 'gpu.dart';
import 'image.dart';
import 'motion.dart';
import 'net.dart';
import 'share.dart';
import 'store.dart';
import 'system.dart';
import 'ui.dart';
import 'work.dart';

final Tests allTests = {
  ...uiTests,
  ...glassTests,
  ...shareTests,
  ...motionTests,
  ...gpuTests,
  ...imageTests,
  ...cameraTests,
  ...netTests,
  ...storeTests,
  ...workTests,
  ...systemTests,
};
