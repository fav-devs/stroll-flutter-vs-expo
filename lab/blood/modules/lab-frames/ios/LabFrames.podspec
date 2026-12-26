Pod::Spec.new do |s|
  s.name = 'LabFrames'
  s.version = '1.0.0'
  s.summary = 'Writes down when the main thread showed a frame.'
  s.homepage = 'https://example.com'
  s.license = 'MIT'
  s.author = 'lab'
  s.source = { git: '' }
  s.platforms = { :ios => '17.0' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
